-- Run after 20261227180000_ridezy_people.sql.

-- What staff did. {name} is filled in when it's shown, so a deleted account leaves no name here.
create table public.ridezy_activity (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid references public.ridezy_users(id) on delete set null,
  subject_id uuid references public.ridezy_users(id) on delete set null,
  action text not null,
  detail text not null default ''
);
create index on public.ridezy_activity(subject_id,id desc);
create index on public.ridezy_activity(actor_id);
alter table public.ridezy_activity enable row level security;
revoke all on public.ridezy_activity from public,anon,authenticated,service_role;
grant select,insert on public.ridezy_activity to service_role;

-- Changes a role and records it. One at a time, so two admins can't remove each other and leave nobody.
create function public.ridezy_set_role(p_actor uuid, p_person uuid, p_role text) returns text
language plpgsql security invoker set search_path='' as $$
declare was text; out_since timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('ridezy_set_role'));
  if not exists(select from public.ridezy_users where id=p_actor and role='admin' and suspended_at is null) then return 'forbidden'; end if;
  if p_actor=p_person then return 'self'; end if;
  select role,suspended_at into was,out_since from public.ridezy_users where id=p_person;
  if not found then return 'missing'; end if;
  if out_since is not null then return 'suspended'; end if;
  if was=p_role then return 'ok'; end if;
  update public.ridezy_users set role=p_role where id=p_person;
  insert into public.ridezy_activity(actor_id,subject_id,action) values(p_actor,p_person,
    case p_role when 'user' then 'Removed {name} from staff' when 'admin' then 'Made {name} an admin' else 'Made {name} a '||p_role end);
  return 'ok';
end $$;

-- Messages to everyone. Emails go out 100 at a time, and each batch is marked once it's sent.
create table public.ridezy_messages (
  id uuid primary key,
  at timestamptz not null default now(),
  actor_id uuid references public.ridezy_users(id) on delete set null,
  audience text not null, title text not null, body text not null, people int not null default 0
);
create table public.ridezy_message_batches (
  message_id uuid not null references public.ridezy_messages(id) on delete cascade,
  batch int not null, people uuid[] not null, claimed_at timestamptz, sent_at timestamptz,
  primary key(message_id,batch)
);
alter table public.ridezy_messages enable row level security;
alter table public.ridezy_message_batches enable row level security;
revoke all on public.ridezy_messages,public.ridezy_message_batches from public,anon,authenticated,service_role;
grant select,insert,update on public.ridezy_messages,public.ridezy_message_batches to service_role;

create function public.ridezy_audience(p_audience text) returns table(id uuid,email boolean)
language sql stable security invoker set search_path='' as $$
  select u.id, u.email is not null and p.fields->>'email_alerts' is distinct from 'false'
  from public.ridezy_users u left join public.profiles p on p.fields->>'user_id'=u.id::text
  where u.suspended_at is null and p.fields->>'account_status' is distinct from 'deactivated' and case p_audience
    when 'everyone' then true
    when 'hosts' then p.fields->>'licence_verified' is not distinct from 'true'
    when 'passengers' then p.fields->>'licence_verified' is distinct from 'true'
    when 'unverified' then p.fields->>'mobile_verified' is distinct from 'true'
    else false end
$$;
create function public.ridezy_audience_sizes() returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_object_agg(a,(select count(*) from public.ridezy_audience(a))) from unnest(array['everyone','hosts','passengers','unverified']) a
$$;

