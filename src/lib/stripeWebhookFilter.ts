const STRIPE_EVENT_ID_PATTERN = /^evt_[A-Za-z0-9_-]{1,251}$/;

/**
 * Build the PostgREST expression used to keep subscription updates ordered by
 * Stripe event creation time and ID. Supabase passes `.or()` expressions
 * through as PostgREST grammar, so the interpolated provider values must be
 * constrained before they reach the query builder.
 */
export function buildStripeEventFreshnessFilter(
  createdSeconds: unknown,
  eventId: unknown,
): { eventAt: string; filter: string } {
  if (
    typeof createdSeconds !== "number" ||
    !Number.isSafeInteger(createdSeconds) ||
    createdSeconds < 0
  ) {
    throw new TypeError("Stripe event creation time must be a non-negative integer.");
  }

  const createdAt = new Date(createdSeconds * 1000);
  if (!Number.isFinite(createdAt.getTime())) {
    throw new TypeError("Stripe event creation time is outside the supported date range.");
  }

  if (
    typeof eventId !== "string" ||
    eventId.length > 255 ||
    !STRIPE_EVENT_ID_PATTERN.test(eventId)
  ) {
    throw new TypeError("Stripe event ID has an invalid format.");
  }

  // Stripe `created` is Unix seconds; omit milliseconds to keep the value
  // grammar limited to characters that cannot introduce PostgREST syntax.
  const eventAt = createdAt.toISOString().replace(/\.000Z$/, "Z");
  const filter = [
    "last_stripe_event_at.is.null",
    `last_stripe_event_at.lt.${eventAt}`,
    `and(last_stripe_event_at.eq.${eventAt},last_stripe_event_id.is.null)`,
    `and(last_stripe_event_at.eq.${eventAt},last_stripe_event_id.lt.${eventId})`,
  ].join(",");

  return { eventAt, filter };
}
