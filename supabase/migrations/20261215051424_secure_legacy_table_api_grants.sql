-- Restrict legacy/public tables to the minimum Data API surface used by the app.
-- RLS is enabled already on these tables, but several had no policies while
-- remaining broadly granted to anon/authenticated. No-policy RLS denies rows;
-- this migration removes the unnecessary grants and adds narrowly scoped access
-- only for the two tables with active client-side use.

-- Keep local environments in sync with the meetings table used by the app.
create table if not exists public.meetings (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references public.leads(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  title text not null,
  description text,
  starts_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.meetings enable row level security;
alter table public.lead_scores enable row level security;

revoke all on table public.meetings from public, anon, authenticated;
grant select, insert, delete on table public.meetings to authenticated;

drop policy if exists meetings_member_select on public.meetings;
create policy meetings_member_select
  on public.meetings
  for select
  to authenticated
  using (
    (
      lead_id is not null
      and exists (
        select 1
        from public.leads l
        where l.id = public.meetings.lead_id
          and public.is_workspace_member(l.workspace_id)
      )
    )
    or (lead_id is null and user_id = auth.uid())
  );

drop policy if exists meetings_member_insert on public.meetings;
create policy meetings_member_insert
  on public.meetings
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and (
      lead_id is null
      or exists (
        select 1
        from public.leads l
        where l.id = public.meetings.lead_id
          and public.can_write_workspace(l.workspace_id)
      )
    )
  );

drop policy if exists meetings_member_delete on public.meetings;
create policy meetings_member_delete
  on public.meetings
  for delete
  to authenticated
  using (
    (
      lead_id is not null
      and exists (
        select 1
        from public.leads l
        where l.id = public.meetings.lead_id
          and public.can_write_workspace(l.workspace_id)
      )
    )
    or (lead_id is null and user_id = auth.uid())
  );

revoke all on table public.lead_scores from public, anon, authenticated;
grant insert on table public.lead_scores to authenticated;

drop policy if exists lead_scores_member_insert on public.lead_scores;
create policy lead_scores_member_insert
  on public.lead_scores
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.leads l
      where l.id = public.lead_scores.lead_id
        and public.can_write_workspace(l.workspace_id)
    )
  );

-- These tables have no direct anon/authenticated application use. Their RLS
-- remains enabled and service-role/server-side access is unaffected.
do $migration$
declare
  table_name text;
begin
  foreach table_name in array array[
    'ai_generations',
    'lead_memory',
    'notes',
    'rate_limit_buckets',
    'team_members',
    'user_integrations',
    'workspace_import_locks'
  ] loop
    if to_regclass(format('public.%I', table_name)) is not null then
      execute format(
        'revoke all on table public.%I from public, anon, authenticated',
        table_name
      );
    end if;
  end loop;
end
$migration$;
