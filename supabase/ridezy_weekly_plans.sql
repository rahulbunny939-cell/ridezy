create table public.ridezy_weekly_plans (
 id uuid primary key, owner_id uuid not null references public.ridezy_users(id) on delete cascade,
 starts date not null, template jsonb not null, timetable jsonb not null,
 override_week date, override_times jsonb, skipped date[] not null default '{}',
 paused boolean not null default false, revision int not null default 1,
 check(jsonb_typeof(timetable)='object' and timetable <> '{}'::jsonb)
);
alter table public.ridezy_weekly_plans enable row level security;
revoke all on public.ridezy_weekly_plans from public,anon,authenticated;
grant select,insert,update on public.ridezy_weekly_plans to service_role;
create index ridezy_weekly_owner on public.ridezy_weekly_plans(owner_id);
create unique index ridezy_weekly_occurrence on public.rides ((fields->>'weekly_plan'),(fields->>'date')) where fields ? 'weekly_plan';
create index ridezy_plan_booking_lookup on public.bookings ((fields->>'ride_id')) where fields->>'status' in ('accepted','pending');

create function public.ridezy_sync_week(p_id uuid) returns void language plpgsql security invoker set search_path='' as $$
declare
 p public.ridezy_weekly_plans%rowtype; r public.rides%rowtype;
 clock_ist timestamp := now() at time zone 'Asia/Kolkata';
 anchor date; d date; schedule jsonb; t text; want boolean; locked boolean; info jsonb;
begin
 select * into p from public.ridezy_weekly_plans where id=p_id for update;
 if not found then return; end if;
 perform pg_advisory_xact_lock(hashtext(p.owner_id::text));
 select fields into info from public.profiles where created_by_id=p.owner_id limit 1;
 anchor:=greatest(p.starts,clock_ist::date);
 for i in 0..6 loop
   d:=anchor+i;
   schedule:=case when p.override_week=date_trunc('week',d::timestamp)::date then p.override_times else p.timetable end;
   t:=schedule->>((array['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])[extract(isodow from d)::int]);
   select * into r from public.rides where fields ? 'weekly_plan' and fields->>'weekly_plan'=p.id::text and fields->>'date'=d::text for update;
   if r.id is not null and (r.fields->>'status'='closed' or
      (d+(r.fields->>'departure_time')::time<=clock_ist and r.fields->>'paused' is distinct from 'true')) then continue; end if;
   want:=coalesce(not p.paused and not (d=any(p.skipped)) and t is not null and d+t::time>clock_ist
     and info->>'account_status' is distinct from 'deactivated'
     and info->>'verification_status'='verified' and info->>'mobile_verified'='true'
     and info->>'person_verified'='true' and info->>'licence_verified'='true' and info->>'rc_verified'='true'
     and info->>'approved_expiry'>=d::text and info->>'approved_plate'=regexp_replace(upper(p.template->>'number_plate'),'[[:space:]-]','','g'),false);
   if r.id is not null then
     select exists(select from public.bookings where fields->>'ride_id'=r.id::text and fields->>'status' in ('pending','accepted')) into locked;
     if locked then
       -- Keep the original ride bookable by existing passengers only when its plan changes.
       if coalesce((r.fields->>'schedule_hold')::boolean,false) is distinct from (not want or t is distinct from (r.fields->>'departure_time')) then
         update public.rides set fields=fields||jsonb_build_object('schedule_hold',not want or t is distinct from (r.fields->>'departure_time')) where id=r.id;
       end if;
       continue;
     end if;
   end if;
   if want and (r.id is null or r.fields->>'paused'='true') and
      (select count(*) from public.rides where created_by_id=p.owner_id and fields->>'date'=d::text and fields->>'paused' is distinct from 'true')>=4 then want:=false; end if;
   if r.id is null and want then
     insert into public.rides(created_by_id,fields) values(p.owner_id,p.template||jsonb_build_object(
       'date',d,'departure_time',t,'weekly_plan',p.id,'recurring_group_id',p.id,'recurring',true,'paused',false));
   elsif r.id is not null and ((r.fields->>'paused')::boolean is distinct from (not want)
      or (want and t is distinct from (r.fields->>'departure_time')) or r.fields->>'schedule_hold'='true') then
     update public.rides set fields=fields||jsonb_build_object('paused',not want,'schedule_hold',false,
      'departure_time',case when want then t else fields->>'departure_time' end) where id=r.id;
   end if;
 end loop;
end $$;

create function public.ridezy_plan_changed() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 perform public.ridezy_sync_week(new.id);
 if tg_op='INSERT' and not exists(select from public.rides where fields->>'weekly_plan'=new.id::text) then
   raise exception 'No eligible weekly departures'; end if;
 return new;
end $$;
create trigger ridezy_apply_plan after insert or update on public.ridezy_weekly_plans for each row execute function public.ridezy_plan_changed();

create function public.ridezy_check_plan_booking() returns trigger language plpgsql security invoker set search_path='' as $$
declare trip jsonb;
begin
 if new.fields->>'status'='pending' then
   select fields into trip from public.rides where id=(new.fields->>'ride_id')::uuid for update;
   if trip ? 'weekly_plan' and (trip->>'paused'='true' or trip->>'schedule_hold'='true' or
     trip->>'departure_time' is distinct from new.fields->>'departure_time' or trip->>'date' is distinct from new.fields->>'date') then
     raise exception 'Schedule changed'; end if;
 end if;
 return new;
end $$;
create trigger ridezy_check_plan_booking before insert on public.bookings for each row execute function public.ridezy_check_plan_booking();
create function public.ridezy_roll_weeks() returns void language plpgsql security invoker set search_path='' as $$
declare item uuid;
begin
 for item in select id from public.ridezy_weekly_plans where not paused order by owner_id,id loop
   begin perform public.ridezy_sync_week(item);
   exception when others then raise warning 'Weekly sync failed for %: %',item,sqlstate; end;
 end loop;
end $$;
revoke all on function public.ridezy_sync_week(uuid),public.ridezy_plan_changed(),public.ridezy_check_plan_booking(),public.ridezy_roll_weeks() from public,anon,authenticated;
grant execute on function public.ridezy_sync_week(uuid),public.ridezy_plan_changed(),public.ridezy_check_plan_booking(),public.ridezy_roll_weeks() to service_role;
select cron.schedule('ridezy-weekly-plans','*/15 * * * *','select public.ridezy_roll_weeks()');
