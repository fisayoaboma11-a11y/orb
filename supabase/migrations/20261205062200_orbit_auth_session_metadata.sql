create table public.orbit_auth_session_metadata (
  session_id uuid primary key references auth.sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  client_ip inet,
  location_city text,
  location_region text,
  location_country text,
  updated_at timestamptz not null default now()
);

alter table public.orbit_auth_session_metadata enable row level security;
revoke all on table public.orbit_auth_session_metadata from public, anon, authenticated;

create or replace function public.orbit_record_my_auth_session_metadata(
  p_client_ip inet,
  p_location_city text,
  p_location_region text,
  p_location_country text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_session_id uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
begin
  if current_user_id is null or current_session_id is null then
    raise exception 'An authenticated session is required to record device details.'
      using errcode = '42501';
  end if;

  if not exists (
    select 1
    from auth.sessions as auth_session
    where auth_session.id = current_session_id
      and auth_session.user_id = current_user_id
  ) then
    raise exception 'The current authentication session could not be verified.'
      using errcode = '42501';
  end if;

  insert into public.orbit_auth_session_metadata (
    session_id,
    user_id,
    client_ip,
    location_city,
    location_region,
    location_country,
    updated_at
  )
  values (
    current_session_id,
    current_user_id,
    p_client_ip,
    left(nullif(trim(p_location_city), ''), 100),
    left(nullif(trim(p_location_region), ''), 100),
    left(nullif(trim(p_location_country), ''), 100),
    now()
  )
  on conflict (session_id) do update
  set
    client_ip = excluded.client_ip,
    location_city = excluded.location_city,
    location_region = excluded.location_region,
    location_country = excluded.location_country,
    updated_at = excluded.updated_at
  where public.orbit_auth_session_metadata.user_id = excluded.user_id;

  return found;
end;
$$;

revoke all on function public.orbit_record_my_auth_session_metadata(inet, text, text, text) from public, anon;
grant execute on function public.orbit_record_my_auth_session_metadata(inet, text, text, text) to authenticated;

create or replace function public.orbit_list_my_auth_sessions_v2()
returns table (
  session_id uuid,
  created_at timestamptz,
  last_active_at timestamptz,
  user_agent text,
  ip_address text,
  is_current boolean,
  location_city text,
  location_region text,
  location_country text
)
language sql
security definer
set search_path = ''
as $$
  select
    auth_session.id,
    coalesce(auth_session.created_at, now()),
    coalesce(auth_session.refreshed_at, auth_session.updated_at, auth_session.created_at, now()),
    auth_session.user_agent,
    session_metadata.client_ip::text,
    coalesce(auth_session.id::text = auth.jwt() ->> 'session_id', false),
    session_metadata.location_city,
    session_metadata.location_region,
    session_metadata.location_country
  from auth.sessions as auth_session
  left join public.orbit_auth_session_metadata as session_metadata
    on session_metadata.session_id = auth_session.id
    and session_metadata.user_id = auth_session.user_id
  where auth_session.user_id = (select auth.uid())
  order by coalesce(auth_session.refreshed_at, auth_session.updated_at, auth_session.created_at, now()) desc;
$$;

revoke all on function public.orbit_list_my_auth_sessions_v2() from public, anon;
grant execute on function public.orbit_list_my_auth_sessions_v2() to authenticated;

notify pgrst, 'reload schema';
