-- Read-only verification of the deployed backend access contract.
-- Run in an authorized SQL session. The result contains no customer records.
with allowed_tables(tab, privileges) as (
  values
    ('workspaces', array['SELECT']), ('profiles', array['SELECT']),
    ('usage', array['SELECT']), ('automations', array['SELECT']),
    ('workspace_members', array['SELECT']), ('leads', array['SELECT', 'UPDATE']),
    ('tasks', array['SELECT', 'INSERT']), ('activities', array['SELECT', 'INSERT']),
    ('audit_logs', array['SELECT', 'INSERT']), ('automation_runs', array['INSERT', 'UPDATE']),
    ('subscriptions', array['SELECT', 'INSERT', 'UPDATE'])
), table_checks as (
  select format('table %s %s', t.tablename, p) as check_name,
    coalesce(p = any(a.privileges), false) as expected,
    has_table_privilege('service_role', format('public.%I', t.tablename), p) as actual
  from pg_tables t
  left join allowed_tables a on a.tab = t.tablename
  cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p
  where t.schemaname = 'public'
), required_tables as (
  select 'required table ' || tab as check_name, true as expected,
    to_regclass(format('public.%I', tab)) is not null as actual
  from allowed_tables
), allowed_functions(signature, authenticated) as (
  values
    ('public.has_active_auth_session()', true), ('public.has_active_aal2_session()', true),
    ('public.workspace_role_of(uuid)', true), ('public.is_workspace_member(uuid)', true),
    ('public.can_write_workspace(uuid)', true), ('public.create_workspace_with_limit(text,text,text,text)', true),
    ('public.check_rate_limit(text,integer,integer)', false),
    ('public.set_account_access_suspension(uuid,uuid,boolean,text)', false),
    ('public.finish_account_integration_revocation(uuid,uuid,text,text)', false),
    ('public.record_account_auth_ban_state(uuid,uuid,text,text,timestamptz,text)', false),
    ('public.save_user_integration(uuid,text,text,text,text[])', false),
    ('public.read_user_integration(uuid,text,boolean)', false),
    ('public.list_user_integrations(uuid)', false), ('public.list_integration_users(uuid[])', false),
    ('public.delete_user_integration(uuid,text)', false), ('public.get_account_access_status(uuid[])', false)
), function_checks as (
  select format('function %s %s', f.signature, r.role_name) as check_name,
    case r.role_name when 'anon' then false when 'authenticated' then f.authenticated else true end as expected,
    has_function_privilege(r.role_name, to_regprocedure(f.signature), 'EXECUTE') as actual
  from allowed_functions f cross join (values ('anon'), ('authenticated'), ('service_role')) r(role_name)
), private_checks as (
  select format('private table %s %s %s', t.tab, r.role_name, p) as check_name, false as expected,
    has_table_privilege(r.role_name, to_regclass(format('public.%I', t.tab)), p) as actual
  from (values ('user_integrations'), ('account_access_suspensions'), ('platform_access_events')) t(tab)
  cross join (values ('anon'), ('authenticated'), ('service_role')) r(role_name)
  cross join unnest(array['SELECT','INSERT','UPDATE','DELETE']) p
), column_checks as (
  select format('automation_runs SELECT %s', column_name) as check_name,
    column_name in ('automation_id', 'dedupe_key') as expected,
    has_column_privilege('service_role', 'public.automation_runs', column_name, 'SELECT') as actual
  from information_schema.columns where table_schema = 'public' and table_name = 'automation_runs'
), configuration_checks as (
  select 'private bucket' as check_name, true as expected,
    (select not public from storage.buckets where id = 'closeflow-files') as actual
  union all
  select 'Data API hook', true, exists (
    select 1 from pg_db_role_setting s cross join lateral unnest(s.setconfig) cfg
    where s.setrole = (select oid from pg_roles where rolname = 'authenticator')
      and cfg = 'pgrst.db_pre_request=public.enforce_account_access'
  )
  union all
  select 'private access tables RLS', true, count(*) = 2 from pg_class
    where oid in ('public.account_access_suspensions'::regclass, 'public.platform_access_events'::regclass)
      and relrowsecurity
  union all
  select 'storage session policy', true, exists (
    select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'closeflow_files_require_active_session'
  )
), checks as (
  select * from table_checks union all select * from required_tables
  union all select * from function_checks union all select * from private_checks
  union all select * from column_checks union all select * from configuration_checks
)
select count(*) as checks, count(*) filter (where actual is distinct from expected) as mismatches,
  coalesce(jsonb_agg(check_name order by check_name) filter (where actual is distinct from expected), '[]'::jsonb) as details
from checks;
