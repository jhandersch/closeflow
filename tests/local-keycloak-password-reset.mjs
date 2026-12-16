// Local-only end-to-end proof for Keycloak password recovery and Argon2id.
// Requires the loopback-bound closeflow-point3-keycloak container and local Mailpit.
// No external email is sent. The disposable realm and its captured message are removed.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";

const KEYCLOAK_CONTAINER = "closeflow-point3-keycloak";
const MAILPIT_URL = "http://127.0.0.1:54324";
const ISSUER = "http://keycloak.localtest.me:8081";
const LOCAL_CALLBACK = "http://127.0.0.1:3000/auth/callback";
const KCADM = "/opt/keycloak/bin/kcadm.sh";

assert.equal(
  process.env.CLOSEFLOW_LOCAL_KEYCLOAK_PASSWORD_RESET,
  "1",
  "set CLOSEFLOW_LOCAL_KEYCLOAK_PASSWORD_RESET=1 to opt into the local synthetic test",
);

function docker(args) {
  try {
    return execFileSync("docker", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 30_000,
    }).trim();
  } catch (error) {
    const safeDetails = String(error.stderr ?? "")
      .replace(/\b[A-Za-z0-9_-]{16,}\b/g, "[redacted]")
      .trim()
      .slice(0, 300);
    throw new Error(`Local Keycloak command failed (${args[0]}): ${safeDetails || "no safe diagnostic available"}`);
  }
}

function kcadm(args) {
  const command = `${KCADM} config credentials --server http://127.0.0.1:8081 --realm master --user cfadmin --password "$KC_BOOTSTRAP_ADMIN_PASSWORD" >/dev/null 2>&1 && exec ${KCADM} "$@"`;
  return docker(["exec", KEYCLOAK_CONTAINER, "sh", "-lc", command, "sh", ...args]);
}

const containerState = JSON.parse(docker(["inspect", "--format", "{{json .State}}", KEYCLOAK_CONTAINER]));
assert.equal(containerState.Running, true, "local Keycloak must be running");
const bindings = JSON.parse(docker(["inspect", "--format", "{{json .HostConfig.PortBindings}}", KEYCLOAK_CONTAINER]));
assert.equal(bindings["8081/tcp"]?.[0]?.HostIp, "127.0.0.1", "Keycloak test port must remain loopback-only");
assert.equal(bindings["8081/tcp"]?.[0]?.HostPort, "8081");
const mailpitInfo = await fetch(`${MAILPIT_URL}/api/v1/info`, { signal: AbortSignal.timeout(5_000) });
assert.equal(mailpitInfo.status, 200, "local Mailpit API must be reachable");
const smtpReachable = docker([
  "exec", KEYCLOAK_CONTAINER, "bash", "-lc",
  "timeout 3 bash -c '</dev/tcp/supabase_inbucket_closeflow/1025'",
]);
assert.equal(smtpReachable, "", "Keycloak must reach only the local Mailpit SMTP endpoint");

const suffix = randomUUID().replaceAll("-", "").slice(0, 14);
const realm = `cfp3-reset-${suffix}`;
const clientId = `closeflow-reset-${suffix}`;
const email = `closeflow-reset-${suffix}@example.invalid`;
const initialPassword = `Initial-${randomBytes(24).toString("base64url")}!`;
const replacementPassword = `Replace-${randomBytes(24).toString("base64url")}!`;
const cookieJars = new Map();
const capturedMessageIds = new Set();
let realmCreated = false;
let resetOutcome = "not submitted";

function cookieHeader(jarName) {
  const jar = cookieJars.get(jarName);
  return jar?.size ? [...jar].map(([name, value]) => `${name}=${value}`).join("; ") : "";
}

function saveCookies(response, jarName) {
  const jar = cookieJars.get(jarName) ?? new Map();
  for (const cookie of response.headers.getSetCookie?.() ?? []) {
    const first = cookie.split(";", 1)[0];
    const divider = first.indexOf("=");
    if (divider > 0) jar.set(first.slice(0, divider), first.slice(divider + 1));
  }
  cookieJars.set(jarName, jar);
}

