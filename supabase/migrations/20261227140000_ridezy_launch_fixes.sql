-- Run after ridezy_weekly_plans.sql and ridezy_whatsapp_pickup_settlement.sql.

-- One locked step for every seat change. Rides without route stops count as a single leg.
create or replace function public.ridezy_segment_change(p_ride uuid, p_actor uuid, p_action text, p_booking uuid default null, p_pin text default null, p_available int default null)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  r public.rides%rowtype;
  b public.bookings%rowtype;
  used int[];
  cap int;
  total int;
  legs int;
  a int;
  z int;
  delta int := 0;
  avail int;
  whole boolean;
begin
  select * into r from public.rides where id=p_ride for update;
  if not found or p_actor is null or r.created_by_id is null then return 'missing'; end if;
  whole := jsonb_typeof(r.fields->'route_stops') is distinct from 'array';
  total := (r.fields->>'seats_total')::int;
  if whole then
    legs := 1;
    used := array[(select count(*)::int from public.bookings where fields->>'ride_id'=p_ride::text and fields->>'status'='accepted')];
    cap := least(total, used[1]+greatest(0,coalesce((r.fields->>'seats_available')::int,total-used[1])));
  else
    legs := jsonb_array_length(r.fields->'route_stops')-1;
    cap := coalesce((r.fields->>'segment_capacity')::int,total);
    used := array(select value::int from jsonb_array_elements_text(r.fields->'leg_used'));
    if cardinality(used)=0 then used:=array_fill(0,array[legs]); end if;
    if cardinality(used)<>legs or legs<1 then return 'invalid'; end if;
  end if;
  if p_action='capacity' then
    if p_available < 0 or p_available > total then return 'invalid'; end if;
    if r.created_by_id<>p_actor or p_available is null then return 'forbidden'; end if;
    cap := least(total, greatest((select max(n) from unnest(used) n), p_available + (select min(n) from unnest(used) n)));
  else
    select * into b from public.bookings where id=p_booking for update;
    if not found or b.fields->>'ride_id' is distinct from p_ride::text then return 'missing'; end if;
    if r.created_by_id<>p_actor and (p_action<>'cancel' or b.created_by_id is distinct from p_actor) then return 'forbidden'; end if;
    a := case when whole then 0 else (b.fields->>'pickup_index')::int end;
    z := case when whole then 1 else (b.fields->>'drop_index')::int end;
    if a is null or z is null or a<0 or z>legs or a>=z then return 'invalid'; end if;
    if p_action='accept' then
      if b.fields->>'status' is distinct from 'pending' or r.fields->>'status'='closed' or r.fields->>'paused'='true' then return 'closed'; end if;
      delta:=1;
    elsif p_action in ('cancel','decline') then
      if b.fields->>'ride_status' in ('in_progress','completed') then return 'closed'; end if;
      if b.fields->>'status'='accepted' and p_action='cancel' then delta:=-1;
      elsif b.fields->>'status' is distinct from 'pending' then return 'closed'; end if;
    else return 'invalid'; end if;
    for i in a+1..z loop
      used[i]:=used[i]+delta;
      if used[i]>cap or used[i]<0 then return 'full'; end if;
    end loop;
    update public.bookings set fields=b.fields || case when delta=1 then jsonb_build_object('status','accepted','start_pin',p_pin,'number_plate',r.fields->>'number_plate')
      else jsonb_build_object('status','declined','cancelled_by',case when r.created_by_id=p_actor then 'driver' else 'rider' end) end where id=p_booking;
  end if;
  avail := cap - (select min(n) from unnest(used) n);
  update public.rides set fields=r.fields || case when whole then '{}'::jsonb else jsonb_build_object('segment_capacity',cap,'leg_used',used) end
    || jsonb_build_object('available_seats',avail,'seats_available',avail,
    'status',case when r.fields->>'status'='closed' then 'closed' when avail=0 then 'full' else 'active' end) where id=p_ride;
  return 'ok';
