-- Gate all PostgREST operations, including SECURITY DEFINER RPCs, for
-- authenticated users whose sessions are no longer permitted.
create function public.enforce_account_access()
returns void
language plpgsql stable security invoker
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if current_user = 'authenticated' then
    if not public.has_active_auth_session() then
      raise sqlstate 'PT403' using message = 'Account access is suspended or the session has ended.';
    end if;
  end if;
end;
$$;
revoke all on function public.enforce_account_access() from public;
grant execute on function public.enforce_account_access() to anon, authenticated, service_role;

-- Preserve an existing project hook rather than silently replacing it.
do $$
begin
  if exists (
    select 1 from pg_db_role_setting s
    cross join lateral unnest(s.setconfig) cfg
    where s.setrole in (0, (select oid from pg_roles where rolname = 'authenticator'))
      and cfg like 'pgrst.db_pre_request=%'
      and cfg <> 'pgrst.db_pre_request=public.enforce_account_access'
  ) then
    raise exception 'An existing PostgREST pre-request hook must be composed with account access checks';
  end if;
end;
$$;
alter role authenticator set pgrst.db_pre_request = 'public.enforce_account_access';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
