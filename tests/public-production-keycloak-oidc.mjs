// Explicit opt-in live test for the temporary Production Keycloak provider.
// It signs in only with a caller-provided synthetic IdP account and does not
// log passwords, OAuth codes, access tokens, or refresh tokens.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";

const EXPECTED_PROJECT_REF = "itqzelpofshmzeajvmma";
const APP_CALLBACK = "https://www.closeflowapp.de/auth/callback";
const SUPABASE_URL = process.env.CLOSEFLOW_PROD_SUPABASE_URL;
const API_KEY = process.env.CLOSEFLOW_PROD_SUPABASE_PUBLISHABLE_KEY;
const TEST_EMAIL = process.env.CLOSEFLOW_PROD_KEYCLOAK_TEST_EMAIL;
const TEST_PASSWORD = process.env.CLOSEFLOW_PROD_KEYCLOAK_TEST_PASSWORD;

assert.equal(
  process.env.CLOSEFLOW_PRODUCTION_OIDC_LIVE_TEST,
  "1",
  "set CLOSEFLOW_PRODUCTION_OIDC_LIVE_TEST=1 to opt into the live Production test",
);
assert.ok(SUPABASE_URL && API_KEY && TEST_EMAIL && TEST_PASSWORD, "live test environment is incomplete");
const projectUrl = new URL(SUPABASE_URL);
assert.equal(projectUrl.protocol, "https:");
assert.equal(projectUrl.hostname, `${EXPECTED_PROJECT_REF}.supabase.co`);

const cookies = new Map();

function saveCookies(response, url) {
  const host = new URL(url).host;
  const jar = cookies.get(host) ?? new Map();
  for (const cookie of response.headers.getSetCookie?.() ?? []) {
    const first = cookie.split(";", 1)[0];
    const divider = first.indexOf("=");
    if (divider > 0) jar.set(first.slice(0, divider), first.slice(divider + 1));
  }
  cookies.set(host, jar);
}

async function request(url, init = {}) {
  const headers = new Headers(init.headers ?? {});
  const jar = cookies.get(new URL(url).host);
  if (jar?.size) {
    headers.set("cookie", [...jar].map(([name, value]) => `${name}=${value}`).join("; "));
  }
  const response = await fetch(url, {
    ...init,
    headers,
    redirect: "manual",
    signal: AbortSignal.timeout(25_000),
  });
  saveCookies(response, url);
  return response;
}

async function followRedirects(url, init = {}, limit = 12) {
  let current = url;
  let requestInit = init;
  for (let hop = 0; hop < limit; hop += 1) {
    const response = await request(current, requestInit);
    if (response.status < 300 || response.status > 399) return { response, finalUrl: current };
    const location = response.headers.get("location");
    assert.ok(location, "OIDC redirect must include a Location header");
    const nextUrl = new URL(location, current);
    if (nextUrl.origin === new URL(APP_CALLBACK).origin && nextUrl.pathname === new URL(APP_CALLBACK).pathname) {
      return { response, finalUrl: nextUrl.toString() };
    }
    if ([301, 302, 303].includes(response.status) && requestInit.method && requestInit.method !== "GET") {
      requestInit = {};
    }
    current = nextUrl.toString();
  }
  throw new Error("OIDC redirect exceeded the allowed hop count");
}

const verifier = randomBytes(32).toString("base64url");
const challenge = createHash("sha256").update(verifier).digest("base64url");
const authorizeUrl = new URL("/auth/v1/authorize", projectUrl);
authorizeUrl.searchParams.set("provider", "keycloak");
authorizeUrl.searchParams.set("scopes", "openid email profile");
authorizeUrl.searchParams.set("redirect_to", APP_CALLBACK);
authorizeUrl.searchParams.set("code_challenge", challenge);
authorizeUrl.searchParams.set("code_challenge_method", "S256");

const startResponse = await request(authorizeUrl, { headers: { apikey: API_KEY } });
assert.equal(startResponse.status, 302, "Supabase Production must initiate the Keycloak redirect");
const authorizationUrl = startResponse.headers.get("location");
assert.ok(authorizationUrl?.startsWith("https://idp-test.closeflowapp.de/realms/closeflow-argon2id-live-test/"));

const loginPage = await followRedirects(authorizationUrl);
let callbackUrl;
if (new URL(loginPage.finalUrl).origin === new URL(APP_CALLBACK).origin && new URL(loginPage.finalUrl).searchParams.has("code")) {
  callbackUrl = new URL(loginPage.finalUrl);
} else {
  assert.equal(loginPage.response.status, 200, "Keycloak must render the synthetic login form");
  const loginHtml = await loginPage.response.text();
  const action = loginHtml.match(/<form[^>]*id="kc-form-login"[^>]*action="([^"]+)"/i)?.[1];
  assert.ok(action, "Keycloak login form must be present");
  const loginAction = new URL(action.replaceAll("&amp;", "&"), loginPage.finalUrl);
  const form = new URLSearchParams({ username: TEST_EMAIL, password: TEST_PASSWORD, credentialId: "", login: "Sign In" });
  const loginResponse = await followRedirects(loginAction, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: form,
  });
  callbackUrl = new URL(loginResponse.finalUrl);
  if (!callbackUrl.searchParams.has("code")) {
    const error = callbackUrl.searchParams.get("error") || "login_failed";
    throw new Error(`synthetic Keycloak login did not complete (${error})`);
  }
}

const authCode = callbackUrl.searchParams.get("code");
assert.ok(authCode, "Supabase callback must return an authorization code");
const tokenResponse = await request(new URL("/auth/v1/token?grant_type=pkce", projectUrl), {
  method: "POST",
  headers: { apikey: API_KEY, "content-type": "application/json" },
  body: JSON.stringify({ auth_code: authCode, code_verifier: verifier }),
});
assert.equal(tokenResponse.status, 200, "Supabase Production must exchange the PKCE authorization code");
const session = await tokenResponse.json();
assert.ok(session.access_token && session.refresh_token, "Production must issue a valid Supabase session");
assert.equal(session.user?.email?.toLowerCase(), TEST_EMAIL.toLowerCase(), "session must belong to the synthetic IdP account");
assert.equal(session.user?.app_metadata?.provider, "keycloak", "session provider must be Keycloak");

const userResponse = await request(new URL("/auth/v1/user", projectUrl), {
  headers: { apikey: API_KEY, authorization: `Bearer ${session.access_token}` },
});
assert.equal(userResponse.status, 200, "issued access token must authenticate against Supabase Production");
const authenticatedUser = await userResponse.json();
assert.equal(authenticatedUser.id, session.user.id);
assert.equal(authenticatedUser.email?.toLowerCase(), TEST_EMAIL.toLowerCase());

await request(new URL("/auth/v1/logout?scope=local", projectUrl), {
  method: "POST",
  headers: { apikey: API_KEY, authorization: `Bearer ${session.access_token}` },
});

console.log(`PASS: Supabase Production Keycloak/OIDC + PKCE login, token exchange, and /user verification for synthetic account ${TEST_EMAIL}; user_id=${session.user.id}; credentials and tokens were not logged.`);
