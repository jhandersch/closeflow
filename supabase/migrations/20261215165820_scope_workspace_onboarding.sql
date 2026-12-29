-- Create only the caller's first workspace and its initial records in one transaction.
-- The narrow operation permits initial setup before the owner has enrolled MFA.
create function public.create_workspace_with_onboarding(
  p_name text, p_slug text, p_industry text, p_size text, p_mode text,
  p_lead_name text, p_lead_company text, p_lead_status text, p_lead_value numeric
)
returns table (workspace_id uuid, slug text)
language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $$
declare
  v_user_id uuid := auth.uid();
  v_workspace record;
begin
  if v_user_id is null or not public.has_active_auth_session() then
    raise exception 'Active session required' using errcode = '42501';
  end if;
  if p_name is null or length(btrim(p_name)) not between 1 and 200
    or length(coalesce(p_slug, '')) > 200 or length(coalesce(p_industry, '')) > 100
    or length(coalesce(p_size, '')) > 50 or p_mode is null or p_mode not in ('lead', 'demo') then
    raise exception 'Invalid workspace details' using errcode = '22023';
  end if;
  if p_mode = 'lead' and (
    p_lead_name is null or length(btrim(p_lead_name)) not between 1 and 200
    or p_lead_company is null or length(btrim(p_lead_company)) not between 1 and 200
    or p_lead_status is null or p_lead_status not in ('new', 'contacted', 'proposal', 'won', 'lost')
    or p_lead_value is null or p_lead_value < 0 or p_lead_value > 1000000000000
    or p_lead_value = 'NaN'::numeric
  ) then raise exception 'Invalid initial lead' using errcode = '22023'; end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user_id::text, 0));
  if exists (select 1 from public.workspace_members m where m.user_id = v_user_id) then
    raise exception 'Workspace already exists' using errcode = '23514';
  end if;
  select * into v_workspace from public.create_workspace_with_limit(p_name, p_slug, p_industry, p_size);
  insert into public.profiles (id, company_name) values (v_user_id, btrim(p_name))
    on conflict (id) do update set company_name = excluded.company_name;
  if p_mode = 'lead' then
    insert into public.leads (workspace_id, user_id, name, company, status, value, notes, stage_changed_at, last_activity_at)
      values (v_workspace.workspace_id, v_user_id, btrim(p_lead_name), btrim(p_lead_company), p_lead_status,
        p_lead_value, null, now(), now());
  end if;
  return query select v_workspace.workspace_id::uuid, v_workspace.slug::text;
end;
$$;
revoke all on function public.create_workspace_with_onboarding(text,text,text,text,text,text,text,text,numeric)
  from public, anon, authenticated;
grant execute on function public.create_workspace_with_onboarding(text,text,text,text,text,text,text,text,numeric)
  to authenticated;
notify pgrst, 'reload schema';
