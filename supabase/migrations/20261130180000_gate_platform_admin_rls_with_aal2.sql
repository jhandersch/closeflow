-- Platform-admin identity must be provisioned from the operator allowlist by
-- a trusted service-role process. Never infer it from user-editable metadata.
create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.platform_admins enable row level security;
revoke all on table public.platform_admins from public, anon, authenticated;
grant select, insert, delete on table public.platform_admins to service_role;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.platform_admins as pa
    where pa.user_id = auth.uid()
  );
$$;

revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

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
          lower(wm.role) not in ('owner', 'admin')
          and not public.is_platform_admin()
        )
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
        (
          lower(wm.role) not in ('owner', 'admin')
          and not public.is_platform_admin()
        )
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
        (
          lower(wm.role) not in ('owner', 'admin')
          and not public.is_platform_admin()
        )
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
