// Isolated GoTrue and Mailpit lifecycle test. No external mail or image pulls.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

if (process.env.CLOSEFLOW_LOCAL_AUTH_MAIL_TEST !== "1") throw new Error("Local test opt-in required.");
const id = randomUUID().replaceAll("-", "");
const network = `closeflow-mail-${id}`;
const names = { db: `${network}-db`, auth: `${network}-auth`, mail: `${network}-mail` };
const label = "closeflow.local-mail-test";
const dbPassword = randomBytes(24).toString("hex");
const authPassword = randomBytes(24).toString("hex");
const jwtSecret = randomBytes(32).toString("hex");
const email = `closeflow-mail-${id}@example.invalid`;
const initialPassword = `Cf_${randomUUID()}_R8!`;
const newPassword = `Cf_${randomUUID()}_R9!`;
const created = [];
let networkCreated = false;

function docker(args) {
  try {
    return execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 60000 }).trim();
  } catch { throw new Error(`Local Docker ${args[0]} failed.`); }
}
function start(name, alias, args) {
  // Record before launch so a partially created container can also be cleaned up.
  created.push(name);
  docker(["run", "--detach", "--pull=never", "--name", name, "--label", `${label}=${id}`,
    "--network", network, "--network-alias", alias, ...args]);
}
async function waitFor(check, description) {
  const end = Date.now() + 90000;
  while (Date.now() < end) {
    try { const result = await check(); if (result) return result; } catch {}
    await delay(500);
  }
  throw new Error(`Local ${description} did not become ready.`);
}
function loopbackUrl(name, port) {
  const binding = docker(["port", name, `${port}/tcp`]);
  if (!/^127\.0\.0\.1:\d+$/.test(binding)) throw new Error("Expected a loopback-only binding.");
  return `http://${binding}`;
}
async function request(base, path, method = "GET", body, token) {
  return fetch(new URL(path, base), { method, redirect: "manual", signal: AbortSignal.timeout(10000),
    headers: { ...(body ? { "content-type": "application/json" } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}) });
}
async function jsonOk(response, labelText) {
  if (!response.ok) throw new Error(`${labelText} returned HTTP ${response.status}.`);
  return response.json();
}
try {
  for (const image of ["postgres:17", "public.ecr.aws/supabase/gotrue:v2.199.0", "public.ecr.aws/supabase/mailpit:v1.31.3"]) {
    docker(["image", "inspect", image]);
  }
  docker(["network", "create", network]);
  networkCreated = true;
  start(names.db, "db", ["--tmpfs", "/var/lib/postgresql/data", "--env", `POSTGRES_PASSWORD=${dbPassword}`, "postgres:17"]);
  await waitFor(() => { docker(["exec", names.db, "pg_isready", "-U", "postgres"]); return true; }, "database");
  const init = `CREATE ROLE supabase_admin NOLOGIN CREATEROLE; CREATE ROLE supabase_auth_admin LOGIN PASSWORD '${authPassword}' CREATEROLE NOINHERIT; CREATE ROLE authenticator LOGIN PASSWORD '${randomBytes(24).toString("hex")}' NOINHERIT; CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; GRANT anon, authenticated, service_role TO authenticator; CREATE SCHEMA auth AUTHORIZATION supabase_admin; ALTER ROLE supabase_auth_admin SET search_path TO auth; GRANT ALL ON SCHEMA auth TO supabase_auth_admin; GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role; GRANT CREATE ON SCHEMA public TO supabase_auth_admin;`;
  docker(["exec", names.db, "psql", "-U", "postgres", "-d", "postgres", "-c", init]);
  start(names.mail, "mail", ["--publish", "127.0.0.1::8025", "public.ecr.aws/supabase/mailpit:v1.31.3"]);
  const mailUrl = loopbackUrl(names.mail, 8025);
  await waitFor(async () => (await fetch(`${mailUrl}/api/v1/info`)).ok, "mail inbox");
  start(names.auth, "auth", ["--publish", "127.0.0.1::9999",
    "--env", "GOTRUE_API_HOST=0.0.0.0", "--env", "GOTRUE_API_PORT=9999",
    "--env", "API_EXTERNAL_URL=http://127.0.0.1:9999", "--env", "GOTRUE_DB_DRIVER=postgres",
    "--env", `GOTRUE_DB_DATABASE_URL=postgres://supabase_auth_admin:${authPassword}@db:5432/postgres?sslmode=disable`,
    "--env", "GOTRUE_DB_DB_NAMESPACE=auth", "--env", `GOTRUE_JWT_SECRET=${jwtSecret}`,
    "--env", "GOTRUE_JWT_ADMIN_ROLES=service_role", "--env", "GOTRUE_JWT_AUD=authenticated",
    "--env", "GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated", "--env", "GOTRUE_JWT_EXP=3600",
    "--env", "GOTRUE_SITE_URL=http://127.0.0.1:3000", "--env", "GOTRUE_EXTERNAL_EMAIL_ENABLED=true",
    "--env", "GOTRUE_MAILER_AUTOCONFIRM=false", "--env", "GOTRUE_MAILER_OTP_EXP=600",
    "--env", "GOTRUE_SMTP_HOST=mail", "--env", "GOTRUE_SMTP_PORT=1025",
    "--env", "GOTRUE_SMTP_ADMIN_EMAIL=no-reply@example.invalid", "--env", "GOTRUE_RATE_LIMIT_EMAIL_SENT=1000",
    "public.ecr.aws/supabase/gotrue:v2.199.0"]);
  const authUrl = loopbackUrl(names.auth, 9999);
  await waitFor(async () => (await request(authUrl, "/health")).ok, "Auth");

  async function mailLink(type) {
    return waitFor(async () => {
      const listing = await jsonOk(await request(mailUrl, "/api/v1/messages?limit=100"), "mail listing");
      for (const item of listing.messages ?? []) {
        if (!(item.To ?? []).some(recipient => recipient.Address === email)) continue;
        const message = await jsonOk(await request(mailUrl, `/api/v1/message/${encodeURIComponent(item.ID)}`), "mail read");
        for (const match of `${message.Text ?? ""}\n${message.HTML ?? ""}`.matchAll(/https?:\/\/[^\s"'<>]+/g)) {
          const link = new URL(match[0].replaceAll("&amp;", "&"));
          if (link.pathname.endsWith("/verify") && link.searchParams.get("type") === type && link.searchParams.has("token")) {
            return `${link.pathname}${link.search}`;
          }
        }
      }
      return null;
    }, `${type} email`);
  }
  await jsonOk(await request(authUrl, "/signup", "POST", { email, password: initialPassword }), "signup");
  const confirmation = await request(authUrl, await mailLink("signup"));
  assert.ok([200, 302, 303].includes(confirmation.status), "email confirmation failed");
  const login = await jsonOk(await request(authUrl, "/token?grant_type=password", "POST", { email, password: initialPassword }), "sign in");
  assert.ok(login.access_token && login.refresh_token, "sign in session missing");
  const refreshed = await jsonOk(await request(authUrl, "/token?grant_type=refresh_token", "POST", { refresh_token: login.refresh_token }), "refresh");
  assert.ok(refreshed.access_token && refreshed.refresh_token && refreshed.refresh_token !== login.refresh_token, "rotation missing");
  const logout = await request(authUrl, "/logout?scope=global", "POST", undefined, refreshed.access_token);
  assert.ok(logout.ok, "global logout failed");
  await jsonOk(await request(authUrl, "/recover", "POST", { email }), "recovery request");
  const recovery = await request(authUrl, await mailLink("recovery"));
  assert.ok([302, 303].includes(recovery.status), "recovery verification failed");
  const location = new URL(recovery.headers.get("location"), authUrl);
  const recoveryToken = new URLSearchParams(location.hash.slice(1)).get("access_token");
  assert.ok(recoveryToken, "recovery session missing");
  await jsonOk(await request(authUrl, "/user", "PUT", { password: newPassword }, recoveryToken), "password update");
  const finalLogin = await jsonOk(await request(authUrl, "/token?grant_type=password", "POST", { email, password: newPassword }), "new sign in");
  assert.ok(finalLogin.access_token, "new session missing");
  console.log("PASS local email confirmation, refresh rotation, global logout, recovery delivery and password update");
} finally {
  for (const name of created.reverse()) {
    try {
      const owner = docker(["inspect", "--format", `{{ index .Config.Labels "${label}" }}`, name]);
      if (owner === id) docker(["rm", "--force", "--volumes", name]);
    } catch { console.warn("Local test container cleanup needs review."); }
  }
  if (networkCreated) {
    try { docker(["network", "rm", network]); } catch { console.warn("Local test network cleanup needs review."); }
  }
}
