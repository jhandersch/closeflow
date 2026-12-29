-- Service callers use narrow operations. Direct table grants are unnecessary
-- for the application and expose encrypted credentials to unrelated code.
create function public.save_user_integration(
  p_user uuid, p_provider text, p_credentials text, p_label text, p_scopes text[]
)
returns void language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_user is null or p_provider is null or p_provider not in ('google', 'slack')
    or p_credentials is null or length(p_credentials) not between 1 and 65536
    or length(coalesce(p_label, '')) > 256 or cardinality(coalesce(p_scopes, '{}')) > 64 then
    raise exception 'Invalid integration' using errcode = '22023';
  end if;
  insert into public.user_integrations (user_id, provider, encrypted_credentials, account_label, scopes)
    values (p_user, p_provider, p_credentials, p_label, coalesce(p_scopes, '{}'))
    on conflict (user_id, provider) do update set encrypted_credentials = excluded.encrypted_credentials,
      account_label = excluded.account_label, scopes = excluded.scopes, updated_at = now();
end;
$$;

create function public.read_user_integration(p_user uuid, p_provider text, p_for_revocation boolean)
returns table (encrypted_credentials text, account_label text, scopes text[])
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_suspended boolean;
begin
  if p_user is null or p_provider is null or p_provider not in ('google', 'slack') or p_for_revocation is null then
    raise exception 'Invalid integration request' using errcode = '22023';
  end if;
  select exists (select 1 from public.account_access_suspensions a where a.user_id = p_user and a.resumed_at is null)
    into v_suspended;
  if v_suspended <> p_for_revocation then
    raise exception 'Integration access not permitted' using errcode = '42501';
  end if;
  return query select i.encrypted_credentials, i.account_label, i.scopes from public.user_integrations i
    where i.user_id = p_user and i.provider = p_provider;
end;
$$;

create function public.list_user_integrations(p_user uuid)
returns table (provider text, account_label text, scopes text[])
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select i.provider, i.account_label, i.scopes from public.user_integrations i where i.user_id = p_user;
$$;

create function public.list_integration_users(p_users uuid[])
returns table (user_id uuid)
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_users is null or cardinality(p_users) > 100 then
    raise exception 'Invalid user list' using errcode = '22023';
  end if;
  return query select distinct i.user_id from public.user_integrations i where i.user_id = any(p_users);
end;
$$;

create function public.delete_user_integration(p_user uuid, p_provider text)
returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_user is null or p_provider is null or p_provider not in ('google', 'slack') then
    raise exception 'Invalid integration' using errcode = '22023';
  end if;
  perform 1 from auth.users where id = p_user for update;
  if not found then raise exception 'Account not found' using errcode = '22023'; end if;
  if exists (select 1 from public.account_access_suspensions where user_id = p_user and resumed_at is null) then
    raise exception 'Suspended integrations require confirmed revocation' using errcode = '42501';
  end if;
  delete from public.user_integrations where user_id = p_user and provider = p_provider;
end;
$$;

revoke all on table public.user_integrations from public, anon, authenticated, service_role;
revoke all on function public.save_user_integration(uuid,text,text,text,text[]),
  public.read_user_integration(uuid,text,boolean), public.list_user_integrations(uuid),
  public.list_integration_users(uuid[]), public.delete_user_integration(uuid,text)
  from public, anon, authenticated;
grant execute on function public.save_user_integration(uuid,text,text,text,text[]),
  public.read_user_integration(uuid,text,boolean), public.list_user_integrations(uuid),
  public.list_integration_users(uuid[]), public.delete_user_integration(uuid,text) to service_role;
notify pgrst, 'reload schema';
