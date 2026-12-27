-- Run after 20261227140000_ridezy_launch_fixes.sql.

-- A suspended person can still log in, but only to read why.
alter table public.ridezy_users
  add column suspended_at timestamptz,
  add column suspended_reason text,
  add column suspended_by uuid references public.ridezy_users(id) on delete set null;
grant select(suspended_at,suspended_reason) on public.ridezy_users to authenticated;
grant update(suspended_at,suspended_reason,suspended_by) on public.ridezy_users to service_role;

-- Finds people for the admin page by name, email or phone, newest first. An empty search lists everyone.
create function public.ridezy_find_people(p_query text, p_limit int, p_offset int)
returns table(total bigint,id uuid,email text,name text,phone text,role text,created_date timestamptz,suspended_at timestamptz,
  suspended_reason text,last_login_at text,account_status text,verification_status text,no_show_count int)
language sql stable security invoker set search_path='' as $$
  with wanted as (select lower(trim(p_query)) as q, regexp_replace(regexp_replace(p_query,'\D','','g'),'^91(?=\d{10}$)','') as digits)
  select count(*) over(),u.id,u.email,coalesce(nullif(p.fields->>'name',''),u.full_name),p.fields->>'phone',u.role,u.created_date,
    u.suspended_at,u.suspended_reason,p.fields->>'last_login_at',p.fields->>'account_status',p.fields->>'verification_status',
    coalesce((p.fields->>'no_show_count')::int,0)
  from public.ridezy_users u left join public.profiles p on p.fields->>'user_id'=u.id::text cross join wanted w
  where position(w.q in lower(concat_ws(' ',p.fields->>'name',u.full_name,u.email)))>0
    or (length(w.digits)>=4 and position(w.digits in coalesce(p.fields->>'phone',''))>0)
  order by u.created_date desc,u.id limit p_limit offset p_offset
$$;
revoke all on function public.ridezy_find_people(text,int,int) from public,anon,authenticated;
grant execute on function public.ridezy_find_people(text,int,int) to service_role;
