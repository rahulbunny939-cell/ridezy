create extension if not exists pg_cron;
create table public.ridezy_wa_sessions (
  user_id uuid primary key references public.ridezy_users(id) on delete cascade,
  phone text not null check (phone ~ '^91[6-9][0-9]{9}$'),
  code text not null unique, expires_at timestamptz not null, received boolean not null default false
);
alter table public.ridezy_wa_sessions enable row level security;
revoke all on public.ridezy_wa_sessions from public, anon, authenticated;
grant select,insert,update,delete on public.ridezy_wa_sessions to service_role;
create function public.ridezy_confirm_phone(uid uuid, challenge text) returns boolean
language plpgsql security invoker set search_path='' as $$
declare target text;
begin
 delete from public.ridezy_wa_sessions where user_id=uid and code=challenge and received and expires_at>now() returning phone into target;
 if target is null then return false; end if;
 perform pg_advisory_xact_lock(hashtext(target));
 update public.profiles set fields=fields||'{"mobile_verified":false,"share_direct_calls":false}'::jsonb
 where created_by_id<>uid and fields->>'phone'=substr(target,3) and fields->>'mobile_verified'='true';
 update public.profiles set fields=fields||'{"mobile_verified":true}'::jsonb where created_by_id=uid and fields->>'phone'=substr(target,3);
 if not found then raise exception 'Save your current phone before confirming'; end if;
 return true;
end $$;
revoke all on function public.ridezy_confirm_phone(uuid,text) from public,anon,authenticated;
grant execute on function public.ridezy_confirm_phone(uuid,text) to service_role;

create function public.ridezy_booking_privacy() returns trigger language plpgsql set search_path='' as $$
begin
 new.fields := new.fields - 'start_pin';
 if new.fields->>'status' is distinct from 'accepted' or new.fields->>'ride_status' in ('completed','in_progress') or new.fields->>'heading' is distinct from 'true' then
   new.fields := (new.fields - array['host_lat','host_lng','host_live_lat','host_live_lng','host_live_at','eta_minutes']) || '{"heading":false}'::jsonb;
 end if;
 return new;
end $$;
revoke all on function public.ridezy_booking_privacy() from public,anon,authenticated;
create trigger z_booking_privacy before insert or update of fields on public.bookings for each row execute function public.ridezy_booking_privacy();
create function public.ridezy_auto_settle() returns void language sql security invoker set search_path='' as $$
 with settled as (
 update public.bookings set fields=fields||jsonb_build_object('payment_status','paid','payment_method','auto','settled_at',now())
 where fields->>'status'='accepted' and fields->>'ride_status'='completed'
 and coalesce(fields->>'payment_status','unpaid') in ('unpaid','reported_paid')
 and fields->>'completed_at' is not null and (fields->>'completed_at')::timestamptz <= now()-interval '24 hours'
 returning id,created_by_id,fields)
 insert into public.notifications(created_by_id,fields)
 select who,jsonb_build_object('user_id',who,'title','Ride settled','body','The 24-hour reporting period has ended.','read',false,'ride_id',s.fields->>'ride_id','booking_id',s.id)
 from settled s cross join lateral unnest(array[s.created_by_id,(s.fields->>'driver_id')::uuid]) who where who is not null;
 delete from public.ridezy_wa_sessions where expires_at < now();
$$;
revoke all on function public.ridezy_auto_settle() from public,anon,authenticated;
select cron.schedule('ridezy-auto-settle','* * * * *','select public.ridezy_auto_settle()');
