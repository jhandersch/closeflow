-- Status is returned only for the requested account IDs. Audit writes remain
-- inside the existing, transactional account operations.
create function public.get_account_access_status(p_users uuid[])
returns table (user_id uuid, resumed_at timestamptz, auth_ban_state text, auth_banned_until timestamptz)
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_users is null or cardinality(p_users) > 200 then
    raise exception 'Invalid user list' using errcode = '22023';
  end if;
  return query select a.user_id, a.resumed_at, a.auth_ban_state, a.auth_banned_until
    from public.account_access_suspensions a where a.user_id = any(p_users);
end;
$$;
revoke all on function public.get_account_access_status(uuid[]) from public, anon, authenticated;
grant execute on function public.get_account_access_status(uuid[]) to service_role;
revoke all on table public.account_access_suspensions, public.platform_access_events
  from public, anon, authenticated, service_role;
notify pgrst, 'reload schema';
