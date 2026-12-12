alter table public.security_events
  drop constraint if exists security_events_event_type_check;

alter table public.security_events
  add constraint security_events_event_type_check
  check (event_type in (
    'mfa.recovery.started',
    'mfa.recovery.factor_reset_failed',
    'mfa.recovery.completed',
    'auth.login.succeeded',
    'auth.logout.requested',
    'admin.users.viewed',
    'admin.overview.viewed'
  ));
