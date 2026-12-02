-- Read-only catalog report for planning privileged MFA enforcement.
-- Run against local/target Supabase SQL editor. This script makes no changes.
-- Review all result sets; an AAL text match is only a static indicator, not proof.

-- 1) RLS coverage and policy expressions for public tables and Storage objects.
select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  p.policyname,
  p.cmd,
  p.roles::text as policy_roles,
  coalesce(p.qual, '') as using_expression,
  coalesce(p.with_check, '') as check_expression,
  (coalesce(p.qual, '') || ' ' || coalesce(p.with_check, '') ~* 'aal') as mentions_aal,
  (coalesce(p.qual, '') || ' ' || coalesce(p.with_check, '') ~* 'is_workspace_member|is_workspace_manager|can_write_workspace|workspace_role_of|can_access_workspace_file_folder') as mentions_workspace_helper
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
left join pg_policies p
  on p.schemaname = n.nspname
 and p.tablename = c.relname
where c.relkind in ('r', 'p')
  and (
    n.nspname = 'public'
    or (n.nspname = 'storage' and c.relname = 'objects')
  )
order by n.nspname, c.relname, p.policyname;

-- 2) SECURITY DEFINER functions, execution grants, search_path and AAL hints.
select
  p.oid::regprocedure as function_signature,
  coalesce(array_to_string(p.proconfig, ', '), '') as function_settings,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute,
  has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role_can_execute,
  (pg_get_functiondef(p.oid) ~* 'aal') as definition_mentions_aal,
  (pg_get_functiondef(p.oid) ~* 'auth\.uid\(\)|is_workspace_member|is_workspace_manager|can_write_workspace|workspace_role_of') as definition_mentions_identity_or_workspace_guard
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prosecdef
order by p.oid::regprocedure::text;

-- 3) Direct table grants for API roles; interpret together with RLS result set 1.
select
  table_name,
  grantee,
  privilege_type,
  is_grantable
from information_schema.table_privileges
where table_schema = 'public'
  and grantee in ('anon', 'authenticated', 'service_role')
order by table_name, grantee, privilege_type;

-- 4) Storage bucket configuration and Storage object policies.
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
order by id;

select policyname, cmd, roles::text as policy_roles,
       coalesce(qual, '') as using_expression,
       coalesce(with_check, '') as check_expression
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
order by policyname;
