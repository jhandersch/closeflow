import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const {
  CLOSEFLOW_LOCAL_DB,
  LOCAL_SUPABASE_URL,
  LOCAL_SUPABASE_PUBLIC_KEY,
  LOCAL_SUPABASE_SERVICE_KEY,
  LOCAL_PLATFORM_ADMIN_EMAIL,
  BASE_URL,
} = process.env;

if (CLOSEFLOW_LOCAL_DB !== "1") {
  throw new Error("Set CLOSEFLOW_LOCAL_DB=1; this test targets only local Supabase and loopback HTTP.");
}
if (!LOCAL_SUPABASE_URL || !LOCAL_SUPABASE_PUBLIC_KEY || !LOCAL_SUPABASE_SERVICE_KEY || !LOCAL_PLATFORM_ADMIN_EMAIL || !BASE_URL) {
  throw new Error("Missing local platform-admin MFA test configuration.");
}
for (const value of [LOCAL_SUPABASE_URL, BASE_URL]) {
  if (!["127.0.0.1", "localhost"].includes(new URL(value).hostname)) {
    throw new Error("Refusing to run against a non-loopback target.");
  }
}
if (!LOCAL_PLATFORM_ADMIN_EMAIL.startsWith("closeflow-local-platform-admin-") || !LOCAL_PLATFORM_ADMIN_EMAIL.endsWith("@example.invalid")) {
  throw new Error("Platform-admin test requires a synthetic example.invalid email.");
}

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(LOCAL_SUPABASE_URL, LOCAL_SUPABASE_SERVICE_KEY, options);
const userClient = createClient(LOCAL_SUPABASE_URL, LOCAL_SUPABASE_PUBLIC_KEY, options);
const password = `Cf_${randomUUID()}_R8!`;
let userId;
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

const request = (path, token) =>
  fetch(new URL(path, BASE_URL), { headers: { authorization: `Bearer ${token}` } });

try {
  const created = await admin.auth.admin.createUser({
    email: LOCAL_PLATFORM_ADMIN_EMAIL,
    password,
    email_confirm: true,
  });
  assert.ifError(created.error);
  userId = created.data.user.id;

  const signedIn = await userClient.auth.signInWithPassword({ email: LOCAL_PLATFORM_ADMIN_EMAIL, password });
  assert.ifError(signedIn.error);
  assert.ok(signedIn.data.user.email_confirmed_at, "synthetic platform-admin email must be confirmed");
  const aal1Token = signedIn.data.session.access_token;

  const securityResponse = await request("/api/me/security-status", aal1Token);
  assert.equal(securityResponse.status, 200, await securityResponse.clone().text());
  const security = await securityResponse.json();
  assert.equal(
    security.requiresMfa,
    true,
    `allowlisted confirmed platform admin must require MFA; status=${JSON.stringify(security)}`,
  );
  assert.equal(security.hasVerifiedTotp, false);
  assert.equal(security.aal, "aal1");
  console.log("PASS allowlisted platform admin is forced to enroll in MFA");

  const aal1AdminResponse = await request("/api/admin/overview", aal1Token);
  assert.equal(aal1AdminResponse.status, 403, await aal1AdminResponse.clone().text());
  console.log("PASS AAL1 platform admin is denied platform data access");

  const enrolled = await userClient.auth.mfa.enroll({ factorType: "totp", friendlyName: "Local platform-admin MFA test" });
  assert.ifError(enrolled.error);
  factorId = enrolled.data.id;
  const challenge = await userClient.auth.mfa.challenge({ factorId });
  assert.ifError(challenge.error);
  const verified = await userClient.auth.mfa.verify({
    factorId,
    challengeId: challenge.data.id,
    code: totp(enrolled.data.totp.secret),
  });
  assert.ifError(verified.error);

  const aal2AdminResponse = await request("/api/admin/overview", verified.data.access_token);
  assert.equal(aal2AdminResponse.status, 200, `expected active AAL2 allowlisted admin access; got ${aal2AdminResponse.status}`);
  console.log("PASS verified active AAL2 platform admin can use the protected admin route");
} finally {
  if (userId) {
    if (factorId) await admin.auth.admin.mfa.deleteFactor({ userId, id: factorId }).catch(() => undefined);
    await admin.auth.admin.deleteUser(userId).catch(() => undefined);
  }
}

console.log("ALL PASS");
