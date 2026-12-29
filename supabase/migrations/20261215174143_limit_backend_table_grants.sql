-- Restrict the backend's direct table access to the operations used by its jobs.
-- User-facing grants and RLS policies are unchanged.
revoke all on table
  public.account_access_suspensions, public.activities, public.ai_conversations,
  public.audit_logs, public.automation_runs, public.automations, public.calendar_events,
  public.customers, public.lead_automations, public.lead_memory, public.lead_scores,
  public.lead_tag_links, public.lead_tags, public.leads, public.meetings,
  public.mfa_recovery_codes, public.notifications, public.organization_audit_events,
  public.organization_invites, public.organization_members, public.organizations,
  public.platform_access_events, public.profiles,
  public.rate_limit_buckets, public.revenue_events,
  public.subscriptions, public.tasks, public.team_members, public.teams,
  public.usage, public.usage_events, public.user_integrations,
  public.workspace_import_locks, public.workspace_invites, public.workspace_members,
  public.workspaces
from service_role;

-- Some deployments predate these tables. Restrict them when present.
do $$
begin
  if to_regclass('public.platform_admins') is not null then
    execute 'revoke all on table public.platform_admins from service_role';
  end if;
  if to_regclass('public.security_events') is not null then
    execute 'revoke all on table public.security_events from service_role';
  end if;
end;
$$;

grant select on public.workspaces, public.profiles, public.usage,
  public.automations, public.workspace_members to service_role;
grant select, update on public.leads to service_role;
grant select, insert on public.tasks, public.activities, public.audit_logs to service_role;
grant insert, update on public.automation_runs to service_role;
grant select (automation_id, dedupe_key) on public.automation_runs to service_role;
grant select, insert, update on public.subscriptions to service_role;
notify pgrst, 'reload schema';
