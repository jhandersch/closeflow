-- Enforce the workspace access rules at the Data API as well as in app routes.
-- Supabase access JWTs remain valid until expiry after sign-out. Checking the
-- session row closes that window for the policies and helpers below.
create or replace function public.has_active_auth_session()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from auth.sessions s
      where s.id = case
        when coalesce(auth.jwt() ->> 'session_id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          then (auth.jwt() ->> 'session_id')::uuid
        else null
      end
        and s.user_id = auth.uid()
        and (s.not_after is null or s.not_after > pg_catalog.now())
    );
$$;

create or replace function public.has_active_aal2_session()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    and public.has_active_auth_session();
$$;

-- Owner and admin privileges require a live MFA session. Other workspace
-- roles still require a live session. Reading the role is also used by the
-- membership and invitation policies, so it must enforce the same rule.
create or replace function public.workspace_role_of(p_workspace_id uuid)
returns text
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select lower(wm.role)
  from public.workspace_members wm
  where wm.workspace_id = p_workspace_id
    and wm.user_id = auth.uid()
    and public.has_active_auth_session()
    and (lower(wm.role) not in ('owner', 'admin') or public.has_active_aal2_session())
  limit 1;
$$;

create or replace function public.is_workspace_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select public.workspace_role_of(p_workspace_id) is not null;
$$;

create or replace function public.can_write_workspace(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select coalesce(public.workspace_role_of(p_workspace_id) in
    ('owner', 'admin', 'sales_manager', 'sales_rep', 'member'), false);
$$;

create or replace function public.is_workspace_manager(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select coalesce(public.workspace_role_of(p_workspace_id) in
    ('owner', 'admin', 'sales_manager'), false);
$$;

revoke all on function public.has_active_auth_session() from public, anon;
revoke all on function public.has_active_aal2_session() from public, anon;
revoke all on function public.workspace_role_of(uuid) from public, anon;
revoke all on function public.is_workspace_member(uuid) from public, anon;
revoke all on function public.can_write_workspace(uuid) from public, anon;
revoke all on function public.is_workspace_manager(uuid) from public, anon;
grant execute on function public.has_active_auth_session() to authenticated;
grant execute on function public.has_active_aal2_session() to authenticated;
grant execute on function public.workspace_role_of(uuid) to authenticated;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.can_write_workspace(uuid) to authenticated;
grant execute on function public.is_workspace_manager(uuid) to authenticated;

-- A user may read their own membership and workspace metadata to enroll MFA.
-- Workspace data and privileged actions still use the gated helpers above.
drop policy if exists workspace_members_self_select on public.workspace_members;
create policy workspace_members_self_select on public.workspace_members
  for select to authenticated
  using (user_id = auth.uid() and public.has_active_auth_session());

drop policy if exists workspaces_owner_mfa_setup_select on public.workspaces;
create policy workspaces_owner_mfa_setup_select on public.workspaces
  for select to authenticated
  using (owner_id = auth.uid() and public.has_active_auth_session());

drop policy if exists workspaces_owner_update on public.workspaces;
create policy workspaces_owner_update on public.workspaces
  for update to authenticated
  using (owner_id = auth.uid() and public.has_active_aal2_session())
  with check (owner_id = auth.uid() and public.has_active_aal2_session());

drop policy if exists workspaces_owner_delete on public.workspaces;
create policy workspaces_owner_delete on public.workspaces
  for delete to authenticated
  using (owner_id = auth.uid() and public.has_active_aal2_session());

-- Workspace creation goes through create_workspace_with_limit, which enforces
-- capacity and creates the owner membership atomically.
drop policy if exists workspaces_owner_insert on public.workspaces;
