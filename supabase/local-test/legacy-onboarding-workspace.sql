-- LOCAL TEST ONLY. This legacy function exists in Production but predates the
-- repository migration history. Seed it at its historical point so
-- 20261112100000 can reproduce the live grant change; 20261203130000 revokes
-- authenticated access later in the sequence. Never apply this to Production.
-- The timestamp trigger function was also created before the tracked migration
-- history. Its live body is the production definition read on 2026-12-03.
create or replace function public.update_updated_at_column()
returns trigger
language plpgsql
as $function$
begin
  new.updated_at = now();
  return new;
end;
$function$;

create or replace function public.create_onboarding_workspace(
  p_name text,
  p_slug text,
  p_industry text default ''::text,
  p_size text default ''::text
)
returns public.workspaces
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_user_id uuid;
  v_workspace public.workspaces;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if exists (
    select 1
    from public.workspace_members as wm
    where wm.user_id = v_user_id
  ) then
    select w.*
      into v_workspace
    from public.workspace_members as wm
    join public.workspaces as w on w.id = wm.workspace_id
    where wm.user_id = v_user_id
    order by wm.created_at asc
    limit 1;

    return v_workspace;
  end if;

  insert into public.workspaces (name, slug, industry, size, owner_id, plan)
  values (p_name, p_slug, p_industry, p_size, v_user_id, 'free')
  returning * into v_workspace;

  insert into public.workspace_members (workspace_id, user_id, role, permissions)
  values (v_workspace.id, v_user_id, 'owner', '{}'::jsonb);

  return v_workspace;
end;
$function$;
