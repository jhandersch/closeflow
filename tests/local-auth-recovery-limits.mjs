// HTTP checks for the disposable GoTrue instance started by the PowerShell harness.
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

const base = process.env.CLOSEFLOW_ISOLATED_AUTH_URL;
const secret = process.env.CLOSEFLOW_ISOLATED_AUTH_JWT_SECRET;
if (process.env.CLOSEFLOW_LOCAL_AUTH_ISOLATED !== "1" || !base || !secret ||
    new URL(base).hostname !== "127.0.0.1" || new URL(base).protocol !== "http:") {
  throw new Error("Refusing: start the loopback-only isolated Auth harness first.");
}
function jwt(role) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const body = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ role, aud: "authenticated", exp: Math.floor(Date.now()/1000)+3600 })}`;
  return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;
}
const post = (path, body, headers = {}) => fetch(`${base}${path}`, {
  method: "POST", headers: { "content-type": "application/json", ...headers },
  body: JSON.stringify(body), signal: AbortSignal.timeout(5000),
});
const suffix = randomBytes(8).toString("hex");
const email = `closeflow-expiry-${suffix}@example.invalid`;
const admin = { authorization: `Bearer ${jwt("service_role")}` };
const create = await post("/admin/users", { email, password: `Cf_${randomBytes(24).toString("hex")}!`, email_confirm: true }, admin);
assert.ok(create.ok, `local user creation failed (${create.status})`);
const linkResponse = await post("/admin/generate_link", { type: "recovery", email }, admin);
assert.ok(linkResponse.ok, `local recovery link failed (${linkResponse.status})`);
const link = await linkResponse.json();
const tokenHash = link.hashed_token || link.properties?.hashed_token;
assert.ok(tokenHash, "local recovery token missing");
await delay(4000);
const expired = await post("/verify", { type: "recovery", token_hash: tokenHash });
assert.ok(!expired.ok && expired.status >= 400 && expired.status < 500, "expired local token was accepted");
console.log("PASS recovery token expired under the isolated two-second OTP lifetime");

// The address does not exist, so the isolated service cannot send any email.
const statuses = [];
for (let i = 0; i < 40; i++) {
  const response = await post("/recover", { email: `absent-${suffix}@example.invalid` }, { "x-forwarded-for": "198.51.100.42" });
  statuses.push(response.status);
  await response.arrayBuffer();
  if (response.status === 429) break;
}
const limitedAt = statuses.indexOf(429);
assert.ok(limitedAt > 0 && statuses.slice(0, limitedAt).every((s) => s === 200), `unexpected recovery statuses: ${statuses.join(",")}`);
const separate = await post("/recover", { email: `absent-${suffix}@example.invalid` }, { "x-forwarded-for": "198.51.100.43" });
await separate.arrayBuffer();
assert.equal(separate.status, 200, "independent recovery client should retain its quota");
console.log(`PASS recovery requests received HTTP 429 after ${limitedAt} local requests; separate IP remained independent`);
