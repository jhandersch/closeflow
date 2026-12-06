alter table public.subscriptions
  add column if not exists last_stripe_event_id text;

drop function if exists public.apply_stripe_checkout_event(uuid, text, text, text, timestamptz);

create or replace function public.apply_stripe_checkout_event(
  p_workspace_id uuid,
  p_customer_id text,
  p_subscription_id text,
  p_plan text,
  p_event_at timestamptz,
  p_event_id text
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
    or p_event_id is null
    or length(p_event_id) not between 4 and 255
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
    last_stripe_event_id,
    updated_at
  ) values (
    p_workspace_id,
    p_customer_id,
    p_subscription_id,
    p_plan,
    'active',
    null,
    p_event_at,
    p_event_id,
    now()
  )
  on conflict (workspace_id) do update set
    stripe_customer_id = excluded.stripe_customer_id,
    stripe_subscription_id = excluded.stripe_subscription_id,
    plan = excluded.plan,
    status = excluded.status,
    current_period_end = excluded.current_period_end,
    last_stripe_event_at = excluded.last_stripe_event_at,
    last_stripe_event_id = excluded.last_stripe_event_id,
    updated_at = excluded.updated_at
  where public.subscriptions.last_stripe_event_at is null
    or public.subscriptions.last_stripe_event_at < excluded.last_stripe_event_at
    or (
      public.subscriptions.last_stripe_event_at = excluded.last_stripe_event_at
      and coalesce(public.subscriptions.last_stripe_event_id, '') < excluded.last_stripe_event_id
    )
  returning id into v_subscription_id;

  return v_subscription_id is not null;
end;
$$;

revoke all on function public.apply_stripe_checkout_event(uuid, text, text, text, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.apply_stripe_checkout_event(uuid, text, text, text, timestamptz, text)
  to service_role;