-- Sending the same id twice does nothing the second time.
create function public.ridezy_send_message(p_id uuid,p_actor uuid,p_audience text,p_title text,p_body text,p_email boolean) returns int
language plpgsql security invoker set search_path='' as $$
declare n int;
begin
  insert into public.ridezy_messages(id,actor_id,audience,title,body) values(p_id,p_actor,p_audience,p_title,p_body) on conflict do nothing;
  if not found then return (select people from public.ridezy_messages where id=p_id); end if;
  with who as materialized (select * from public.ridezy_audience(p_audience)),
  bells as (insert into public.notifications(fields) select jsonb_build_object('user_id',w.id,'title',p_title,'body',p_body,'event','message','read',false) from who w),
  numbered as (select w.id,(row_number() over(order by w.id)-1)/100 as batch from who w where w.email and p_email),
  mails as (insert into public.ridezy_message_batches(message_id,batch,people) select p_id,m.batch,array_agg(m.id order by m.id) from numbered m group by m.batch)
  select count(*) into n from who;
  update public.ridezy_messages set people=n where id=p_id;
  insert into public.ridezy_activity(actor_id,action,detail) values(p_actor,
    case p_audience when 'everyone' then 'Messaged everyone' when 'unverified' then 'Messaged people not verified' else 'Messaged '||p_audience end,
    to_char(n,'FM999,999,990')||case when n=1 then ' person: ' else ' people: ' end||p_title);
  return n;
end $$;

-- Takes the next unsent batch. A batch whose sender vanished is free again after two minutes.
create function public.ridezy_claim_batch(p_message uuid) returns jsonb language sql security invoker set search_path='' as $$
  update public.ridezy_message_batches b set claimed_at=now()
  where b.message_id=p_message and b.batch=(select n.batch from public.ridezy_message_batches n
    where n.message_id=p_message and n.sent_at is null and (n.claimed_at is null or n.claimed_at<now()-interval '2 minutes')
    order by n.batch limit 1 for update skip locked)
  returning jsonb_build_object('batch',b.batch,'emails',(select coalesce(jsonb_agg(u.email order by u.id),'[]')
    from public.ridezy_users u where u.id=any(b.people) and u.suspended_at is null and u.email is not null))
$$;

-- Rows for the downloads. Dates are Indian dates.
create function public.ridezy_export_rows(p_what text,p_from date,p_to date) returns table(day text,item jsonb)
language sql stable security invoker set search_path='' as $$
  select u.created_date::text, jsonb_build_object('name',coalesce(nullif(p.fields->>'name',''),u.full_name),'joined',(u.created_date at time zone 'Asia/Kolkata')::date,
    'role',u.role,'rides',p.fields->'completed_rides','rating',p.fields->'rating','missed',p.fields->'no_show_count',
    'phone_checked',p.fields->'mobile_verified','id_checked',p.fields->'person_verified','licence_checked',p.fields->'licence_verified',
    'suspended',(u.suspended_at at time zone 'Asia/Kolkata')::date,'phone',p.fields->>'phone','email',u.email)
  from public.ridezy_users u left join public.profiles p on p.fields->>'user_id'=u.id::text
  where p_what='people' and (u.created_date at time zone 'Asia/Kolkata')::date between p_from and p_to
  union all
  select concat(r.fields->>'date',r.fields->>'departure_time'), jsonb_build_object('date',r.fields->>'date','time',r.fields->>'departure_time','from',r.fields->>'from_location','to',r.fields->>'to_location',
    'kind',r.fields->>'trip_type','vehicle',r.fields->>'vehicle_type','seats',r.fields->'seats_total',
    'taken',(select count(*) from public.bookings b where b.fields->>'ride_id'=r.id::text and b.fields->>'status'='accepted'),
    'price',r.fields->'price_per_seat','status',case when r.fields->>'paused'='true' then 'paused' else r.fields->>'status' end,
    'host',r.fields->>'driver_name','phone',p.fields->>'phone','email',u.email)
  from public.rides r left join public.ridezy_users u on u.id=r.created_by_id left join public.profiles p on p.fields->>'user_id'=r.created_by_id::text
  where p_what='rides' and r.fields->>'date' between p_from::text and p_to::text
  union all
  select concat(b.fields->>'date',b.fields->>'departure_time'), jsonb_build_object('date',b.fields->>'date','from',b.fields->>'from_location','to',b.fields->>'to_location',
    'host',b.fields->>'driver_name','passenger',b.fields->>'rider_name',
    'amount',coalesce((b.fields->>'price_per_seat')::numeric,0)+coalesce((b.fields->>'late_fee')::numeric,0),
    'method',b.fields->>'payment_method','status',coalesce(b.fields->>'payment_status','unpaid'),
    'phone',h.fields->>'phone','email',hu.email,'phone2',p.fields->>'phone','email2',pu.email)
  from public.bookings b left join public.profiles h on h.fields->>'user_id'=b.fields->>'driver_id' left join public.ridezy_users hu on hu.id::text=b.fields->>'driver_id'
    left join public.profiles p on p.fields->>'user_id'=b.created_by_id::text left join public.ridezy_users pu on pu.id=b.created_by_id
  where p_what='payments' and b.fields->>'status'='accepted' and b.fields->>'ride_status'='completed' and b.fields->>'date' between p_from::text and p_to::text
  union all
  select r.created_date::text, jsonb_build_object('date',(r.created_date at time zone 'Asia/Kolkata')::date,'about',coalesce(a.fields->>'name',''),'by',coalesce(p.fields->>'name',''),
    'reason',r.fields->>'reason','blocked',r.fields->'blocked','decision',coalesce(r.fields->>'decision',r.fields->>'status'),
    'phone',a.fields->>'phone','email',au.email,'phone2',p.fields->>'phone','email2',pu.email)
  from public.reports r left join public.profiles a on a.fields->>'user_id'=r.fields->>'reported_user_id' left join public.ridezy_users au on au.id::text=r.fields->>'reported_user_id'
    left join public.profiles p on p.fields->>'user_id'=r.created_by_id::text left join public.ridezy_users pu on pu.id=r.created_by_id
  where p_what='reports' and r.fields->>'status' in ('open','closed') and (r.created_date at time zone 'Asia/Kolkata')::date between p_from and p_to
