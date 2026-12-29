import type Stripe from "stripe";

// Verify the original request body before processing any webhook data.
export function verifyStripeWebhook(
  stripe: Stripe,
  body: string,
  signature: string,
  secret: string,
): Stripe.Event {
  return stripe.webhooks.constructEvent(body, signature, secret);
}
