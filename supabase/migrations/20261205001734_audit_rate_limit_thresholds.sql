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
    'api.rate_limit.exceeded',
    'api.rate_limit.burst_detected'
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
  v_category text;
  v_recent_exceedances integer;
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
    v_category := pg_catalog.split_part(p_key, ':', 1) || ':' || pg_catalog.split_part(p_key, ':', 2);
    insert into public.security_events (actor_user_id, event_type, details)
    values (
      null,
      'api.rate_limit.exceeded',
      pg_catalog.jsonb_build_object(
        'category', v_category,
        'limit', p_limit,
        'window_seconds', p_window_seconds
      )
    );

    -- Correlate only aggregated endpoint categories. Serialize same-category
    -- checks to emit at most one burst event per 15-minute window.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_category, 0));
    select count(*)::integer
      into v_recent_exceedances
      from public.security_events
      where event_type = 'api.rate_limit.exceeded'
        and details->>'category' = v_category
        and created_at >= now() - interval '15 minutes';

    if v_recent_exceedances >= 10 and not exists (
      select 1
        from public.security_events
        where event_type = 'api.rate_limit.burst_detected'
          and details->>'category' = v_category
          and created_at >= now() - interval '15 minutes'
    ) then
      insert into public.security_events (actor_user_id, event_type, details)
      values (
        null,
        'api.rate_limit.burst_detected',
        pg_catalog.jsonb_build_object(
          'category', v_category,
          'threshold', 10,
          'window_seconds', 900,
          'observed_buckets', v_recent_exceedances
        )
      );
    end if;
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
