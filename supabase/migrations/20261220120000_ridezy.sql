create table public.ridezy_users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text, full_name text,
  role text not null default 'user' check(role in ('user','admin','verifier','moderator')),
  created_date timestamptz not null default now()
);
alter table public.ridezy_users enable row level security;
revoke all on public.ridezy_users from public, anon, authenticated;
grant select (id, role) on public.ridezy_users to authenticated;
grant select, update(role) on public.ridezy_users to service_role;
create policy read_own_role on public.ridezy_users for select to authenticated using (id = (select auth.uid()));

create function public.ridezy_sync_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.ridezy_users(id,email,full_name,created_date)
  values(new.id,new.email,new.raw_user_meta_data->>'full_name',new.created_at)
  on conflict(id) do update set email=excluded.email, full_name=excluded.full_name;
  return new;
end $$;
revoke all on function public.ridezy_sync_user() from public, anon, authenticated;
create trigger ridezy_sync after insert or update of email,raw_user_meta_data on auth.users
for each row execute function public.ridezy_sync_user();
insert into public.ridezy_users(id,email,full_name,created_date)
select id,email,raw_user_meta_data->>'full_name',created_at from auth.users on conflict do nothing;

-- Keep the existing Ridezy fields in JSONB and index the main relationships.
create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  created_by_id uuid references public.ridezy_users(id) on delete set null,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  fields jsonb not null default '{}' check(jsonb_typeof(fields)='object')
);
alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;
grant select, insert, update on public.profiles to service_role;
create index on public.profiles(created_by_id,created_date desc);
create table public.rides (
  id uuid primary key default gen_random_uuid(),
  created_by_id uuid references public.ridezy_users(id) on delete set null,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  fields jsonb not null default '{}' check(jsonb_typeof(fields)='object')
);
alter table public.rides enable row level security;
revoke all on public.rides from public, anon, authenticated;
grant select, insert, update on public.rides to service_role;
create index on public.rides(created_by_id,created_date desc);
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  created_by_id uuid references public.ridezy_users(id) on delete set null,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  fields jsonb not null default '{}' check(jsonb_typeof(fields)='object')
);
alter table public.bookings enable row level security;
revoke all on public.bookings from public, anon, authenticated;
grant select, insert, update on public.bookings to service_role;
create index on public.bookings(created_by_id,created_date desc);
create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  created_by_id uuid references public.ridezy_users(id) on delete set null,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  fields jsonb not null default '{}' check(jsonb_typeof(fields)='object')
);
alter table public.chat_messages enable row level security;
revoke all on public.chat_messages from public, anon, authenticated;
grant select, insert, update on public.chat_messages to service_role;
create index on public.chat_messages(created_by_id,created_date desc);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  created_by_id uuid references public.ridezy_users(id) on delete set null,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  fields jsonb not null default '{}' check(jsonb_typeof(fields)='object')
);
alter table public.notifications enable row level security;
revoke all on public.notifications from public, anon, authenticated;
grant select, insert, update on public.notifications to service_role;
create index on public.notifications(created_by_id,created_date desc);
create table public.pillion_requests (
  id uuid primary key default gen_random_uuid(),
  created_by_id uuid references public.ridezy_users(id) on delete set null,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  fields jsonb not null default '{}' check(jsonb_typeof(fields)='object')
);
alter table public.pillion_requests enable row level security;
revoke all on public.pillion_requests from public, anon, authenticated;
grant select, insert, update on public.pillion_requests to service_role;
create index on public.pillion_requests(created_by_id,created_date desc);
create table public.ride_alerts (
  id uuid primary key default gen_random_uuid(),
  created_by_id uuid references public.ridezy_users(id) on delete set null,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  fields jsonb not null default '{}' check(jsonb_typeof(fields)='object')
);
alter table public.ride_alerts enable row level security;
revoke all on public.ride_alerts from public, anon, authenticated;
grant select, insert, update on public.ride_alerts to service_role;
create index on public.ride_alerts(created_by_id,created_date desc);
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  created_by_id uuid references public.ridezy_users(id) on delete set null,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  fields jsonb not null default '{}' check(jsonb_typeof(fields)='object')
);
alter table public.support_tickets enable row level security;
revoke all on public.support_tickets from public, anon, authenticated;
grant select, insert, update on public.support_tickets to service_role;
create index on public.support_tickets(created_by_id,created_date desc);
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  created_by_id uuid references public.ridezy_users(id) on delete set null,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  fields jsonb not null default '{}' check(jsonb_typeof(fields)='object')
);
alter table public.reports enable row level security;
revoke all on public.reports from public, anon, authenticated;
grant select, insert, update on public.reports to service_role;
create index on public.reports(created_by_id,created_date desc);
create table public.buddies (
  id uuid primary key default gen_random_uuid(),
  created_by_id uuid references public.ridezy_users(id) on delete set null,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  fields jsonb not null default '{}' check(jsonb_typeof(fields)='object')
);
alter table public.buddies enable row level security;
revoke all on public.buddies from public, anon, authenticated;
grant select, insert, update on public.buddies to service_role;
create index on public.buddies(created_by_id,created_date desc);
create table public.app_config (
  id uuid primary key default gen_random_uuid(),
  created_by_id uuid references public.ridezy_users(id) on delete set null,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  fields jsonb not null default '{}' check(jsonb_typeof(fields)='object')
);
alter table public.app_config enable row level security;
revoke all on public.app_config from public, anon, authenticated;
grant select, insert, update on public.app_config to service_role;
create index on public.app_config(created_by_id,created_date desc);
create table public.reduction_requests (
  id uuid primary key default gen_random_uuid(),
  created_by_id uuid references public.ridezy_users(id) on delete set null,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  fields jsonb not null default '{}' check(jsonb_typeof(fields)='object')
);
alter table public.reduction_requests enable row level security;
revoke all on public.reduction_requests from public, anon, authenticated;
grant select, insert, update on public.reduction_requests to service_role;
create index on public.reduction_requests(created_by_id,created_date desc);
create unique index on public.profiles((fields->>'user_id'));
create index on public.bookings((fields->>'ride_id'));
create index on public.chat_messages((fields->>'booking_id'),created_date);
create index on public.notifications((fields->>'user_id'),created_date desc);
create index on public.rides((fields->>'date'),(fields->>'status'));

