-- Run after 20261227200000_ridezy_admin.sql.

-- Phones and browsers that get alerts while Ridezy is closed. One row per browser, owned by whoever is logged in there.
create table public.ridezy_devices (
  endpoint text primary key,
  user_id uuid not null references public.ridezy_users(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  seen_at timestamptz not null default now()
);
create index on public.ridezy_devices(user_id,seen_at desc);
alter table public.ridezy_devices enable row level security;
revoke all on public.ridezy_devices from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.ridezy_devices to service_role;

-- Keeps the ten devices each person used last.
create function public.ridezy_save_device(p_user uuid,p_endpoint text,p_p256dh text,p_auth text) returns void
language sql security invoker set search_path='' as $$
  insert into public.ridezy_devices(endpoint,user_id,p256dh,auth) values(p_endpoint,p_user,p_p256dh,p_auth)
    on conflict(endpoint) do update set user_id=excluded.user_id,p256dh=excluded.p256dh,auth=excluded.auth,seen_at=now();
  delete from public.ridezy_devices where user_id=p_user and endpoint not in
    (select d.endpoint from public.ridezy_devices d where d.user_id=p_user order by d.seen_at desc,d.endpoint limit 10);
$$;

-- Messages to everyone now reach devices too, in the same batches as the emails.
alter table public.ridezy_messages add column email boolean not null default true, add column push boolean not null default false;
drop function public.ridezy_send_message(uuid,uuid,text,text,text,boolean);
create function public.ridezy_send_message(p_id uuid,p_actor uuid,p_audience text,p_title text,p_body text,p_email boolean,p_push boolean) returns int
language plpgsql security invoker set search_path='' as $$
declare n int;
begin
  insert into public.ridezy_messages(id,actor_id,audience,title,body,email,push) values(p_id,p_actor,p_audience,p_title,p_body,p_email,p_push) on conflict do nothing;
  if not found then return (select people from public.ridezy_messages where id=p_id); end if;
  with who as materialized (select * from public.ridezy_audience(p_audience)),
  bells as (insert into public.notifications(fields) select jsonb_build_object('user_id',w.id,'title',p_title,'body',p_body,'event','message','read',false) from who w),
  numbered as (select w.id,(row_number() over(order by w.id)-1)/100 as batch from who w
    where (p_email and w.email) or (p_push and exists(select from public.ridezy_devices d where d.user_id=w.id))),
  batches as (insert into public.ridezy_message_batches(message_id,batch,people) select p_id,m.batch,array_agg(m.id order by m.id) from numbered m group by m.batch)
  select count(*) into n from who;
  update public.ridezy_messages set people=n where id=p_id;
  insert into public.ridezy_activity(actor_id,action,detail) values(p_actor,
    case p_audience when 'everyone' then 'Messaged everyone' when 'unverified' then 'Messaged people not verified' else 'Messaged '||p_audience end,
    to_char(n,'FM999,999,990')||case when n=1 then ' person: ' else ' people: ' end||p_title);
  return n;
end $$;

-- Takes the next unsent batch: who to email and which devices to alert.
create or replace function public.ridezy_claim_batch(p_message uuid) returns jsonb language sql security invoker set search_path='' as $$
  update public.ridezy_message_batches b set claimed_at=now()
  where b.message_id=p_message and b.batch=(select n.batch from public.ridezy_message_batches n
    where n.message_id=p_message and n.sent_at is null and (n.claimed_at is null or n.claimed_at<now()-interval '2 minutes')
    order by n.batch limit 1 for update skip locked)
  returning jsonb_build_object('batch',b.batch,
    'emails',(select coalesce(jsonb_agg(u.email order by u.id),'[]') from public.ridezy_users u left join public.profiles p on p.fields->>'user_id'=u.id::text
      where u.id=any(b.people) and u.suspended_at is null and u.email is not null and p.fields->>'email_alerts' is distinct from 'false'
        and exists(select from public.ridezy_messages m where m.id=p_message and m.email)),
    'devices',(select coalesce(jsonb_agg(jsonb_build_object('endpoint',d.endpoint,'p256dh',d.p256dh,'auth',d.auth)),'[]')
      from public.ridezy_devices d join public.ridezy_users u on u.id=d.user_id
      where d.user_id=any(b.people) and u.suspended_at is null and exists(select from public.ridezy_messages m where m.id=p_message and m.push)))
$$;

revoke all on function public.ridezy_save_device(uuid,text,text,text),public.ridezy_send_message(uuid,uuid,text,text,text,boolean,boolean),
  public.ridezy_claim_batch(uuid) from public,anon,authenticated;
grant execute on function public.ridezy_save_device(uuid,text,text,text),public.ridezy_send_message(uuid,uuid,text,text,text,boolean,boolean),
  public.ridezy_claim_batch(uuid) to service_role;
