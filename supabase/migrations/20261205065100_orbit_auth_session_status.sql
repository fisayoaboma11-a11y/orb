create or replace function public.orbit_is_my_auth_session_active()
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.sessions as auth_session
    where auth_session.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
      and auth_session.user_id = (select auth.uid())
  );
$$;

revoke all on function public.orbit_is_my_auth_session_active() from public, anon;
grant execute on function public.orbit_is_my_auth_session_active() to authenticated;

notify pgrst, 'reload schema';
