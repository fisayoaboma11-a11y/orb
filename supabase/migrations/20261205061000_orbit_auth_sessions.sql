create or replace function public.orbit_list_my_auth_sessions()
returns table (
  session_id uuid,
  created_at timestamptz,
  last_active_at timestamptz,
  user_agent text,
  ip_address text,
  is_current boolean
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
    auth_session.ip::text,
    coalesce(auth_session.id::text = auth.jwt() ->> 'session_id', false)
  from auth.sessions as auth_session
  where auth_session.user_id = (select auth.uid())
  order by coalesce(auth_session.refreshed_at, auth_session.updated_at, auth_session.created_at, now()) desc;
$$;

revoke all on function public.orbit_list_my_auth_sessions() from public, anon;
grant execute on function public.orbit_list_my_auth_sessions() to authenticated;

create or replace function public.orbit_revoke_my_auth_session(target_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication is required to remove a session.'
      using errcode = '42501';
  end if;

  if target_session_id is null then
    raise exception 'A session ID is required.'
      using errcode = '22023';
  end if;

  delete from auth.sessions as auth_session
  where auth_session.id = target_session_id
    and auth_session.user_id = current_user_id;

  return found;
end;
$$;

revoke all on function public.orbit_revoke_my_auth_session(uuid) from public, anon;
grant execute on function public.orbit_revoke_my_auth_session(uuid) to authenticated;
