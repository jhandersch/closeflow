import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const {
  LOCAL_SUPABASE_URL,
  LOCAL_SUPABASE_PUBLIC_KEY,
  LOCAL_SUPABASE_SERVICE_KEY,
  BASE_URL,
  CLOSEFLOW_LOCAL_DB,
} = process.env;

if (CLOSEFLOW_LOCAL_DB !== "1") {
  throw new Error("Set CLOSEFLOW_LOCAL_DB=1; this test targets only local Supabase and loopback HTTP.");
}
if (!LOCAL_SUPABASE_URL || !LOCAL_SUPABASE_PUBLIC_KEY || !LOCAL_SUPABASE_SERVICE_KEY || !BASE_URL) {
  throw new Error("Missing local Supabase or loopback app configuration.");
}
for (const value of [LOCAL_SUPABASE_URL, BASE_URL]) {
  if (!["127.0.0.1", "localhost"].includes(new URL(value).hostname)) {
    throw new Error("Refusing to run against a non-loopback target.");
  }
}

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(LOCAL_SUPABASE_URL, LOCAL_SUPABASE_SERVICE_KEY, options);
const userClient = createClient(LOCAL_SUPABASE_URL, LOCAL_SUPABASE_PUBLIC_KEY, options);
const email = `closeflow-local-mfa-${randomUUID()}@example.invalid`;
const password = `Cf_${randomUUID()}_R8!`;
let userId;
let workspaceId;
let recoveryCode;
let factorId;

const totp = (secretBase32) => {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of secretBase32.replace(/=+$/, "").toUpperCase()) {
    bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
  }
  const key = Buffer.from(bits.match(/.{8}/g).map((part) => parseInt(part, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", key).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    (digest[offset + 1] << 16) |
    (digest[offset + 2] << 8) |
    digest[offset + 3];
  return String(binary % 1_000_000).padStart(6, "0");
};

const post = (path, token, body) =>
  fetch(new URL(path, BASE_URL), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

try {
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert.ifError(created.error);
  userId = created.data.user.id;

  const signedIn = await userClient.auth.signInWithPassword({ email, password });
  assert.ifError(signedIn.error);
  const aal1Token = signedIn.data.session.access_token;

  const enrolled = await userClient.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "Local MFA route test",
  });
  assert.ifError(enrolled.error);
  factorId = enrolled.data.id;

  const challenge = await userClient.auth.mfa.challenge({ factorId });
  assert.ifError(challenge.error);
  const confirmed = await userClient.auth.mfa.verify({
    factorId,
    challengeId: challenge.data.id,
    code: totp(enrolled.data.totp.secret),
  });
  assert.ifError(confirmed.error);
  const aal2Token = confirmed.data.access_token;

  const workspace = await admin
    .from("workspaces")
    .insert({ name: "LOCAL-MFA-SALES-MANAGER", owner_id: userId, plan: "free" })
    .select("id")
    .single();
  assert.ifError(workspace.error);
  workspaceId = workspace.data.id;
  const membership = await admin
    .from("workspace_members")
    .insert({ workspace_id: workspaceId, user_id: userId, role: "sales_manager" });
  assert.ifError(membership.error);

  const statusResponse = await fetch(new URL("/api/me/security-status", BASE_URL), {
    headers: { authorization: `Bearer ${aal1Token}` },
  });
  assert.equal(statusResponse.status, 200, await statusResponse.clone().text());
  const status = await statusResponse.json();
  assert.equal(status.requiresMfa, true, "sales manager must be treated as privileged");
  assert.equal(status.hasVerifiedTotp, true);
  assert.equal(status.aal, "aal1", "an old AAL1 token must not be reported as AAL2");
  console.log("PASS sales-manager enrollment status requires MFA at AAL1");

  const generated = await post("/api/security/recovery-codes/regenerate", aal2Token, {});
  assert.equal(generated.status, 200, await generated.clone().text());
  const generatedBody = await generated.json();
  assert.ok(Array.isArray(generatedBody.codes) && generatedBody.codes.length > 0);
  recoveryCode = generatedBody.codes[0];
  console.log("PASS AAL2 TOTP session can generate recovery codes");

  const simultaneousRecoveries = await Promise.all([
    post("/api/security/mfa/recover", aal1Token, { code: recoveryCode }),
    post("/api/security/mfa/recover", aal1Token, { code: recoveryCode }),
  ]);
  assert.deepEqual(
    simultaneousRecoveries.map((response) => response.status).sort(),
    [200, 400],
    await Promise.all(simultaneousRecoveries.map((response) => response.clone().text())),
  );
  const recovered = simultaneousRecoveries.find((response) => response.status === 200);
  assert.ok(recovered);
  const recoveryBody = await recovered.json();
  assert.equal(recoveryBody.ok, true);
  assert.ok(recoveryBody.factorsReset >= 1);

  const factors = await admin.auth.admin.mfa.listFactors({ userId });
  assert.ifError(factors.error);
  assert.equal(factors.data.factors.length, 0);

  const staleAal2 = await post("/api/security/recovery-codes/regenerate", aal2Token, {});
  assert.ok(
    [401, 403].includes(staleAal2.status),
    `old AAL2 session remained usable after verified-factor reset: ${staleAal2.status} ${await staleAal2.text()}`,
  );
  console.log("PASS verified-factor reset invalidates the old privileged session");

  const events = await admin
    .from("security_events")
    .select("event_type, details")
    .eq("actor_user_id", userId)
    .order("created_at", { ascending: true });
  assert.ifError(events.error);
  assert.deepEqual(
    events.data.map((event) => event.event_type),
    ["mfa.recovery.started", "mfa.recovery.completed"],
  );
  assert.equal(JSON.stringify(events.data).includes(recoveryCode), false);
  console.log("PASS simultaneous recovery requests consume one code once, reset factors, and record no secret");

  await userClient.auth.signOut({ scope: "local" });
  const freshLogin = await userClient.auth.signInWithPassword({ email, password });
  assert.ifError(freshLogin.error);
  const replay = await post(
    "/api/security/mfa/recover",
    freshLogin.data.session.access_token,
    { code: recoveryCode },
  );
  assert.equal(replay.status, 400, await replay.clone().text());
  console.log("PASS consumed recovery code is rejected on replay");
} finally {
  if (userId) {
    if (workspaceId) {
      await admin.from("workspace_members").delete().eq("workspace_id", workspaceId);
      await admin.from("workspaces").delete().eq("id", workspaceId);
    }
    await admin.from("security_events").delete().eq("actor_user_id", userId);
    await admin.from("mfa_recovery_codes").delete().eq("user_id", userId);
    if (factorId) {
      await admin.auth.admin.mfa.deleteFactor({ userId, id: factorId }).catch(() => undefined);
    }
    await admin.auth.admin.deleteUser(userId).catch(() => undefined);
  }
}

console.log("ALL PASS");
