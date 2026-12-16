-- Application-level suspension is reversible and preserves customer data.
-- Only the trusted server may change it. Old sessions stay invalid after resume.
create table public.account_access_suspensions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  suspended_at timestamptz not null,
  resumed_at timestamptz
);
alter table public.account_access_suspensions enable row level security;
revoke all on public.account_access_suspensions from public, anon, authenticated, service_role;
grant select on public.account_access_suspensions to service_role;

create table public.platform_access_events (
  id uuid primary key default gen_random_uuid(),
  target_user_id uuid not null,
  actor_user_id uuid not null,
  action text not null check (action in ('suspended', 'resumed')),
  reason text not null check (reason in ('offboarding', 'security', 'correction')),
  created_at timestamptz not null default now()
);
alter table public.platform_access_events enable row level security;
revoke all on public.platform_access_events from public, anon, authenticated, service_role;
grant select on public.platform_access_events to service_role;

create or replace function public.has_active_auth_session()
returns boolean
language sql stable security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select auth.uid() is not null and exists (
    select 1 from auth.sessions s
    where s.id = case
      when coalesce(auth.jwt() ->> 'session_id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then (auth.jwt() ->> 'session_id')::uuid
      else null end
      and s.user_id = auth.uid()
      and (s.not_after is null or s.not_after > pg_catalog.now())
      and not exists (
        select 1 from public.account_access_suspensions a
        where a.user_id = s.user_id
          and (a.resumed_at is null or s.created_at is null or s.created_at <= a.resumed_at)
      )
  );
$$;
revoke all on function public.has_active_auth_session() from public, anon;
grant execute on function public.has_active_auth_session() to authenticated;

-- The caller is the trusted application server after platform-admin and MFA
-- authorization. State and audit event are committed together.
create function public.set_account_access_suspension(
  p_target_user_id uuid, p_actor_user_id uuid, p_suspended boolean, p_reason text
)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  was_suspended boolean;
  changed_at timestamptz;
begin
  if p_target_user_id is null or p_actor_user_id is null or p_suspended is null
    or p_target_user_id = p_actor_user_id
    or p_reason is null or p_reason not in ('offboarding', 'security', 'correction') then
    raise exception 'Invalid suspension request' using errcode = '22023';
  end if;
  perform 1 from auth.users where id = p_target_user_id for update;
  if not found then raise exception 'Target not found' using errcode = 'P0002'; end if;
  perform 1 from auth.users where id = p_actor_user_id;
  if not found then raise exception 'Actor not found' using errcode = '22023'; end if;
  select resumed_at is null into was_suspended
    from public.account_access_suspensions where user_id = p_target_user_id;
  if coalesce(was_suspended, false) = p_suspended then return false; end if;
  changed_at := pg_catalog.clock_timestamp();
  if p_suspended then
    insert into public.account_access_suspensions (user_id, suspended_at, resumed_at)
      values (p_target_user_id, changed_at, null)
      on conflict (user_id) do update set suspended_at = excluded.suspended_at, resumed_at = null;
  else
    update public.account_access_suspensions set resumed_at = changed_at where user_id = p_target_user_id;
  end if;
  insert into public.platform_access_events (target_user_id, actor_user_id, action, reason)
    values (p_target_user_id, p_actor_user_id, case when p_suspended then 'suspended' else 'resumed' end, p_reason);
  return true;
end;
$$;
revoke all on function public.set_account_access_suspension(uuid, uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.set_account_access_suspension(uuid, uuid, boolean, text) to service_role;

-- Restrictive policies preserve each table's existing permissive policies.
-- All authenticated application-table access also requires a live session.
do $$
declare t record;
begin
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relrowsecurity
  loop
    execute format(
      'create policy require_active_account_session on public.%I as restrictive for all to authenticated using ((select public.has_active_auth_session())) with check ((select public.has_active_auth_session()))',
      t.relname
    );
  end loop;
end;
$$;

create policy closeflow_files_require_active_session on storage.objects
  as restrictive for all to authenticated
  using (bucket_id <> 'closeflow-files' or (select public.has_active_auth_session()))
  with check (bucket_id <> 'closeflow-files' or (select public.has_active_auth_session()));

notify pgrst, 'reload schema';
