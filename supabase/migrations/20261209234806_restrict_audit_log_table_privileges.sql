-- RLS controls rows; table grants independently control which operations each
-- API role can attempt. Keep the audit trail append/read-only for application
-- callers, and deny anonymous access entirely.
revoke all privileges on table public.audit_logs
  from public, anon, authenticated, service_role;

grant select, insert on table public.audit_logs
  to authenticated, service_role;
