// Read-only live smoke test for the temporary, synthetic Argon2id IdP route.
// Run with: node --use-system-ca tests/public-argon2id-idp-smoke.mjs

import assert from "node:assert/strict";

const origin = "https://idp-test.closeflowapp.de";
const realm = "closeflow-argon2id-live-test";
const issuer = `${origin}/realms/${realm}`;
const timeoutMs = 12_000;

async function request(path) {
  return fetch(`${origin}${path}`, {
    redirect: "manual",
    signal: AbortSignal.timeout(timeoutMs),
  });
}

const discoveryPath = `/realms/${realm}/.well-known/openid-configuration`;
const discoveryResponse = await request(discoveryPath);
assert.equal(discoveryResponse.status, 200, "public OIDC discovery must be reachable over HTTPS");
assert.match(discoveryResponse.headers.get("content-type") ?? "", /application\/json/i);

const discovery = await discoveryResponse.json();
assert.equal(discovery.issuer, issuer, "discovery issuer must match the public HTTPS realm URL");
for (const field of ["authorization_endpoint", "token_endpoint", "jwks_uri"]) {
  const endpoint = new URL(discovery[field]);
  assert.equal(endpoint.origin, origin, `${field} must stay on the test IdP host`);
  assert.ok(endpoint.pathname.startsWith(`/realms/${realm}/`), `${field} must stay in the test realm`);
}

const forbiddenPaths = [
  "/realms/master/.well-known/openid-configuration",
  "/admin/",
  `/realms/${realm}/account/`,
  `/realms/${realm}/clients-registrations/openid-connect`,
];
for (const path of forbiddenPaths) {
  const response = await request(path);
  assert.equal(response.status, 404, `${path} must remain blocked`);
  await response.body?.cancel();
}

const authorization = new URL(`${issuer}/protocol/openid-connect/auth`);
authorization.search = new URLSearchParams({
  client_id: "closeflow-probe-invalid",
  redirect_uri: "https://example.invalid/callback",
  response_type: "code",
  scope: "openid",
  state: "synthetic-probe",
  code_challenge_method: "S256",
  code_challenge: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
}).toString();
const authorizationResponse = await fetch(authorization, {
  redirect: "manual",
  signal: AbortSignal.timeout(timeoutMs),
});
assert.equal(
  authorizationResponse.status,
  400,
  "OIDC authorization must reach Keycloak and reject the intentionally unknown client",
);
await authorizationResponse.body?.cancel();

console.log("PASS: public HTTPS discovery and OIDC authorization route work; admin, master, account, and client-registration paths return 404.");