async function request(url, init = {}, jarName = "default") {
  const target = new URL(url);
  const headers = new Headers(init.headers ?? {});
  const cookies = cookieHeader(jarName);
  if (cookies) headers.set("cookie", cookies);
  if (target.hostname === "keycloak.localtest.me") {
    headers.set("host", target.host);
    target.hostname = "127.0.0.1";
  }
  const response = await fetch(target, {
    ...init,
    headers,
    redirect: "manual",
    signal: AbortSignal.timeout(15_000),
  });
  saveCookies(response, jarName);
  return response;
}

async function followRedirects(startUrl, init = {}, limit = 12, jarName = "default") {
  let url = startUrl;
  let currentInit = init;
  for (let hop = 0; hop < limit; hop += 1) {
    const response = await request(url, currentInit, jarName);
    if (response.status < 300 || response.status > 399) return { response, url };
    const location = response.headers.get("location");
    assert.ok(location, "redirect must contain a Location header");
    url = new URL(location, url).toString();
    const nextUrl = new URL(url);
    if (nextUrl.origin === new URL(LOCAL_CALLBACK).origin && nextUrl.pathname === new URL(LOCAL_CALLBACK).pathname) {
      return { response, url };
    }
    if ([301, 302, 303].includes(response.status) && currentInit.method && currentInit.method !== "GET") {
      currentInit = {};
    }
  }
  throw new Error("local Keycloak recovery redirect exceeded its hop limit");
}

function decodeHtml(value) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&#39;", "'");
}

function attributes(tag) {
  const values = {};
  for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    values[match[1].toLowerCase()] = decodeHtml(match[2] ?? match[3] ?? "");
  }
  return values;
}

function formDetails(html, id) {
  const open = html.match(new RegExp(`<form\\b(?=[^>]*\\bid=["']${id}["'])[^>]*>`, "i"));
  assert.ok(open, `Keycloak form ${id} must be present`);
  const tag = attributes(open[0]);
  const bodyStart = html.indexOf(open[0]) + open[0].length;
  const bodyEnd = html.indexOf("</form>", bodyStart);
  assert.ok(bodyEnd > bodyStart, `Keycloak form ${id} must be closed`);
  const body = html.slice(bodyStart, bodyEnd);
  const data = new URLSearchParams();
  for (const match of body.matchAll(/<input\b[^>]*>/gi)) {
    const input = attributes(match[0]);
    if (input.name && input.type?.toLowerCase() === "hidden") data.set(input.name, input.value ?? "");
  }
  return { action: new URL(tag.action || "", ISSUER).toString(), method: tag.method?.toUpperCase() || "GET", data, body };
}

