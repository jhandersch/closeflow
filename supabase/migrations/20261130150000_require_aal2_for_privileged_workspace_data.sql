-- Enforce AAL2 for privileged workspace data at the RLS/RPC helper boundary.
-- Owners/admins may read only their own membership row at AAL1 so the separate
-- MFA status and enrollment flow can identify the requirement without opening
-- workspace data. Other roles retain their existing membership permissions.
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
        lower(wm.role) not in ('owner', 'admin')
        or coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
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
      and (
        lower(wm.role) not in ('owner', 'admin')
        or coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      )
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
        lower(wm.role) not in ('owner', 'admin')
        or coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      )
  );
$$;

revoke all on function public.is_workspace_member(uuid) from public, anon;
revoke all on function public.is_workspace_manager(uuid) from public, anon;
revoke all on function public.can_write_workspace(uuid) from public, anon;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.is_workspace_manager(uuid) to authenticated;
grant execute on function public.can_write_workspace(uuid) to authenticated;

drop policy if exists workspace_members_self_select on public.workspace_members;
create policy workspace_members_self_select on public.workspace_members
  for select to authenticated
  using (user_id = auth.uid());
