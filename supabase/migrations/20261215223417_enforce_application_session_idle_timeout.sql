-- Protected Data API and Storage access expires after 30 minutes without
-- application activity. Auth itself may still refresh a token, but refreshing
-- does not extend this deadline. The application reports interaction separately.
create table public.auth_session_activity (
  session_id uuid primary key references auth.sessions(id) on delete cascade,
  last_seen_at timestamptz not null
);
alter table public.auth_session_activity enable row level security;
revoke all on table public.auth_session_activity from public, anon, authenticated, service_role;

-- Give existing sessions one grace period at cutover. New sessions use their
-- creation time until their first application activity report.
insert into public.auth_session_activity (session_id, last_seen_at)
select id, pg_catalog.clock_timestamp() from auth.sessions
where not_after is null or not_after > pg_catalog.now();

create or replace function public.has_active_auth_session()
returns boolean
language sql stable security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select auth.uid() is not null and exists (
    select 1 from auth.sessions s
    left join public.auth_session_activity a on a.session_id = s.id
    where s.id = case
      when coalesce(auth.jwt() ->> 'session_id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then (auth.jwt() ->> 'session_id')::uuid
      else null end
      and s.user_id = auth.uid()
      and (s.not_after is null or s.not_after > pg_catalog.now())
      and coalesce(a.last_seen_at, s.created_at) > pg_catalog.now() - interval '30 minutes'
      and not exists (
        select 1 from public.account_access_suspensions a2
        where a2.user_id = s.user_id
          and (a2.resumed_at is null or s.created_at is null or s.created_at <= a2.resumed_at)
      )
  );
$$;
revoke all on function public.has_active_auth_session() from public, anon;
grant execute on function public.has_active_auth_session() to authenticated, service_role;

create function public.touch_active_auth_session()
returns boolean
language plpgsql volatile security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_session_id uuid;
begin
  if not public.has_active_auth_session() then return false; end if;
  v_session_id := (auth.jwt() ->> 'session_id')::uuid;

  -- An expired row must never be revived by a late activity report.
  update public.auth_session_activity a
     set last_seen_at = pg_catalog.clock_timestamp()
   where a.session_id = v_session_id
     and a.last_seen_at > pg_catalog.clock_timestamp() - interval '30 minutes';
  if found then return true; end if;

  insert into public.auth_session_activity (session_id, last_seen_at)
  select s.id, pg_catalog.clock_timestamp() from auth.sessions s
  where s.id = v_session_id and s.user_id = auth.uid()
    and s.created_at > pg_catalog.clock_timestamp() - interval '30 minutes'
  on conflict do nothing;
  return found;
end;
$$;
revoke all on function public.touch_active_auth_session() from public, anon, service_role;
grant execute on function public.touch_active_auth_session() to authenticated;
notify pgrst, 'reload schema';