async function waitForResetMessage() {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const response = await fetch(`${MAILPIT_URL}/api/v1/messages?limit=100`, { signal: AbortSignal.timeout(5_000) });
    assert.equal(response.status, 200, "Mailpit message listing must succeed");
    const result = await response.json();
    const message = (result.messages ?? []).find((item) =>
      (item.To ?? []).some((recipient) => recipient.Address?.toLowerCase() === email.toLowerCase()),
    );
    if (message) {
      capturedMessageIds.add(message.ID);
      return message;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("Mailpit did not receive the synthetic Keycloak password-reset email");
}

async function loginWithPassword(password, jarName) {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const authUrl = new URL(`${ISSUER}/realms/${realm}/protocol/openid-connect/auth`);
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", LOCAL_CALLBACK);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("code_challenge", challenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  const loginPage = await request(authUrl, {}, jarName);
  assert.equal(loginPage.status, 200, "Keycloak must render login page");
  const html = await loginPage.text();
  const loginForm = formDetails(html, "kc-form-login");
  loginForm.data.set("username", email);
  loginForm.data.set("password", password);
  loginForm.data.set("credentialId", "");
  loginForm.data.set("login", "Sign In");
  const completed = await followRedirects(loginForm.action, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: loginForm.data,
  }, 12, jarName);
  const callback = new URL(completed.url);
  if (!callback.searchParams.has("code") || callback.origin !== new URL(LOCAL_CALLBACK).origin) {
    const body = await completed.response.text();
    const inputError = body.match(/<span[^>]*id="input-error"[^>]*>([\s\S]*?)<\/span>/i)?.[1]
      ?.replace(/<[^>]+>/g, " ")
      .replace(/&(?:nbsp|amp|lt|gt|quot|#39);/gi, " ")
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[email]")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120) || "none";
    const title = body.match(/<title>([^<]{0,80})<\/title>/i)?.[1]?.trim() || "none";
    const visible = body
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&(?:nbsp|amp|lt|gt|quot|#39);/gi, " ")
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[email]")
      .replace(/\b[0-9a-f-]{24,}\b/gi, "[id]")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 180) || "none";
    throw new Error(`synthetic OIDC login failed (HTTP ${completed.response.status}; input error=${inputError}; title=${title}; target=${callback.origin}${callback.pathname}; page=${visible}; reset result=${resetOutcome})`);
  }
  return true;
}

async function passwordAccepted(password, jarName) {
  try {
    return await loginWithPassword(password, jarName);
  } catch (error) {
    if (/invalid username or password/i.test(String(error?.message))) return false;
    throw error;
  }
}

try {
  kcadm([
    "create", "realms",
    "-s", `realm=${realm}`,
    "-s", "enabled=true",
    "-s", "sslRequired=none",
    "-s", "resetPasswordAllowed=true",
    "-s", "registrationAllowed=false",
    "-s", "bruteForceProtected=true",
    "-s", "failureFactor=5",
    "-s", "passwordPolicy=hashAlgorithm(argon2) and hashIterations(5) and length(12)",
    "-s", 'smtpServer={"host":"supabase_inbucket_closeflow","port":"1025","from":"no-reply@example.invalid","fromDisplayName":"CloseFlow local test","auth":"false","ssl":"false","starttls":"false"}',
  ]);
  realmCreated = true;

  kcadm([
    "create", "clients", "-r", realm,
    "-s", `clientId=${clientId}`,
    "-s", "enabled=true",
    "-s", "publicClient=true",
    "-s", "standardFlowEnabled=true",
    "-s", "directAccessGrantsEnabled=false",
    "-s", "implicitFlowEnabled=false",
    "-s", `redirectUris=[\"${LOCAL_CALLBACK}\"]`,
  ]);
  kcadm([
    "create", "users", "-r", realm,
    "-s", `username=${email}`,
    "-s", `email=${email}`,
    "-s", "firstName=Local",
    "-s", "lastName=ResetTest",
    "-s", "enabled=true",
    "-s", "emailVerified=true",
  ]);
  kcadm(["set-password", "-r", realm, "--username", email, "--new-password", initialPassword]);

  const userRows = JSON.parse(kcadm(["get", "users", "-r", realm, "-q", `username=${email}`, "--fields", "id,username,email"]));
  assert.equal(userRows.length, 1, "exactly one synthetic Keycloak user must exist");
  const userId = userRows[0].id;

  const authUrl = new URL(`${ISSUER}/realms/${realm}/protocol/openid-connect/auth`);
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", LOCAL_CALLBACK);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  const start = await request(authUrl, {}, "reset-request");
  assert.equal(start.status, 200, "login page must be available to start recovery");
  const startHtml = await start.text();
  const resetHref = [...startHtml.matchAll(/<a\b[^>]*href=(?:"([^"]*)"|'([^']*)')[^>]*>/gi)]
    .map((match) => decodeHtml(match[1] ?? match[2] ?? ""))
    .find((href) => href.includes("reset-credentials"));
  assert.ok(resetHref, "login page must provide a Forgot Password link");
  const resetPage = await request(new URL(resetHref, ISSUER), {}, "reset-request");
  assert.equal(resetPage.status, 200, "password-reset form must render");
  const resetForm = formDetails(await resetPage.text(), "kc-reset-password-form");
  resetForm.data.set("username", email);
  const resetSubmitted = await followRedirects(resetForm.action, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: resetForm.data,
  }, 12, "reset-request");
  assert.equal(resetSubmitted.response.status, 200, "password-reset request must return a generic confirmation page");

  const mail = await waitForResetMessage();
  const mailResponse = await fetch(`${MAILPIT_URL}/api/v1/message/${encodeURIComponent(mail.ID)}`, { signal: AbortSignal.timeout(5_000) });
  assert.equal(mailResponse.status, 200, "Mailpit must expose the exact synthetic reset message");
  const message = await mailResponse.json();
  const messageText = `${message.Text ?? ""}\n${message.HTML ?? ""}`;
  const resetTokenUrl = messageText.match(/https?:\/\/[^\s"'<>]+/i)?.[0]?.replaceAll("&amp;", "&");
  assert.ok(resetTokenUrl, "captured message must contain the one-time reset action URL");
  assert.ok(new URL(resetTokenUrl).pathname.includes("/login-actions/action-token"));

  const actionPage = await followRedirects(resetTokenUrl, {}, 8, "action-token");
  assert.equal(actionPage.response.status, 200, "one-time recovery link must open successfully");
  const updateForm = formDetails(await actionPage.response.text(), "kc-passwd-update-form");
  updateForm.data.set("password-new", replacementPassword);
  updateForm.data.set("password-confirm", replacementPassword);
  updateForm.data.set("login", "Save");
  const passwordUpdated = await followRedirects(updateForm.action, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: updateForm.data,
  }, 12, "action-token");
  assert.ok(
    passwordUpdated.response.status === 200 || (passwordUpdated.response.status >= 300 && passwordUpdated.response.status < 400),
    "Keycloak must accept the password-reset form",
  );
  const updatedPage = await passwordUpdated.response.text();
  const updateTitle = updatedPage.match(/<title>([^<]{0,80})<\/title>/i)?.[1]?.trim() || "none";
  const updateVisible = updatedPage
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(?:nbsp|amp|lt|gt|quot|#39);/gi, " ")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[email]")
    .replace(/\b[0-9a-f-]{24,}\b/gi, "[id]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180) || "none";
  resetOutcome = `HTTP ${passwordUpdated.response.status}; title=${updateTitle}; page=${updateVisible}`;
  assert.ok(!updatedPage.includes('id="kc-passwd-update-form"'), `password reset must leave the update form: ${resetOutcome}`);

  const credentials = JSON.parse(kcadm(["get", `users/${userId}/credentials`, "-r", realm]));
  const passwordCredential = credentials.find((credential) => credential.type === "password");
  assert.ok(passwordCredential, "reset must leave a password credential");
  const credentialData = JSON.parse(passwordCredential.credentialData);
  assert.equal(credentialData.algorithm, "argon2");
  assert.equal(String(credentialData.additionalParameters?.type), "id");
  assert.equal(String(credentialData.additionalParameters?.version), "1.3");
  const replacementAccepted = await passwordAccepted(replacementPassword, "new");
  const initialStillAccepted = await passwordAccepted(initialPassword, "old");
  assert.deepEqual(
    { replacementAccepted, initialStillAccepted },
    { replacementAccepted: true, initialStillAccepted: false },
    "recovery must replace the old password with the new password",
  );

  console.log(`PASS: local Keycloak self-service password recovery delivered to Mailpit, reset the synthetic password, preserved Argon2id v1.3, accepted the new password, and rejected the old password (${realm}); no external email was sent.`);
} finally {
  if (realmCreated) {
    kcadm(["delete", `realms/${realm}`]);
  }
  for (const id of capturedMessageIds) {
    await fetch(`${MAILPIT_URL}/api/v1/messages`, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ IDs: [id] }),
      signal: AbortSignal.timeout(5_000),
    }).catch(() => undefined);
  }
}
