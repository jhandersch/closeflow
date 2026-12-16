// Local-only HTTP checks for the scoped service client. No external providers are contacted.
import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import { localFixtures } from "./local-fixtures.mjs";

if (process.env.CLOSEFLOW_LOCAL_SERVICE_TEST !== "1") throw new Error("Local test opt-in required.");
process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key || !["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
  throw new Error("Local Supabase configuration required.");
}
const reservation = createServer();
await new Promise((resolve, reject) => reservation.once("error", reject).listen(0, "127.0.0.1", resolve));
const port = reservation.address().port;
await new Promise(resolve => reservation.close(resolve));
const base = `http://127.0.0.1:${port}`;
const signing = randomBytes(32).toString("base64url");
const cronSecret = randomBytes(32).toString("base64url");
const env = { ...process.env, MAINTENANCE_MODE: "false", NEXT_TELEMETRY_DISABLED: "1",
  FEEDBACK_SIGNING_SECRET: signing, STRIPE_SECRET_KEY: "sk_test_local_only",
  CRON_SECRET: cronSecret, CLOSEFLOW_ALERT_ERROR_THRESHOLD: "100000", CLOSEFLOW_ALERT_EMAIL: "",
  STRIPE_WEBHOOK_SECRET: "whsec_local_test", STRIPE_PRO_PRICE_ID: "price_local_pro",
  STRIPE_BUSINESS_PRICE_ID: "price_local_business", LOCAL_SUPABASE_URL: url,
  LOCAL_SUPABASE_SERVICE_KEY: key, BASE_URL: base };
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
  { env, windowsHide: true, stdio: "ignore" });
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
let userId, workspaceId;
try {
  let ready = false;
  for (let i = 0; i < 120; i++) {
    if (server.exitCode !== null) throw new Error("Local server exited.");
    try { await fetch(`${base}/login`); ready = true; break; } catch { await delay(500); }
  }
  assert.ok(ready, "Local server did not start.");
  const user = await admin.auth.admin.createUser({ email: `closeflow-service-${randomUUID()}@example.invalid`,
    password: `Cf_${randomUUID()}_R8!`, email_confirm: true });
  assert.ifError(user.error); userId = user.data.user.id;
  const workspace = await localFixtures.from("workspaces").insert({ name: "LOCAL service workflow", owner_id: userId, plan: "free" }).select("id").single();
  assert.ifError(workspace.error); workspaceId = workspace.data.id;
  const expires = Date.now() + 60_000;
  const signature = createHmac("sha256", signing).update(`closeflow-feedback:${workspaceId}:${expires}`).digest("base64url");
  const token = `${expires}.${signature}`;
  assert.equal((await fetch(`${base}/feedback/${workspaceId}?token=${token}`)).status, 200);
  const response = await fetch(`${base}/api/feedback`, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ workspace_id: workspaceId, feedback_token: token, rating: 8, comment: "Local fixture" }) });
  assert.equal(response.status, 200);
  const stored = await localFixtures.from("audit_logs").select("event_type").eq("workspace_id", workspaceId).eq("event_type", "feedback.submitted");
  assert.ifError(stored.error); assert.equal(stored.data.length, 1);
  for (const route of ["alerts", "automations", "notifications", "audit-log-retention"]) {
    assert.equal((await fetch(`${base}/api/cron/${route}`)).status, 401);
  }
  const alert = await fetch(`${base}/api/cron/alerts`, { headers: { authorization: `Bearer ${cronSecret}` } });
  assert.equal(alert.status, 200);
  assert.equal((await alert.json()).alert, false);
  const health = await fetch(`${base}/api/health`);
  assert.equal((await health.json()).checks.database, "ok");
  const stripe = spawn(process.execPath, ["tests/local-stripe-webhook-integration.mjs"], { env, windowsHide: true, stdio: "inherit" });
  const code = await new Promise((resolve, reject) => { stripe.once("error", reject); stripe.once("exit", resolve); });
  assert.equal(code, 0, "Local Stripe workflow failed.");
  console.log("PASS local feedback, cron authorization and billing workflows");
} finally {
  server.kill();
  if (workspaceId) assert.ifError((await localFixtures.from("workspaces").delete().eq("id", workspaceId)).error);
  if (userId) assert.ifError((await admin.auth.admin.deleteUser(userId)).error);
}
