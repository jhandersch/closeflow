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
    'admin.overview.viewed',
    'api.rate_limit.exceeded'
  ));

create or replace function public.check_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns table(is_allowed boolean, remaining_count integer, reset_at timestamptz)
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_hits integer;
  v_reset timestamptz;
begin
  if p_key is null or length(p_key) > 256
    or p_limit is null or p_limit < 1 or p_limit > 1000000
    or p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 604800 then
    raise exception 'Invalid rate limit parameters' using errcode = '22023';
  end if;

  insert into public.rate_limit_buckets as b (key, hits, window_reset_at)
  values (p_key, 1, now() + make_interval(secs => p_window_seconds))
  on conflict (key) do update set
    hits = case when b.window_reset_at <= now() then 1 else b.hits + 1 end,
    window_reset_at = case
      when b.window_reset_at <= now() then now() + make_interval(secs => p_window_seconds)
      else b.window_reset_at
    end
  returning b.hits, b.window_reset_at into v_hits, v_reset;

  -- Emit one safe detection event when a bucket first crosses its configured limit.
  -- The category contains only the stable endpoint prefix, never its user/IP key suffix.
  if v_hits = p_limit + 1 then
    insert into public.security_events (actor_user_id, event_type, details)
    values (
      null,
      'api.rate_limit.exceeded',
      pg_catalog.jsonb_build_object(
        'category', pg_catalog.split_part(p_key, ':', 1) || ':' || pg_catalog.split_part(p_key, ':', 2),
        'limit', p_limit,
        'window_seconds', p_window_seconds
      )
    );
  end if;

  if random() < 0.01 then
    delete from public.rate_limit_buckets where window_reset_at < now() - interval '1 hour';
  end if;

  return query select v_hits <= p_limit, greatest(p_limit - v_hits, 0), v_reset;
end;
$$;

revoke all on function public.check_rate_limit(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer)
  to service_role;