$$;
create function public.ridezy_export_count(p_what text,p_from date,p_to date) returns bigint language sql stable security invoker set search_path='' as $$
  select count(*) from public.ridezy_export_rows(p_what,p_from,p_to)
$$;
create function public.ridezy_export(p_what text,p_from date,p_to date,p_private boolean) returns jsonb language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_agg(case when p_private then e.item else e.item - array['phone','email','phone2','email2'] end order by e.day desc),'[]')
  from public.ridezy_export_rows(p_what,p_from,p_to) e
$$;

revoke all on function public.ridezy_set_role(uuid,uuid,text),public.ridezy_audience(text),public.ridezy_audience_sizes(),
  public.ridezy_send_message(uuid,uuid,text,text,text,boolean),public.ridezy_claim_batch(uuid),public.ridezy_export_rows(text,date,date),
  public.ridezy_export_count(text,date,date),public.ridezy_export(text,date,date,boolean) from public,anon,authenticated;
grant execute on function public.ridezy_set_role(uuid,uuid,text),public.ridezy_audience(text),public.ridezy_audience_sizes(),
  public.ridezy_send_message(uuid,uuid,text,text,text,boolean),public.ridezy_claim_batch(uuid),public.ridezy_export_rows(text,date,date),
  public.ridezy_export_count(text,date,date),public.ridezy_export(text,date,date,boolean) to service_role;

-- What the Waiting list looks for.
create index on public.reports((fields->>'reported_user_id'));
create index on public.reports(created_date) where fields->>'status'='open';
create index on public.support_tickets(created_date) where fields->>'status' in ('open','in_progress');
create index on public.bookings((fields->>'driver_id'));
create index on public.bookings(created_date) where fields->>'payment_status'='disputed';
create index on public.profiles((fields->>'submitted_at')) where fields->>'verification_status'='pending_review';
create unique index on public.app_config((fields->>'key'));

-- Reports and payment problems from before this page. A block without a reason isn't a report.
update public.reports set fields=jsonb_build_object('status',case when coalesce(fields->>'reason','')='' and fields->>'blocked'='true' then 'none' else 'open' end)
  where not fields ? 'status';
update public.support_tickets set fields='{"status":"resolved"}' where fields->>'subject'='Non-payment' and fields ? 'booking_id';
