-- Enforce AAL2 at the database boundary for privileged workspace-management
-- mutations as well as in the corresponding HTTP routes. This does not yet
-- enforce AAL2 for general workspace data reads/writes; see the remediation
-- design and negative-matrix requirements before extending the gate.

drop policy if exists workspace_members_manager_update on public.workspace_members;
create policy workspace_members_manager_update on public.workspace_members
  for update to authenticated
  using (
    lower(role) <> 'owner'
    and user_id <> auth.uid()
    and (
      public.workspace_role_of(workspace_id) = 'owner'
      or (public.workspace_role_of(workspace_id) = 'admin' and lower(role) <> 'admin')
    )
    and (
      public.workspace_role_of(workspace_id) not in ('owner', 'admin')
      or coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    )
  )
  with check (
    lower(role) in ('admin', 'sales_manager', 'sales_rep', 'member', 'viewer')
    and (
      public.workspace_role_of(workspace_id) = 'owner'
      or (public.workspace_role_of(workspace_id) = 'admin' and lower(role) <> 'admin')
    )
    and (
      public.workspace_role_of(workspace_id) not in ('owner', 'admin')
      or coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    )
  );

drop policy if exists workspace_members_manager_delete on public.workspace_members;
create policy workspace_members_manager_delete on public.workspace_members
  for delete to authenticated
  using (
    lower(role) <> 'owner'
    and (
      public.workspace_role_of(workspace_id) = 'owner'
      or (public.workspace_role_of(workspace_id) = 'admin' and lower(role) <> 'admin')
    )
    and (
      public.workspace_role_of(workspace_id) not in ('owner', 'admin')
      or coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    )
  );

drop policy if exists workspace_invites_manager_delete on public.workspace_invites;
create policy workspace_invites_manager_delete on public.workspace_invites
  for delete to authenticated
  using (
    (
      public.workspace_role_of(workspace_id) = 'owner'
      or (
        public.workspace_role_of(workspace_id) in ('admin', 'sales_manager')
        and lower(role) not in ('owner', 'admin')
      )
    )
    and coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
  );

drop policy if exists workspaces_owner_update on public.workspaces;
create policy workspaces_owner_update on public.workspaces
  for update to authenticated
  using (
    owner_id = auth.uid()
    and coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
  )
  with check (
    owner_id = auth.uid()
    and coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
  );

-- Invite creation is a SECURITY DEFINER RPC, so its function body must enforce
-- the same AAL2 requirement as the HTTP route; table RLS alone is bypassed.
create or replace function public.create_workspace_invite_with_limit(
  p_workspace_id uuid,
  p_email text,
  p_role text,
  p_token text,
  p_expires_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_actor_role text;
  v_role text;
  v_email text;
  v_plan text;
  v_limit integer;
  v_seats integer;
  v_invite_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then
    raise exception 'Two-factor authentication required' using errcode = '42501';
  end if;
  if p_workspace_id is null then
    raise exception 'Workspace is required' using errcode = '22023';
  end if;

  v_role := lower(trim(coalesce(p_role, '')));
  v_email := lower(trim(coalesce(p_email, '')));

  if v_email = '' or length(v_email) > 320 then
    raise exception 'Invalid email' using errcode = '22023';
  end if;
  if v_role not in ('owner', 'admin', 'sales_manager', 'sales_rep', 'member', 'viewer') then
    raise exception 'Invalid invite role' using errcode = '22023';
  end if;
  if p_token is null or length(trim(p_token)) = 0 or length(p_token) > 512 then
    raise exception 'Invalid invitation token' using errcode = '22023';
  end if;
  if p_expires_at is not null and p_expires_at <= pg_catalog.now() then
    raise exception 'Invitation expiry must be in the future' using errcode = '22023';
  end if;

  perform 1
  from public.workspaces as w
  where w.id = p_workspace_id
  for update;
  if not found then
    raise exception 'Workspace not found' using errcode = 'P0002';
  end if;

  select wm.role
  into v_actor_role
  from public.workspace_members as wm
  where wm.workspace_id = p_workspace_id
    and wm.user_id = auth.uid()
    and wm.role in ('owner', 'admin', 'sales_manager');
  if not found then
    raise exception 'Workspace manager access required' using errcode = '42501';
  end if;

  if v_role in ('owner', 'admin') and v_actor_role <> 'owner' then
    raise exception 'Insufficient permission to assign this role' using errcode = '42501';
  end if;
  if v_actor_role = 'sales_manager' and v_role not in ('sales_rep', 'member', 'viewer') then
    raise exception 'Insufficient permission to assign this role' using errcode = '42501';
  end if;

  v_plan := public.workspace_plan_tier(p_workspace_id);
  v_limit := case v_plan when 'pro' then 5 when 'business' then 20 else 1 end;

  select
    (select count(*) from public.workspace_members as wm where wm.workspace_id = p_workspace_id)
    +
    (select count(*) from public.workspace_invites as wi
     where wi.workspace_id = p_workspace_id
       and wi.accepted_at is null
       and (wi.expires_at is null or wi.expires_at > pg_catalog.now()))
  into v_seats;

  if v_seats >= v_limit then
    raise exception 'Team seat limit reached for % plan (%/%)',
      pg_catalog.upper(v_plan), v_seats, v_limit
      using errcode = '23514', constraint = 'workspace_team_seat_capacity';
  end if;

  insert into public.workspace_invites (workspace_id, email, role, token, expires_at)
  values (p_workspace_id, v_email, v_role, p_token, p_expires_at)
  returning id into v_invite_id;

  return v_invite_id;
end;
$$;

revoke all on function public.create_workspace_invite_with_limit(uuid, text, text, text, timestamptz)
from public, anon;
grant execute on function public.create_workspace_invite_with_limit(uuid, text, text, text, timestamptz)
to authenticated;
