-- Serialize integration writes with suspension and prevent restoring an account
-- while external grants still require cleanup.
create function public.reject_suspended_integration_write()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $$
begin
  perform 1 from auth.users where id = new.user_id for update;
  if exists (select 1 from public.account_access_suspensions
    where user_id = new.user_id and resumed_at is null) then
    raise exception 'Account access is suspended' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.reject_suspended_integration_write() from public, anon, authenticated;
create trigger reject_suspended_integration_write
  before insert or update on public.user_integrations
  for each row execute function public.reject_suspended_integration_write();

alter table public.platform_access_events drop constraint platform_access_events_action_check;
alter table public.platform_access_events add constraint platform_access_events_action_check
  check (action in ('suspended', 'resumed', 'integration_revoked'));
alter table public.platform_access_events add column provider text
  check (provider is null or provider in ('google', 'slack'));

create or replace function public.set_account_access_suspension(
  p_target_user_id uuid, p_actor_user_id uuid, p_suspended boolean, p_reason text
)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $$
declare was_suspended boolean; changed_at timestamptz;
begin
  if p_target_user_id is null or p_actor_user_id is null or p_suspended is null
    or p_target_user_id = p_actor_user_id or p_reason is null
    or p_reason not in ('offboarding', 'security', 'correction') then
    raise exception 'Invalid suspension request' using errcode = '22023';
  end if;
  perform 1 from auth.users where id = p_target_user_id for update;
  if not found then raise exception 'Target not found' using errcode = 'P0002'; end if;
  perform 1 from auth.users where id = p_actor_user_id;
  if not found then raise exception 'Actor not found' using errcode = '22023'; end if;
  select resumed_at is null into was_suspended from public.account_access_suspensions
    where user_id = p_target_user_id;
  if coalesce(was_suspended, false) = p_suspended then return false; end if;
  if not p_suspended and exists (select 1 from public.user_integrations where user_id = p_target_user_id) then
    raise exception 'Integration cleanup required' using errcode = '55000';
  end if;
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

-- Called only after the provider confirms revocation.
create function public.finish_account_integration_revocation(
  p_target_user_id uuid, p_actor_user_id uuid, p_provider text, p_reason text
)
returns void language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_target_user_id is null or p_actor_user_id is null or p_target_user_id = p_actor_user_id
    or p_provider is null or p_provider not in ('google', 'slack')
    or p_reason is null or p_reason not in ('offboarding', 'security') then
    raise exception 'Invalid cleanup request' using errcode = '22023';
  end if;
  perform 1 from auth.users where id = p_target_user_id for update;
  if not found or not exists (select 1 from public.account_access_suspensions
    where user_id = p_target_user_id and resumed_at is null) then
    raise exception 'Account is not suspended' using errcode = '55000';
  end if;
  if not exists (select 1 from auth.users where id = p_actor_user_id) then
    raise exception 'Actor not found' using errcode = '22023';
  end if;
  delete from public.user_integrations where user_id = p_target_user_id and provider = p_provider;
  if found then
    insert into public.platform_access_events (target_user_id, actor_user_id, action, reason, provider)
      values (p_target_user_id, p_actor_user_id, 'integration_revoked', p_reason, p_provider);
  end if;
end;
$$;
revoke all on function public.finish_account_integration_revocation(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.finish_account_integration_revocation(uuid, uuid, text, text) to service_role;
notify pgrst, 'reload schema';