-- Merge partial changes and increments under the row lock.
create function public.ridezy_merge() returns trigger language plpgsql set search_path='' as $$
declare k text; amount jsonb;
begin
  for k,amount in select * from jsonb_each(coalesce(new.fields->'$inc','{}')) loop
    new.fields := jsonb_set(new.fields,array[k],to_jsonb(coalesce((old.fields->>k)::numeric,0)+amount::numeric));
  end loop;
  new.fields := old.fields || (new.fields - '$inc');
  new.updated_date := now();
  return new;
end $$;
revoke all on function public.ridezy_merge() from public, anon, authenticated;
create trigger merge_fields before update of fields on public.profiles for each row execute function public.ridezy_merge();
create trigger merge_fields before update of fields on public.rides for each row execute function public.ridezy_merge();
create trigger merge_fields before update of fields on public.bookings for each row execute function public.ridezy_merge();
create trigger merge_fields before update of fields on public.chat_messages for each row execute function public.ridezy_merge();
create trigger merge_fields before update of fields on public.notifications for each row execute function public.ridezy_merge();
create trigger merge_fields before update of fields on public.pillion_requests for each row execute function public.ridezy_merge();
create trigger merge_fields before update of fields on public.ride_alerts for each row execute function public.ridezy_merge();
create trigger merge_fields before update of fields on public.support_tickets for each row execute function public.ridezy_merge();
create trigger merge_fields before update of fields on public.reports for each row execute function public.ridezy_merge();
create trigger merge_fields before update of fields on public.buddies for each row execute function public.ridezy_merge();
create trigger merge_fields before update of fields on public.app_config for each row execute function public.ridezy_merge();
create trigger merge_fields before update of fields on public.reduction_requests for each row execute function public.ridezy_merge();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('ridezy-private','ridezy-private',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf']);
create policy ridezy_upload on storage.objects for insert to authenticated
with check(bucket_id='ridezy-private' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy ridezy_private_read on storage.objects for select to authenticated
using(bucket_id='ridezy-private' and (storage.foldername(name))[1]=(select auth.uid())::text);
