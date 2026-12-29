// End-to-end local-only proof: Keycloak hashes with Argon2id and Supabase Auth
// brokers the OIDC login without creating a second password hash.
// Requires the local Supabase stack and the temporary Keycloak container.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { Client } from "pg";
import { createClient } from "@supabase/supabase-js";

const KEYCLOAK_CONTAINER = "closeflow-point3-keycloak";
const AUTH_CONTAINER = "supabase_auth_closeflow";
const AUTH_BACKUP_CONTAINER = "supabase_auth_closeflow-point3-backup";
const PUBLIC_TEST_IDP = process.env.CLOSEFLOW_PUBLIC_TEST_IDP === "1";
const PUBLIC_TEST_ISSUER = "https://idp-test.closeflowapp.de";
const PUBLIC_TEST_REALM = "closeflow-argon2id-live-test";
const KEYCLOAK_ISSUER = PUBLIC_TEST_IDP ? PUBLIC_TEST_ISSUER : "http://keycloak.localtest.me:8081";
const KEYCLOAK_REALM = PUBLIC_TEST_IDP
  ? PUBLIC_TEST_REALM
  : `cfp3-${randomUUID().replaceAll("-", "").slice(0, 20)}`;
const KEYCLOAK_CLIENT_ID = PUBLIC_TEST_IDP
  ? `closeflow-supabase-local-${randomUUID().replaceAll("-", "").slice(0, 12)}`
  : "closeflow-supabase-local";
const CALLBACK_URL = "http://127.0.0.1:54321/auth/v1/callback";
const APP_ORIGIN = "http://127.0.0.1:3000";
const APP_CALLBACK_URL = `${APP_ORIGIN}/auth/callback`;
const KCADM = "/opt/keycloak/bin/kcadm.sh";

function docker(args) {
  try {
    return execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  } catch (error) {
    const safeDetails = String(error.stderr ?? "")
      .replace(/\b[A-Za-z0-9_-]{12,}\b/g, "[redacted]")
      .trim()
      .slice(0, 400);
    throw new Error(`Local container command failed (${args[0]}): ${safeDetails || "no safe diagnostic available"}`);
  }
}

function parseLocalEnv() {
  const parsed = {};
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const match = line.match(/^(LOCAL_SUPABASE_URL|LOCAL_SUPABASE_PUBLIC_KEY|LOCAL_SUPABASE_SERVICE_KEY)=(.*)$/);
    if (match) parsed[match[1]] = match[2].trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  return parsed;
}

function keycloakCli(args) {
  return docker(["exec", KEYCLOAK_CONTAINER, KCADM, ...args]);
}

