// Real Supabase Auth lifecycle checks with disposable local identities only.
// Links are generated through the local admin API; no email is sent.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { changePasswordAndRevokeSessions } from "../src/lib/passwordChange.ts";

if (process.env.CLOSEFLOW_LOCAL_AUTH_LIFECYCLE !== "1") {
  throw new Error("Set CLOSEFLOW_LOCAL_AUTH_LIFECYCLE=1 to run local synthetic Auth checks.");
}
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8")
  .split(/\r?\n/).flatMap((line) => {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    return match ? [[match[1], match[2].replace(/^["']|["']$/g, "")]] : [];
  }));
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const publicKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY;
if (!url || !publicKey || !serviceKey || !["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
  throw new Error("Refusing: .env.local must contain loopback Supabase and local API keys.");
}
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(url, serviceKey, options);
const client = () => createClient(url, publicKey, options);
const fixtures = [];
const marker = `closeflow-local-lifecycle-${randomUUID()}`;
const password = () => `Cf_${randomUUID()}_R8!`;

function requireOk(result, step) {
  if (result.error) throw new Error(`${step} failed (${result.error.code || result.error.status || "unknown"}).`);
  return result.data;
}
async function createFixture(confirmed) {
  const email = `closeflow-lifecycle-${randomUUID()}@example.invalid`;
  const secret = password();
  const data = requireOk(await admin.auth.admin.createUser({
    email, password: secret, email_confirm: confirmed,
    user_metadata: { closeflow_test_marker: marker },
  }), "create local fixture");
  assert.ok(data.user?.id, "local fixture id missing");
  fixtures.push(data.user.id);
  return { id: data.user.id, email, password: secret, user: data.user };
}
async function signIn(instance, fixture, secret = fixture.password) {
  const data = requireOk(await instance.auth.signInWithPassword({ email: fixture.email, password: secret }), "local sign-in");
  assert.ok(data.session?.refresh_token, "local session missing");
  return data.session;
}

let failure;
try {
  const fixture = await createFixture(true);
  const first = client(), second = client();
  const session1 = await signIn(first, fixture);
  const session2 = await signIn(second, fixture);
  const rotated = requireOk(await first.auth.refreshSession({ refresh_token: session1.refresh_token }), "refresh rotation").session;
  assert.ok(rotated?.refresh_token && rotated.refresh_token !== session1.refresh_token, "refresh token did not rotate");
  requireOk(await first.auth.signOut({ scope: "global" }), "global sign-out");
  const revoked = await second.auth.refreshSession({ refresh_token: session2.refresh_token });
  assert.ok(revoked.error && !revoked.data.session, "other session refreshed after global sign-out");
  console.log("PASS refresh token rotated; global sign-out revoked the second session");

  const otherDevice = client();
  const otherSession = await signIn(otherDevice, fixture);
  const link = requireOk(await admin.auth.admin.generateLink({ type: "recovery", email: fixture.email }), "generate local recovery link");
  assert.ok(link.properties?.hashed_token, "recovery token missing");
  const recovery = client();
  const recovered = requireOk(await recovery.auth.verifyOtp({ type: "recovery", token_hash: link.properties.hashed_token }), "verify local recovery token");
  assert.ok(recovered.session?.access_token, "recovery session missing");
  const replay = await client().auth.verifyOtp({ type: "recovery", token_hash: link.properties.hashed_token });
  assert.ok(replay.error && !replay.data.session, "consumed recovery token was accepted again");
  const replacement = password();
  const passwordChange = await changePasswordAndRevokeSessions(recovery.auth, replacement);
  assert.equal(passwordChange.status, "complete", "local password change or global sign-out failed");
  const otherRevoked = await otherDevice.auth.refreshSession({ refresh_token: otherSession.refresh_token });
  assert.ok(otherRevoked.error && !otherRevoked.data.session, "other session survived password change and global sign-out");
  await signIn(client(), fixture, replacement);
  const oldPassword = await client().auth.signInWithPassword({ email: fixture.email, password: fixture.password });
  assert.ok(oldPassword.error && !oldPassword.data.session, "old password remained valid");
  console.log("PASS recovery token used once; new password works; old password and other session rejected");

  const unconfirmed = await createFixture(false);
  assert.ok(!unconfirmed.user.email_confirmed_at, "local fixture unexpectedly confirmed at creation");
  const before = await client().auth.signInWithPassword({ email: unconfirmed.email, password: unconfirmed.password });
  assert.ok(before.error && !before.data.session, "unconfirmed email signed in");
  const signupLink = requireOk(await admin.auth.admin.generateLink({
    type: "signup", email: unconfirmed.email, password: unconfirmed.password,
  }), "generate local confirmation link");
  assert.ok(signupLink.properties?.hashed_token, "confirmation token missing");
  const confirmation = await client().auth.verifyOtp({ type: "signup", token_hash: signupLink.properties.hashed_token });
  assert.ok(!confirmation.error && confirmation.data.session?.access_token, "confirmation did not create a session");
  await signIn(client(), unconfirmed);
  console.log("PASS unconfirmed email denied; confirmation token enabled password sign-in");
} catch (error) {
  failure = error;
} finally {
  for (const id of fixtures) {
    try {
      const current = requireOk(await admin.auth.admin.getUserById(id), "verify local fixture").user;
      if (!current || current.user_metadata?.closeflow_test_marker !== marker) {
        throw new Error("Local fixture marker mismatch; cleanup refused.");
      }
      requireOk(await admin.auth.admin.deleteUser(id), "delete local fixture");
      const remaining = await admin.auth.admin.getUserById(id);
      assert.ok(!remaining.data.user && (!remaining.error || remaining.error.status === 404), "local fixture cleanup not verified");
    } catch (error) {
      failure ||= error;
    }
  }
}
if (failure) {
  console.error(failure instanceof Error ? failure.message : "Local Auth lifecycle failed.");
  process.exitCode = 1;
} else {
  console.log(`PASS ${fixtures.length} marked local Auth fixtures deleted and verified`);
}
