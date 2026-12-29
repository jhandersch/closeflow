import assert from "node:assert/strict";
import test from "node:test";
import Stripe from "stripe";
import { verifyStripeWebhook } from "../src/lib/stripeWebhookSignature.ts";

test("Stripe webhook verification uses the original body and rejects invalid signatures", () => {
  const stripe = new Stripe("sk_test_local_fixture");
  const secret = "whsec_local_fixture";
  const body = JSON.stringify({ id: "evt_local", object: "event", type: "test.fixture" });
  const sign = (payload, timestamp) => stripe.webhooks.generateTestHeaderString({
    payload, secret, ...(timestamp ? { timestamp } : {}),
  });
  const signature = sign(body);
  assert.equal(verifyStripeWebhook(stripe, body, signature, secret).id, "evt_local");
  assert.throws(() => verifyStripeWebhook(stripe, body + " ", signature, secret));
  assert.throws(() => verifyStripeWebhook(stripe, body, signature, "whsec_other_fixture"));
  assert.throws(() => verifyStripeWebhook(stripe, body, sign(body, Math.floor(Date.now() / 1000) - 600), secret));
});
