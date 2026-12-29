revoke all privileges on table public.audit_logs from public, anon, authenticated, service_role;
grant select, insert on table public.audit_logs to authenticated, service_role;
