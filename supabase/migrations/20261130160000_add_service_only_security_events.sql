-- Security events may have no workspace context (for example platform admins).
-- Keep this append-only application trail inaccessible to browser/API roles.
create table if not exists public.security_events (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  event_type text not null check (
    event_type in (
      'mfa.recovery.started',
      'mfa.recovery.factor_reset_failed',
      'mfa.recovery.completed'
    )
  ),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists security_events_actor_created_idx
  on public.security_events (actor_user_id, created_at desc);

alter table public.security_events enable row level security;
revoke all on table public.security_events from public, anon, authenticated;
grant select, insert on table public.security_events to service_role;