end $$;
revoke all on function public.ridezy_segment_change(uuid,uuid,text,uuid,text,int) from public,anon,authenticated;
grant execute on function public.ridezy_segment_change(uuid,uuid,text,uuid,text,int) to service_role;

-- Erases one person. People they rode with keep the trip, without the name. Safety reports stay, also without names.
-- The server cancels open trips and deletes the files first, then deletes the login.
create function public.ridezy_erase_user(uid uuid) returns void language plpgsql security definer set search_path='' as $$
declare me text := uid::text;
begin
  -- The server has already cancelled open trips. This catches a request that arrived in between.
  update public.bookings set fields=jsonb_build_object('status','declined','cancelled_by',case when created_by_id=uid then 'rider' else 'driver' end)
    where fields->>'status'='pending' and (created_by_id=uid or fields->>'driver_id'=me);
  -- Riders keep the distance they shared, because the ride itself goes.
  update public.bookings b set fields=jsonb_build_object('driver_id',null,'driver_name','Former member','number_plate','',
    'heading',false,'host_lat',null,'host_lng',null,'host_live_at',null,
    'segment_metres',coalesce(b.fields->'segment_metres',(select to_jsonb(round((r.fields->>'route_distance_km')::numeric*1000)) from public.rides r where r.id::text=b.fields->>'ride_id')))
    where b.fields->>'driver_id'=me;
  update public.bookings set fields=jsonb_build_object('rider_name','Former member','rider_office','') where created_by_id=uid;
  delete from public.ridezy_weekly_plans where owner_id=uid;
  delete from public.rides where created_by_id=uid;
  delete from public.chat_messages where created_by_id=uid;
  -- Cancellation alerts carry no name, and the other person still needs them.
  delete from public.notifications where fields->>'user_id'=me or (created_by_id=uid and fields->>'event' is distinct from 'cancelled');
  delete from public.ride_alerts where created_by_id=uid;
  delete from public.support_tickets where created_by_id=uid;
  delete from public.reduction_requests where created_by_id=uid or fields->>'host_id'=me;
  delete from public.buddies where created_by_id=uid or fields->>'buddy_user_id'=me;
  delete from public.pillion_requests where created_by_id=uid;
  update public.pillion_requests set fields='{"matched_host_id":null}' where fields->>'matched_host_id'=me;
  update public.reports set fields='{"reporter_id":null}' where created_by_id=uid;
  update public.reports set fields='{"reported_name":""}' where fields->>'reported_user_id'=me;
  update public.profiles set fields='{"referred_by":null}' where fields->>'referred_by'=me;
  delete from public.profiles where created_by_id=uid or fields->>'user_id'=me;
end $$;
revoke all on function public.ridezy_erase_user(uuid) from public,anon,authenticated;
grant execute on function public.ridezy_erase_user(uuid) to service_role;

-- Counts uses per key in a time window. It lives here because each server instance has its own memory.
create table public.ridezy_rate_limits (key text primary key, started timestamptz not null default now(), hits int not null default 1);
create index on public.ridezy_rate_limits(started);
alter table public.ridezy_rate_limits enable row level security;
revoke all on public.ridezy_rate_limits from public,anon,authenticated;
create function public.ridezy_within_limit(p_key text, p_limit int, p_seconds int) returns boolean
language plpgsql security definer set search_path='' as $$
declare ok boolean;
begin
  delete from public.ridezy_rate_limits where started < now()-interval '1 day' and key<>p_key;
  insert into public.ridezy_rate_limits as l(key) values(p_key) on conflict(key) do update set
    hits=case when l.started <= now()-make_interval(secs=>p_seconds) then 1 else l.hits+1 end,
    started=case when l.started <= now()-make_interval(secs=>p_seconds) then now() else l.started end
  returning hits<=p_limit into ok;
  return ok;
end $$;
revoke all on function public.ridezy_within_limit(text,int,int) from public,anon,authenticated;
grant execute on function public.ridezy_within_limit(text,int,int) to service_role;
