create or replace function public.apply_stripe_checkout_event(
  p_workspace_id uuid,
  p_customer_id text,
  p_subscription_id text,
  p_plan text,
  p_event_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_subscription_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'service role required';
  end if;

  if p_workspace_id is null
    or p_event_at is null
    or p_plan not in ('pro', 'business') then
    raise exception 'invalid Stripe checkout event';
  end if;

  insert into public.subscriptions (
    workspace_id,
    stripe_customer_id,
    stripe_subscription_id,
    plan,
    status,
    current_period_end,
    last_stripe_event_at,
    updated_at
  ) values (
    p_workspace_id,
    p_customer_id,
    p_subscription_id,
    p_plan,
    'active',
    null,
    p_event_at,
    now()
  )
  on conflict (workspace_id) do update set
    stripe_customer_id = excluded.stripe_customer_id,
    stripe_subscription_id = excluded.stripe_subscription_id,
    plan = excluded.plan,
    status = excluded.status,
    current_period_end = excluded.current_period_end,
    last_stripe_event_at = excluded.last_stripe_event_at,
    updated_at = excluded.updated_at
  where public.subscriptions.last_stripe_event_at is null
    or public.subscriptions.last_stripe_event_at <= excluded.last_stripe_event_at
  returning id into v_subscription_id;

  return v_subscription_id is not null;
end;
$$;

revoke all on function public.apply_stripe_checkout_event(uuid, text, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.apply_stripe_checkout_event(uuid, text, text, text, timestamptz)
  to service_role;
