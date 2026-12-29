alter table public.account_access_suspensions
  add column auth_ban_state text check (auth_ban_state in ('pending', 'applying', 'managed', 'external', 'clearing', 'cleared')),
  add column auth_banned_until timestamptz;
update public.account_access_suspensions set auth_ban_state = 'pending' where resumed_at is null;

create function public.track_account_auth_suspension()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    new.auth_ban_state := case when new.resumed_at is null then 'pending' else null end;
    new.auth_banned_until := null;
  elsif new.suspended_at is distinct from old.suspended_at then
    new.auth_ban_state := 'pending';
    new.auth_banned_until := null;
  elsif old.resumed_at is null and new.resumed_at is not null then
    if old.auth_ban_state is distinct from 'cleared' then
      raise exception 'Auth suspension cleanup required' using errcode = '55000';
    end if;
    new.auth_ban_state := null;
    new.auth_banned_until := null;
  end if;
  return new;
end;
$$;
revoke all on function public.track_account_auth_suspension() from public, anon, authenticated;
create trigger track_account_auth_suspension before insert or update on public.account_access_suspensions
  for each row execute function public.track_account_auth_suspension();

alter table public.platform_access_events drop constraint platform_access_events_action_check;
alter table public.platform_access_events add constraint platform_access_events_action_check
  check (action in ('suspended', 'resumed', 'integration_revoked', 'auth_ban_state_changed'));
alter table public.platform_access_events add column auth_ban_state text
  check (auth_ban_state is null or auth_ban_state in ('pending', 'applying', 'managed', 'external', 'clearing', 'cleared'));

create function public.record_account_auth_ban_state(
  p_target uuid, p_actor uuid, p_expected text, p_state text, p_until timestamptz, p_reason text
)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $$
declare v_state text;
begin
  if p_target is null or p_actor is null or p_target = p_actor
    or p_reason is null or p_reason not in ('offboarding', 'security', 'correction')
    or p_state is null or p_state not in ('pending', 'applying', 'managed', 'external', 'clearing', 'cleared')
    or (p_state in ('managed', 'clearing') and (p_until is null or p_until <= now()))
    or (p_state not in ('managed', 'clearing') and p_until is not null) then
    raise exception 'Invalid auth suspension state' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users where id = p_actor) then
    raise exception 'Actor not found' using errcode = '22023';
  end if;
  select auth_ban_state into v_state from public.account_access_suspensions
    where user_id = p_target and resumed_at is null for update;
  if not found or v_state is distinct from p_expected then return false; end if;
  if not ((v_state = 'pending' and p_state = 'applying')
    or (v_state = 'applying' and p_state in ('managed', 'external'))
    or (v_state = 'managed' and p_state in ('clearing', 'cleared', 'external'))
    or (v_state = 'clearing' and p_state in ('cleared', 'external'))
    or (v_state = 'external' and p_state in ('cleared', 'pending'))
    or (v_state = 'cleared' and p_state = 'pending')) then
    raise exception 'Invalid auth suspension transition' using errcode = '22023';
  end if;
  update public.account_access_suspensions set auth_ban_state = p_state, auth_banned_until = p_until
    where user_id = p_target;
  insert into public.platform_access_events (target_user_id, actor_user_id, action, reason, auth_ban_state)
    values (p_target, p_actor, 'auth_ban_state_changed', p_reason, p_state);
  return true;
end;
$$;
revoke all on function public.record_account_auth_ban_state(uuid,uuid,text,text,timestamptz,text)
  from public, anon, authenticated;
grant execute on function public.record_account_auth_ban_state(uuid,uuid,text,text,timestamptz,text) to service_role;
notify pgrst, 'reload schema';
