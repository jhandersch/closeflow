-- Sales managers can invite and manage workspace members and access workspace
-- CRM data. Treat that role as privileged everywhere workspace RLS is enforced.
-- The matching application status gate is updated in the same release.
create or replace function public.is_workspace_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.workspace_members as wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = auth.uid()
      and (
        (
          lower(wm.role) not in ('owner', 'admin', 'sales_manager')
          and not public.is_platform_admin()
        )
        or public.has_active_aal2_session()
      )
  );
$$;

create or replace function public.is_workspace_manager(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.workspace_members as wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = auth.uid()
      and lower(wm.role) in ('owner', 'admin', 'sales_manager')
      and public.has_active_aal2_session()
  );
$$;

create or replace function public.can_write_workspace(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.workspace_members as wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = auth.uid()
      and lower(wm.role) <> 'viewer'
      and (
        (
          lower(wm.role) not in ('owner', 'admin', 'sales_manager')
          and not public.is_platform_admin()
        )
        or public.has_active_aal2_session()
      )
  );
$$;

revoke all on function public.is_workspace_member(uuid) from public, anon;
revoke all on function public.is_workspace_manager(uuid) from public, anon;
revoke all on function public.can_write_workspace(uuid) from public, anon;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.is_workspace_manager(uuid) to authenticated;
grant execute on function public.can_write_workspace(uuid) to authenticated;