const localEnv = parseLocalEnv();
assert.match(localEnv.LOCAL_SUPABASE_URL ?? "", /^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
assert.ok(localEnv.LOCAL_SUPABASE_PUBLIC_KEY);
assert.ok(localEnv.LOCAL_SUPABASE_SERVICE_KEY);

const keycloakState = JSON.parse(docker(["inspect", "--format", "{{json .State}}", KEYCLOAK_CONTAINER]));
assert.equal(keycloakState.Running, true, "temporary local Keycloak must be running");
// Keep the bootstrap credential inside the container; only return a non-secret presence marker.
const bootstrapPasswordPresent = docker([
  "exec", KEYCLOAK_CONTAINER, "sh", "-lc", "test -n \"$KC_BOOTSTRAP_ADMIN_PASSWORD\" && printf present",
]);
assert.equal(bootstrapPasswordPresent, "present", "temporary local Keycloak bootstrap credential must exist");
docker([
  "exec", KEYCLOAK_CONTAINER, "sh", "-lc",
  `${KCADM} config credentials --server http://127.0.0.1:8081 --realm master --user cfadmin --password "$KC_BOOTSTRAP_ADMIN_PASSWORD"`,
]);
// Request only the Docker inspect fields the test needs. Full inspect output is unnecessarily broad and
// includes every container environment variable, including local Supabase credentials.
const authState = JSON.parse(docker(["inspect", "--format", "{{json .State}}", AUTH_CONTAINER]));
assert.equal(authState.Running, true, "local Supabase Auth must be running");
const authNetworkMode = docker(["inspect", "--format", "{{.HostConfig.NetworkMode}}", AUTH_CONTAINER]);
assert.equal(authNetworkMode, "supabase_network_closeflow");
const authUser = docker(["inspect", "--format", "{{.Config.User}}", AUTH_CONTAINER]);
assert.equal(authUser, "supabase");
const authNetworkSettings = JSON.parse(docker(["inspect", "--format", "{{json .NetworkSettings.Networks}}", AUTH_CONTAINER]));
const [authNetworkName, authNetworkConfig] = Object.entries(authNetworkSettings)[0];
const originalEnv = JSON.parse(docker(["inspect", "--format", "{{json .Config.Env}}", AUTH_CONTAINER]));
const restartPolicy = docker(["inspect", "--format", "{{.HostConfig.RestartPolicy.Name}}", AUTH_CONTAINER]);
const authImage = docker(["inspect", "--format", "{{.Config.Image}}", AUTH_CONTAINER]);
const authCommand = JSON.parse(docker(["inspect", "--format", "{{json .Config.Cmd}}", AUTH_CONTAINER]));
assert.equal(authNetworkName, "supabase_network_closeflow");
assert.equal(
  docker(["ps", "-a", "--filter", `name=^/${AUTH_BACKUP_CONTAINER}$`, "--format", "{{.Names}}"]),
  "",
  "Auth backup container name is free",
);

let syntheticSupabaseUserId;
let syntheticSupabaseEmail;
let legacySupabaseUserId;
let legacyTemporaryEmail;
let migratedWorkspaceId;
let migratedLeadId;
let productionReferenceFixtureSchema;
let supabaseAdmin;
let db;
let legacySupabaseUserDeleted = false;
let migrationTransactionOpen = false;
let localAuthReplaced = false;
let renamedOriginalAuth = false;
let originalAuthStopped = false;
let keycloakCreatedClientUuid;
let keycloakCreatedUserUuid;

async function updateCookies(cookieJar, response, requestUrl) {
  const host = new URL(requestUrl).host;
  const current = cookieJar.get(host) ?? new Map();
  const cookies = response.headers.getSetCookie?.() ?? [];
  for (const cookie of cookies) {
    const first = cookie.split(";", 1)[0];
    const divider = first.indexOf("=");
    if (divider > 0) current.set(first.slice(0, divider), first.slice(divider + 1));
  }
  cookieJar.set(host, current);
}

async function localFetch(requestUrl, init = {}) {
  const parsedUrl = new URL(requestUrl);
  const headers = new Headers(init.headers ?? {});
  if (parsedUrl.hostname === "keycloak.localtest.me") {
    const expectedHost = parsedUrl.host;
    parsedUrl.hostname = "127.0.0.1";
    headers.set("host", expectedHost);
  }
  return fetch(parsedUrl, { ...init, headers, redirect: "manual" });
}

async function getWithRedirects(url, cookieJar, init = {}, limit = 12) {
  let current = url;
  let response;
  for (let i = 0; i < limit; i += 1) {
    const headersForRequest = new Headers(init.headers ?? {});
    const cookie = [...(cookieJar.get(new URL(current).host) ?? new Map())]
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
    if (cookie) headersForRequest.set("cookie", cookie);
    response = await localFetch(current, { ...init, headers: headersForRequest });
    await updateCookies(cookieJar, response, current);
    if (response.status < 300 || response.status > 399) return { response, finalUrl: current };
    const location = response.headers.get("location");
    assert.ok(location, "redirect response must include a location");
    const nextUrl = new URL(location, current).toString();
    if (new URL(nextUrl).origin === new URL(APP_CALLBACK_URL).origin) {
      return { response, finalUrl: nextUrl };
    }
    current = nextUrl;
  }
  throw new Error("OAuth redirect exceeded the allowed local test hop count.");
}

function totpCode(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const character of secret.replace(/=+$/, "").toUpperCase()) {
    const value = alphabet.indexOf(character);
    assert.ok(value >= 0, "TOTP secret must be valid base32");
    bits += value.toString(2).padStart(5, "0");
  }
  const key = Buffer.from(bits.match(/.{8}/g).map((part) => Number.parseInt(part, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", key).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const number = ((digest[offset] & 0x7f) << 24)
    | (digest[offset + 1] << 16)
    | (digest[offset + 2] << 8)
    | digest[offset + 3];
  return String(number % 1_000_000).padStart(6, "0");
}

function sessionFromCookies(cookies) {
  const entries = cookies.map((cookie) => cookie.split(";", 1)[0].split(/=(.*)/s, 2));
  const chunks = entries
    .map(([name, value]) => ({ name, value, match: name.match(/^sb-127-auth-token\.(\d+)$/) }))
    .filter((entry) => entry.match)
    .sort((a, b) => Number(a.match[1]) - Number(b.match[1]));
  const direct = entries.find(([name]) => name === "sb-127-auth-token")?.[1];
  const serialized = direct ?? chunks.map((entry) => entry.value).join("");
  assert.ok(serialized, "callback must persist a Supabase session cookie");
  const json = serialized.startsWith("base64-")
    ? Buffer.from(serialized.slice("base64-".length), "base64url").toString("utf8")
    : decodeURIComponent(serialized);
  const session = JSON.parse(json);
  assert.ok(session.access_token && session.refresh_token, "session cookie must contain both session tokens");
  return session;
}

async function runKeycloakOAuth(email, password, cookieJar) {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const authorize = new URL(`${localEnv.LOCAL_SUPABASE_URL}/auth/v1/authorize`);
  authorize.searchParams.set("provider", "keycloak");
  authorize.searchParams.set("scopes", "openid email profile");
  const appCallback = new URL(APP_CALLBACK_URL);
  appCallback.searchParams.set("next", "/dashboard");
  appCallback.searchParams.set("language", "de");
  authorize.searchParams.set("redirect_to", appCallback.toString());
  authorize.searchParams.set("code_challenge", challenge);
  authorize.searchParams.set("code_challenge_method", "S256");
  const startResponse = await fetch(authorize, {
    redirect: "manual",
    headers: { apikey: localEnv.LOCAL_SUPABASE_PUBLIC_KEY },
  });
  assert.equal(startResponse.status, 302, "Supabase must start the Keycloak OIDC redirect");
  const keycloakAuthorizationUrl = startResponse.headers.get("location");
  assert.ok(keycloakAuthorizationUrl?.startsWith(`${KEYCLOAK_ISSUER}/realms/${KEYCLOAK_REALM}/`));

  const loginPage = await getWithRedirects(keycloakAuthorizationUrl, cookieJar);
  let callbackUrl;
  if (
    new URL(loginPage.finalUrl).origin === new URL(APP_ORIGIN).origin &&
    new URL(loginPage.finalUrl).searchParams.has("code")
  ) {
    // Keycloak's SSO cookie lets subsequent test logins skip the credential form.
    callbackUrl = new URL(loginPage.finalUrl);
  } else {
    if (loginPage.response.status !== 200) {
    const failedUrl = new URL(loginPage.finalUrl);
    const reason = failedUrl.searchParams.get("error_description") || failedUrl.searchParams.get("error") || "none";
    throw new Error(`OIDC login did not reach Keycloak's form (HTTP ${loginPage.response.status}, ${failedUrl.hostname}${failedUrl.pathname}, error=${reason}).`);
  }
    const loginHtml = await loginPage.response.text();
    const action = loginHtml.match(/<form[^>]*id="kc-form-login"[^>]*action="([^"]+)"/i)?.[1];
    assert.ok(action, "Keycloak login form must be present");
    const loginAction = new URL(action.replaceAll("&amp;", "&"), loginPage.finalUrl);
    if (["127.0.0.1", "localhost"].includes(loginAction.hostname) && loginAction.port === "8081") {
      loginAction.hostname = "keycloak.localtest.me";
    }
    const form = new URLSearchParams({ username: email, password, credentialId: "", login: "Sign In" });
    const loginResponse = await getWithRedirects(loginAction, cookieJar, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form,
    });
    callbackUrl = new URL(loginResponse.finalUrl);
    if (callbackUrl.origin !== new URL(APP_ORIGIN).origin) {
      const loginHtml = await loginResponse.response.text();
      const message = loginHtml.match(/<span[^>]*id="input-error"[^>]*>([\s\S]*?)<\/span>/i)?.[1]
        ?.replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim() || "none";
      const pageTitle = loginHtml.match(/<title>([^<]{0,80})<\/title>/i)?.[1]?.trim() || "none";
      const formTitle = loginHtml.match(/id="kc-page-title"[^>]*>([^<]{0,80})/i)?.[1]?.trim() || "none";
      const visibleText = loginHtml
        .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&(?:nbsp|amp|lt|gt|quot|#39);/gi, " ")
        .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[email]")
        .replace(/\b[0-9a-f-]{24,}\b/gi, "[id]")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 240) || "none";
      const keycloakHosts = [...cookieJar.keys()].filter((host) => host.includes("keycloak") || host.includes("localtest"));
      throw new Error(`Keycloak synthetic login did not complete (HTTP ${loginResponse.response.status}; input error=${message}; page=${pageTitle}; action=${formTitle}; visible text=${visibleText}; form host=${new URL(loginPage.finalUrl).host}; post host=${loginAction.host}; cookie hosts=${keycloakHosts.join(",") || "none"}).`);
    }
  }
  if (!callbackUrl.searchParams.has("code")) {
    const oauthError = callbackUrl.searchParams.get("error") || "none";
    const errorDescription = (callbackUrl.searchParams.get("error_description") || "none")
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[email]")
      .replace(/\b[0-9a-f-]{24,}\b/gi, "[id]")
      .replace(/\s+/g, " ")
      .slice(0, 180);
    throw new Error(`Supabase OAuth did not return a PKCE code (target=${callbackUrl.origin}${callbackUrl.pathname}; error=${oauthError}; description=${errorDescription}).`);
  }
  const verifierCookie = `base64-${Buffer.from(JSON.stringify(verifier), "utf8").toString("base64url")}`;
  const callbackResponse = await fetch(callbackUrl, {
    redirect: "manual",
    headers: { cookie: `sb-127-auth-token-code-verifier=${verifierCookie}` },
  });
  assert.equal(callbackResponse.status, 307, "CloseFlow callback must complete Supabase's SSR PKCE exchange and redirect");
  return { callbackResponse, destination: new URL(callbackResponse.headers.get("location"), APP_ORIGIN) };
}

async function createKeycloakRealmUserAndClient() {
  if (PUBLIC_TEST_IDP) {
    assert.equal(KEYCLOAK_ISSUER, PUBLIC_TEST_ISSUER);
    assert.equal(KEYCLOAK_REALM, PUBLIC_TEST_REALM);
  } else {
    docker([
      "exec", KEYCLOAK_CONTAINER, KCADM, "create", "realms",
      "-s", `realm=${KEYCLOAK_REALM}`,
      "-s", "enabled=true",
      "-s", "sslRequired=none",
      "-s", "passwordPolicy=hashAlgorithm(argon2) and hashIterations(5) and length(12)",
    ]);
  }
  const realmInfo = JSON.parse(keycloakCli(["get", `realms/${KEYCLOAK_REALM}`]));
  assert.equal(realmInfo.passwordPolicy, "hashAlgorithm(argon2) and hashIterations(5) and length(12)");
  assert.equal(realmInfo.sslRequired, "none", "the synthetic realm terminates public TLS at Cloudflare");
  if (PUBLIC_TEST_IDP) {
    assert.equal(realmInfo.attributes?.frontendUrl, KEYCLOAK_ISSUER);
  }

  docker([
    "exec", KEYCLOAK_CONTAINER, KCADM, "create", "clients", "-r", KEYCLOAK_REALM,
    "-s", `clientId=${KEYCLOAK_CLIENT_ID}`,
    "-s", "name=CloseFlow local OIDC test",
    "-s", "enabled=true",
    "-s", "protocol=openid-connect",
    "-s", "publicClient=false",
    "-s", "standardFlowEnabled=true",
    "-s", "directAccessGrantsEnabled=false",
    "-s", "implicitFlowEnabled=false",
    "-s", "serviceAccountsEnabled=false",
    "-s", `redirectUris=[\"${CALLBACK_URL}\"]`,
    "-s", "webOrigins=[\"http://127.0.0.1:54321\"]",
  ]);
  const client = JSON.parse(keycloakCli(["get", "clients", "-r", KEYCLOAK_REALM, "-q", `clientId=${KEYCLOAK_CLIENT_ID}`]))[0];
  assert.ok(client?.id);
  keycloakCreatedClientUuid = client.id;
  assert.equal(client.directAccessGrantsEnabled, false);
  const clientSecret = JSON.parse(keycloakCli(["get", `clients/${client.id}/client-secret`, "-r", KEYCLOAK_REALM])).value;
  assert.ok(clientSecret);

  const email = `argon2id-${randomUUID().replaceAll("-", "")}@example.invalid`;
  const password = `Cf-${randomBytes(24).toString("base64url")}!`;
  docker([
    "exec", KEYCLOAK_CONTAINER, KCADM, "create", "users", "-r", KEYCLOAK_REALM,
    "-s", `username=${email}`,
    "-s", `email=${email}`,
    "-s", "firstName=Local",
    "-s", "lastName=Argon2idTest",
    "-s", "enabled=true",
    "-s", "emailVerified=true",
  ]);
  docker(["exec", KEYCLOAK_CONTAINER, KCADM, "set-password", "-r", KEYCLOAK_REALM, "--username", email, "--new-password", password]);
  const user = JSON.parse(keycloakCli(["get", "users", "-r", KEYCLOAK_REALM, "-q", `username=${email}`]))[0];
  assert.ok(user?.id);
  keycloakCreatedUserUuid = user.id;
  const credentials = JSON.parse(keycloakCli(["get", `users/${user.id}/credentials`, "-r", KEYCLOAK_REALM]));
  const credential = credentials.find((item) => item.type === "password");
  assert.ok(credential);
  const credentialData = JSON.parse(credential.credentialData);
  assert.equal(credentialData.algorithm, "argon2");
  assert.equal(credentialData.hashIterations, 5);
  const parameters = credentialData.additionalParameters;
  assert.equal(String(parameters.type), "id", "Argon2 variant must be id");
  assert.equal(String(parameters.version), "1.3", "Argon2 version must be 1.3");
  return { clientSecret, email, password };
}

function replaceLocalAuth(clientId, clientSecret) {
  const preservedEnv = originalEnv.filter((entry) => !entry.startsWith("GOTRUE_EXTERNAL_KEYCLOAK_"));
  const authOverrides = [
    "GOTRUE_EXTERNAL_KEYCLOAK_ENABLED=true",
    `GOTRUE_EXTERNAL_KEYCLOAK_URL=${KEYCLOAK_ISSUER}/realms/${KEYCLOAK_REALM}`,
    `GOTRUE_EXTERNAL_KEYCLOAK_CLIENT_ID=${clientId}`,
    `GOTRUE_EXTERNAL_KEYCLOAK_SECRET=${clientSecret}`,
    `GOTRUE_EXTERNAL_KEYCLOAK_REDIRECT_URI=${CALLBACK_URL}`,
  ];
  docker(["stop", AUTH_CONTAINER]);
  originalAuthStopped = true;
  docker(["network", "disconnect", authNetworkName, AUTH_CONTAINER]);
  docker(["rename", AUTH_CONTAINER, AUTH_BACKUP_CONTAINER]);
  renamedOriginalAuth = true;

  const args = ["run", "-d", "--name", AUTH_CONTAINER, "--network", authNetworkName, "--network-alias", "auth", "--expose", "9999", "--restart", restartPolicy, "--user", authUser];
  for (const env of [...preservedEnv, ...authOverrides]) args.push("-e", env);
  args.push(authImage, ...(authCommand ?? []));
  docker(args);
  localAuthReplaced = true;
  assert.ok(authNetworkConfig.Aliases.includes("auth"), "local gateway uses the auth network alias");
}

async function waitForLocalAuth() {
  const endpoint = `${localEnv.LOCAL_SUPABASE_URL}/auth/v1/health`;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(endpoint, { signal: AbortSignal.timeout(1500) });
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("Local Supabase Auth did not become ready after the provider override.");
}

async function cleanupLocalAuth() {
  if (localAuthReplaced) {
    docker(["stop", AUTH_CONTAINER]);
    docker(["rm", AUTH_CONTAINER]);
  } else if (renamedOriginalAuth) {
    const replacement = docker(["ps", "-aq", "--filter", `name=^/${AUTH_CONTAINER}$`]);
    if (replacement) docker(["rm", "-f", AUTH_CONTAINER]);
  }
  if (renamedOriginalAuth) {
    docker(["rename", AUTH_BACKUP_CONTAINER, AUTH_CONTAINER]);
    docker(["network", "connect", "--alias", "auth", authNetworkName, AUTH_CONTAINER]);
    docker(["start", AUTH_CONTAINER]);
  } else if (originalAuthStopped) {
    const restored = JSON.parse(docker(["inspect", AUTH_CONTAINER]))[0];
    if (!restored.NetworkSettings.Networks[authNetworkName]) {
      docker(["network", "connect", "--alias", "auth", authNetworkName, AUTH_CONTAINER]);
    }
    docker(["start", AUTH_CONTAINER]);
  }
  await waitForLocalAuth();
}

try {
  await createKeycloakRealmUserAndClient().then(async ({ clientSecret, email, password }) => {
    syntheticSupabaseEmail = email;
    supabaseAdmin = createClient(localEnv.LOCAL_SUPABASE_URL, localEnv.LOCAL_SUPABASE_SERVICE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const dbContainer = JSON.parse(docker(["inspect", "supabase_db_closeflow"]))[0];
    const dbPassword = dbContainer.Config.Env
      .find((entry) => entry.startsWith("POSTGRES_PASSWORD="))
      ?.slice("POSTGRES_PASSWORD=".length);
    assert.ok(dbPassword);
    db = new Client({
      host: "127.0.0.1",
      port: 54322,
      user: "postgres",
      password: dbPassword,
      database: "postgres",
      connectionTimeoutMillis: 5000,
    });
    await db.connect();

    // Model a real existing Supabase password account. Move its verified email
    // aside through the supported Admin API before the same email enters via
    // Keycloak; never write auth.users directly.
    const legacyPassword = `Legacy_${randomBytes(24).toString("base64url")}!`;
    const legacyCreated = await supabaseAdmin.auth.admin.createUser({
      email,
      password: legacyPassword,
      email_confirm: true,
      user_metadata: { closeflow_synthetic_migration_test: true },
    });
    assert.equal(legacyCreated.error, null, "synthetic legacy password account must be created");
    legacySupabaseUserId = legacyCreated.data.user.id;
    const temporaryAddress = `legacy-${randomUUID().replaceAll("-", "")}@example.invalid`;
    const movedEmail = await supabaseAdmin.auth.admin.updateUserById(legacySupabaseUserId, {
      email: temporaryAddress,
      email_confirm: true,
    });
    assert.equal(movedEmail.error, null, "legacy email must move through the supported Admin API");
    assert.equal(movedEmail.data.user.email, temporaryAddress);
    legacyTemporaryEmail = movedEmail.data.user.email;

    const legacyClient = createClient(localEnv.LOCAL_SUPABASE_URL, localEnv.LOCAL_SUPABASE_PUBLIC_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const legacySignIn = await legacyClient.auth.signInWithPassword({ email: legacyTemporaryEmail, password: legacyPassword });
    assert.equal(legacySignIn.error, null, "legacy password must remain bound to its temporary address before deletion");
    const oldFactor = await legacyClient.auth.mfa.enroll({ factorType: "totp", friendlyName: `legacy-${randomUUID()}` });
    assert.equal(oldFactor.error, null, "legacy account must be able to enroll its existing TOTP factor");
    const oldFactorChallenge = await legacyClient.auth.mfa.challenge({ factorId: oldFactor.data.id });
    assert.equal(oldFactorChallenge.error, null);
    const oldFactorVerified = await legacyClient.auth.mfa.verify({
      factorId: oldFactor.data.id,
      challengeId: oldFactorChallenge.data.id,
      code: totpCode(oldFactor.data.totp.secret),
    });
    assert.equal(oldFactorVerified.error, null, "legacy TOTP factor must be verified before migration");
    await legacyClient.auth.signOut({ scope: "local" });

    await db.query("BEGIN");
    migrationTransactionOpen = true;
    const workspace = await db.query(
      "INSERT INTO public.workspaces (name, slug, owner_id, plan) VALUES ($1, $2, $3::uuid, 'free') RETURNING id",
      [`Argon2id synthetic migration ${randomUUID()}`, `argon2id-migration-${randomUUID()}`, legacySupabaseUserId],
    );
    migratedWorkspaceId = workspace.rows[0].id;
    await db.query(
      "INSERT INTO public.workspace_members (workspace_id, user_id, role) VALUES ($1::uuid, $2::uuid, 'owner')",
      [migratedWorkspaceId, legacySupabaseUserId],
    );
    const lead = await db.query(
      "INSERT INTO public.leads (workspace_id, user_id, name, owner_id, created_by) VALUES ($1::uuid, $2::uuid, 'Synthetic Argon2id migration lead', $2::uuid, $2::uuid) RETURNING id",
      [migratedWorkspaceId, legacySupabaseUserId],
    );
    migratedLeadId = lead.rows[0].id;
    await db.query(
      "INSERT INTO public.activities (workspace_id, user_id, action) VALUES ($1::uuid, $2::uuid, 'synthetic_argon2id_migration')",
      [migratedWorkspaceId, legacySupabaseUserId],
    );
    await db.query(
      "INSERT INTO public.audit_logs (workspace_id, event_type, actor_user_id) VALUES ($1::uuid, 'synthetic_argon2id_migration', $2::uuid)",
      [migratedWorkspaceId, legacySupabaseUserId],
    );
    await db.query(
      "INSERT INTO public.tasks (workspace_id, lead_id, user_id, title, assigned_to, created_by) VALUES ($1::uuid, $2::uuid, $3::uuid, 'Synthetic Argon2id migration task', $3::uuid, $3::uuid)",
      [migratedWorkspaceId, migratedLeadId, legacySupabaseUserId],
    );
    await db.query(
      "INSERT INTO public.profiles (id, full_name, company_name, language) VALUES ($1::uuid, 'Legacy profile', 'Synthetic Migration Co', 'de') ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name, company_name = EXCLUDED.company_name, language = EXCLUDED.language",
      [legacySupabaseUserId],
    );

    // Production has six legacy tables missing from local migrations. Mirror
    // their user_id FK/cascade behavior in an isolated synthetic schema so an
    // Auth-user delete proves these references survive the UUID transfer.
    productionReferenceFixtureSchema = `point3_prod_fixture_${randomUUID().replaceAll("-", "")}`;
    await db.query(`CREATE SCHEMA ${productionReferenceFixtureSchema}`);
    const schema = productionReferenceFixtureSchema;
    const productionOnlyTableDdl = [
      `CREATE TABLE ${schema}.ai_generations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), lead_id uuid REFERENCES public.leads(id) ON DELETE CASCADE, user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE, type text, content jsonb, created_at timestamp without time zone DEFAULT now())`,
      `CREATE TABLE ${schema}.companies (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, name text NOT NULL, industry text, website text, email text, phone text, address text, created_at timestamp with time zone DEFAULT now(), updated_at timestamp with time zone DEFAULT now())`,
      `CREATE TABLE ${schema}.deals (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, company_id uuid REFERENCES ${schema}.companies(id) ON DELETE CASCADE, title text NOT NULL, status text DEFAULT 'new', value numeric DEFAULT 0, notes text, expected_close date, created_at timestamp with time zone DEFAULT now(), updated_at timestamp with time zone DEFAULT now())`,
      `CREATE TABLE ${schema}.meetings (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), lead_id uuid REFERENCES public.leads(id) ON DELETE CASCADE, user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE, title text NOT NULL, description text, starts_at timestamp with time zone NOT NULL, created_at timestamp with time zone DEFAULT timezone('utc'::text, now()))`,
      `CREATE TABLE ${schema}.notes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), lead_id uuid REFERENCES public.leads(id) ON DELETE CASCADE, user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE, content text NOT NULL, created_at timestamp without time zone DEFAULT now())`,
      `CREATE TABLE ${schema}.subscriptions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE, plan text DEFAULT 'free', status text DEFAULT 'active', stripe_customer_id text, stripe_subscription_id text, created_at timestamp without time zone DEFAULT now(), workspace_id uuid NOT NULL UNIQUE REFERENCES public.workspaces(id) ON DELETE CASCADE, current_period_end timestamp with time zone, updated_at timestamp with time zone NOT NULL DEFAULT now(), last_stripe_event_at timestamp with time zone)`,
    ];
    for (const ddl of productionOnlyTableDdl) await db.query(ddl);
    for (const table of ["ai_generations", "companies", "deals", "meetings", "notes", "subscriptions"]) {
      await db.query(`ALTER TABLE ${schema}.${table} ENABLE ROW LEVEL SECURITY`);
    }
    await db.query(`INSERT INTO ${schema}.ai_generations (lead_id, user_id, type, content) VALUES ($1::uuid, $2::uuid, 'synthetic', '{}'::jsonb)`, [migratedLeadId, legacySupabaseUserId]);
    await db.query(`INSERT INTO ${schema}.companies (user_id, name) VALUES ($1::uuid, 'Synthetic Argon2id company')`, [legacySupabaseUserId]);
    await db.query(`INSERT INTO ${schema}.deals (user_id, title) VALUES ($1::uuid, 'Synthetic Argon2id deal')`, [legacySupabaseUserId]);
    await db.query(`INSERT INTO ${schema}.meetings (lead_id, user_id, title, starts_at) VALUES ($1::uuid, $2::uuid, 'Synthetic Argon2id meeting', now())`, [migratedLeadId, legacySupabaseUserId]);
    await db.query(`INSERT INTO ${schema}.notes (lead_id, user_id, content) VALUES ($1::uuid, $2::uuid, 'Synthetic Argon2id note')`, [migratedLeadId, legacySupabaseUserId]);
    await db.query(`INSERT INTO ${schema}.subscriptions (user_id, workspace_id) VALUES ($1::uuid, $2::uuid)`, [legacySupabaseUserId, migratedWorkspaceId]);
    await db.query("COMMIT");
    migrationTransactionOpen = false;

    replaceLocalAuth(KEYCLOAK_CLIENT_ID, clientSecret);
    await waitForLocalAuth();

    const cookieJar = new Map();
    const { callbackResponse: appCallbackResponse, destination: appDestination } =
      await runKeycloakOAuth(email, password, cookieJar);
    assert.equal(appDestination.pathname, "/onboarding", "a new OIDC account must enter the existing onboarding flow");
    const sessionCookies = appCallbackResponse.headers.getSetCookie?.() ?? [];
    const firstSession = sessionFromCookies(sessionCookies);

    const userLookup = await db.query("SELECT id FROM auth.users WHERE email = $1", [email]);
    assert.equal(userLookup.rowCount, 1, "CloseFlow callback must create the local Supabase test account");
    syntheticSupabaseUserId = userLookup.rows[0].id;

    const result = await db.query(
      `SELECT encrypted_password IS NULL OR encrypted_password = '' AS no_password_hash,
              EXISTS (SELECT 1 FROM auth.identities WHERE user_id = u.id AND provider = 'keycloak') AS has_keycloak_identity
         FROM auth.users AS u WHERE id = $1::uuid AND email = $2`,
      [syntheticSupabaseUserId, email],
    );
    assert.equal(result.rowCount, 1, "OIDC login must create the local Supabase test account");
    assert.equal(result.rows[0].no_password_hash, true, "brokered OIDC account must not create a bcrypt password hash");
    assert.equal(result.rows[0].has_keycloak_identity, true, "OIDC account must have a Keycloak identity");
    assert.notEqual(syntheticSupabaseUserId, legacySupabaseUserId, "the migration must create a distinct replacement Supabase UUID");

    // Transfer the representative CRM/workspace references before deleting the
    // old Auth user. The separate exhaustive transfer test covers every known
    // user-reference column; this test proves the end-to-end ordering.
    await db.query("BEGIN");
    migrationTransactionOpen = true;
    await db.query(
      "INSERT INTO public.profiles (id, full_name, company_name, language) VALUES ($1::uuid, 'OAuth profile', '', 'de') ON CONFLICT (id) DO NOTHING",
      [syntheticSupabaseUserId],
    );
    const profileMerge = await db.query(
      `UPDATE public.profiles AS replacement
          SET full_name = old.full_name, company_name = old.company_name, language = old.language
         FROM public.profiles AS old
        WHERE replacement.id = $1::uuid AND old.id = $2::uuid`,
      [syntheticSupabaseUserId, legacySupabaseUserId],
    );
    assert.equal(profileMerge.rowCount, 1, "legacy profile values must merge into the replacement profile");
    await db.query("DELETE FROM public.profiles WHERE id = $1::uuid", [legacySupabaseUserId]);
    const transferredReferences = [
      ["public.workspaces", "owner_id"],
      ["public.workspace_members", "user_id"],
      ["public.activities", "user_id"],
      ["public.audit_logs", "actor_user_id"],
      ["public.leads", "user_id"],
      ["public.leads", "owner_id"],
      ["public.leads", "created_by"],
      ["public.tasks", "user_id"],
      ["public.tasks", "assigned_to"],
      ["public.tasks", "created_by"],
      ...["ai_generations", "companies", "deals", "meetings", "notes", "subscriptions"]
        .map((table) => [`${productionReferenceFixtureSchema}.${table}`, "user_id"]),
    ];
    for (const [table, column] of transferredReferences) {
      await db.query(`UPDATE ${table} SET ${column} = $1::uuid WHERE ${column} = $2::uuid`, [
        syntheticSupabaseUserId,
        legacySupabaseUserId,
      ]);
      const remainingOld = await db.query(`SELECT count(*)::int AS count FROM ${table} WHERE ${column} = $1::uuid`, [legacySupabaseUserId]);
      const replacementCount = await db.query(`SELECT count(*)::int AS count FROM ${table} WHERE ${column} = $1::uuid`, [syntheticSupabaseUserId]);
      assert.equal(remainingOld.rows[0].count, 0, `old Supabase UUID remains in ${table}.${column}`);
      assert.ok(replacementCount.rows[0].count > 0, `replacement UUID missing from ${table}.${column}`);
    }
    await db.query("COMMIT");
    migrationTransactionOpen = false;

    const legacyDeleted = await supabaseAdmin.auth.admin.deleteUser(legacySupabaseUserId);
    assert.equal(legacyDeleted.error, null, "old bcrypt account must be deleted through the supported Admin API");
    legacySupabaseUserDeleted = true;
    const oldIdentityState = await db.query(
      `SELECT (SELECT count(*)::int FROM auth.users WHERE id = $1::uuid) AS old_auth_user,
              (SELECT count(*)::int FROM auth.mfa_factors WHERE user_id = $1::uuid) AS old_mfa_factors,
              (SELECT count(*)::int FROM public.profiles WHERE id = $2::uuid AND full_name = 'Legacy profile') AS merged_legacy_profile`,
      [legacySupabaseUserId, syntheticSupabaseUserId],
    );
    assert.deepEqual(oldIdentityState.rows[0], { old_auth_user: 0, old_mfa_factors: 0, merged_legacy_profile: 1 });
    for (const [table, column] of transferredReferences) {
      const survivingReplacementRows = await db.query(
        `SELECT count(*)::int AS count FROM ${table} WHERE ${column} = $1::uuid`,
        [syntheticSupabaseUserId],
      );
      assert.ok(survivingReplacementRows.rows[0].count > 0, `replacement reference did not survive old Auth-user deletion in ${table}.${column}`);
    }
    const oldPasswordLogin = await createClient(localEnv.LOCAL_SUPABASE_URL, localEnv.LOCAL_SUPABASE_PUBLIC_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    }).auth.signInWithPassword({ email: legacyTemporaryEmail, password: legacyPassword });
    assert.ok(oldPasswordLogin.error, "deleted Supabase identity must not permit password login");

    const userClient = createClient(localEnv.LOCAL_SUPABASE_URL, localEnv.LOCAL_SUPABASE_PUBLIC_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const firstSessionResult = await userClient.auth.setSession({
      access_token: firstSession.access_token,
      refresh_token: firstSession.refresh_token,
    });
    assert.equal(firstSessionResult.error, null, "callback session must be usable by the local Supabase client");
    const enrollment = await userClient.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: `point3-${randomUUID()}`,
    });
    assert.equal(enrollment.error, null, "OIDC user must be able to enroll the existing Supabase TOTP factor");
    const enrollmentChallenge = await userClient.auth.mfa.challenge({ factorId: enrollment.data.id });
    assert.equal(enrollmentChallenge.error, null);
    const enrollmentVerification = await userClient.auth.mfa.verify({
      factorId: enrollment.data.id,
      challengeId: enrollmentChallenge.data.id,
      code: totpCode(enrollment.data.totp.secret),
    });
    assert.equal(enrollmentVerification.error, null, "synthetic TOTP factor must verify successfully");
    assert.equal(
      (await userClient.auth.mfa.getAuthenticatorAssuranceLevel()).data.currentLevel,
      "aal2",
      "TOTP enrollment must upgrade the session to AAL2",
    );
    const migratedWorkspace = await userClient
      .from("workspaces")
      .select("id, owner_id")
      .eq("id", migratedWorkspaceId)
      .single();
    assert.equal(migratedWorkspace.error, null, "replacement identity must retain access to its transferred workspace");
    assert.equal(migratedWorkspace.data.owner_id, syntheticSupabaseUserId);
    const migratedLead = await userClient
      .from("leads")
      .select("id, name, user_id")
      .eq("id", migratedLeadId)
      .single();
    assert.equal(migratedLead.error, null, "replacement identity must retain access to transferred CRM data");
    assert.equal(migratedLead.data.user_id, syntheticSupabaseUserId);
    await userClient.auth.signOut({ scope: "local" });

    const secondLogin = await runKeycloakOAuth(email, password, cookieJar);
    assert.equal(secondLogin.destination.pathname, "/login", "OIDC login with a verified factor must stop at CloseFlow's MFA step");
    assert.equal(secondLogin.destination.searchParams.get("mode"), "mfa");
    assert.equal(secondLogin.destination.searchParams.get("next"), "/onboarding?next=%2Fdashboard");
    const secondSession = sessionFromCookies(secondLogin.callbackResponse.headers.getSetCookie?.() ?? []);
    const secondSessionResult = await userClient.auth.setSession({
      access_token: secondSession.access_token,
      refresh_token: secondSession.refresh_token,
    });
    assert.equal(secondSessionResult.error, null);
    const aalBeforeChallenge = await userClient.auth.mfa.getAuthenticatorAssuranceLevel();
    assert.equal(aalBeforeChallenge.data.currentLevel, "aal1");
    assert.equal(aalBeforeChallenge.data.nextLevel, "aal2");
    const loginChallenge = await userClient.auth.mfa.challengeAndVerify({
      factorId: enrollment.data.id,
      code: totpCode(enrollment.data.totp.secret),
    });
    assert.equal(loginChallenge.error, null, "the second OIDC login must complete the MFA challenge");
    assert.equal(
      (await userClient.auth.mfa.getAuthenticatorAssuranceLevel()).data.currentLevel,
      "aal2",
      "successful MFA must restore AAL2",
    );

    console.log("PASS: synthetic existing-account migration via temporary email -> Keycloak Argon2id/OIDC -> new hash-free Supabase identity; workspace/CRM and six Production-only FK/cascade reference fixtures survive old-user and TOTP-factor deletion, migrated access works after new TOTP enrollment, and repeat login completes AAL2.");
  });
} finally {
  if (db && migrationTransactionOpen) await db.query("ROLLBACK").catch(() => {});
  if (db && productionReferenceFixtureSchema) {
    await db.query(`DROP SCHEMA IF EXISTS ${productionReferenceFixtureSchema} CASCADE`).catch(() => {});
  }
  if (db && migratedWorkspaceId) await db.query("DELETE FROM public.workspaces WHERE id = $1::uuid", [migratedWorkspaceId]).catch(() => {});
  if (legacySupabaseUserId && supabaseAdmin && !legacySupabaseUserDeleted) {
    await supabaseAdmin.auth.admin.deleteUser(legacySupabaseUserId).catch(() => {});
  }
  if (syntheticSupabaseUserId && supabaseAdmin) {
    await supabaseAdmin.auth.admin.deleteUser(syntheticSupabaseUserId).catch(() => {});
  }
  if (syntheticSupabaseEmail && db && supabaseAdmin) {
    const remaining = await db.query("SELECT id FROM auth.users WHERE email = $1", [syntheticSupabaseEmail]).catch(() => ({ rows: [] }));
    for (const row of remaining.rows) await supabaseAdmin.auth.admin.deleteUser(row.id).catch(() => {});
  }
  if (db) await db.end().catch(() => {});
  await cleanupLocalAuth();
  try {
    if (PUBLIC_TEST_IDP) {
      if (keycloakCreatedUserUuid) keycloakCli(["delete", `users/${keycloakCreatedUserUuid}`, "-r", KEYCLOAK_REALM]);
      if (keycloakCreatedClientUuid) keycloakCli(["delete", `clients/${keycloakCreatedClientUuid}`, "-r", KEYCLOAK_REALM]);
    } else {
      keycloakCli(["delete", `realms/${KEYCLOAK_REALM}`]);
    }
  } catch {}
}
