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
begin
  select * into r from public.rides where id=p_ride for update;
  if not found or p_actor is null or r.created_by_id is null or r.fields->'route_stops' is null then return 'missing'; end if;
  legs := jsonb_array_length(r.fields->'route_stops')-1;
  total := (r.fields->>'seats_total')::int;
  cap := coalesce((r.fields->>'segment_capacity')::int,total);
  used := array(select value::int from jsonb_array_elements_text(r.fields->'leg_used'));
  if cardinality(used)=0 then used:=array_fill(0,array[legs]); end if;
  if cardinality(used)<>legs or legs<1 then return 'invalid'; end if;
  if p_action='capacity' then
    if p_available < 0 or p_available > total then return 'invalid'; end if;
    if r.created_by_id<>p_actor or p_available is null then return 'forbidden'; end if;
    cap := least(total, greatest((select max(n) from unnest(used) n), p_available + (select min(n) from unnest(used) n)));
  else
    select * into b from public.bookings where id=p_booking for update;
    if not found or b.fields->>'ride_id' is distinct from p_ride::text then return 'missing'; end if;
    if r.created_by_id<>p_actor and (p_action<>'cancel' or b.created_by_id is distinct from p_actor) then return 'forbidden'; end if;
    a := (b.fields->>'pickup_index')::int;
    z := (b.fields->>'drop_index')::int;
    if a is null or z is null or a<0 or z>legs or a>=z then return 'invalid'; end if;
    if p_action='accept' then
      if b.fields->>'status' is distinct from 'pending' or r.fields->>'status'='closed' or r.fields->>'paused'='true' then return 'closed'; end if;
      delta:=1;
    elsif p_action in ('cancel','decline') then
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
  update public.rides set fields=r.fields || jsonb_build_object('segment_capacity',cap,'leg_used',used,'available_seats',avail,'seats_available',avail,
    'status',case when r.fields->>'status'='closed' then 'closed' when avail=0 then 'full' else 'active' end) where id=p_ride;
  return 'ok';
end $$;
revoke all on function public.ridezy_segment_change(uuid,uuid,text,uuid,text,int) from public,anon,authenticated;
grant execute on function public.ridezy_segment_change(uuid,uuid,text,uuid,text,int) to service_role;
