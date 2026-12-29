import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const suffix = randomBytes(5).toString("hex");
const network = `closeflow-p4-${suffix}`;
const postgres = `${network}-db`;
const auth = `${network}-auth`;
const postgresPassword = randomBytes(24).toString("hex");
const authDbPassword = randomBytes(24).toString("hex");
const jwtSecret = randomBytes(32).toString("hex");

function docker(args) {
  const result = spawnSync("docker", args, {
    encoding: "utf8",
    windowsHide: true,
    timeout: 30_000,
  });
  if (result.error || result.status !== 0) {
    throw new Error(`Docker operation failed (${args[0]}).`);
  }
  return result.stdout.trim();
}

async function waitFor(check, description, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if (await check()) return;
    } catch {
      // The service may still be starting.
    }
    await delay(500);
  }
  throw new Error(`Timed out waiting for ${description}.`);
}

try {
  docker(["network", "create", network]);

  docker([
    "run", "--detach", "--rm", "--name", postgres,
    "--network", network,
    "--health-cmd", "pg_isready -U postgres",
    "--health-interval", "1s",
    "--health-timeout", "3s",
    "--health-retries", "30",
    "--env", `POSTGRES_PASSWORD=${postgresPassword}`,
    "--env", "POSTGRES_DB=postgres",
    "postgres:17",
  ]);

  await waitFor(
    () => docker(["inspect", "--format", "{{.State.Health.Status}}", postgres]) === "healthy",
    "isolated PostgreSQL",
  );
  docker([
    "exec", postgres, "psql", "-U", "postgres", "-d", "postgres", "-c",
    `CREATE ROLE supabase_admin NOLOGIN CREATEROLE; CREATE ROLE supabase_auth_admin LOGIN PASSWORD '${authDbPassword}' CREATEROLE NOINHERIT; CREATE ROLE authenticator LOGIN PASSWORD '${randomBytes(24).toString("hex")}' NOINHERIT; CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; GRANT anon, authenticated, service_role TO authenticator; CREATE SCHEMA auth AUTHORIZATION supabase_admin; ALTER ROLE supabase_auth_admin SET search_path TO auth; GRANT ALL ON SCHEMA auth TO supabase_auth_admin; GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role; GRANT CREATE ON SCHEMA public TO supabase_auth_admin;`,
  ]);

  docker([
    "run", "--detach", "--name", auth,
    "--network", network,
    "--publish", "127.0.0.1::9999",
    "--env", "GOTRUE_API_HOST=0.0.0.0",
    "--env", "GOTRUE_API_PORT=9999",
    "--env", "API_EXTERNAL_URL=http://127.0.0.1:9999",
    "--env", "GOTRUE_DB_DRIVER=postgres",
    "--env", `GOTRUE_DB_DATABASE_URL=postgres://supabase_auth_admin:${authDbPassword}@${postgres}:5432/postgres?sslmode=disable`,
    "--env", "GOTRUE_DB_DB_NAMESPACE=auth",
    "--env", `GOTRUE_JWT_SECRET=${jwtSecret}`,
    "--env", "GOTRUE_JWT_AUD=authenticated",
    "--env", "GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated",
    "--env", "GOTRUE_JWT_EXP=3600",
    "--env", "GOTRUE_SITE_URL=http://127.0.0.1:3000",
    "--env", "GOTRUE_EXTERNAL_EMAIL_ENABLED=true",
    "--env", "GOTRUE_EXTERNAL_PHONE_ENABLED=false",
    "--env", "GOTRUE_MAILER_AUTOCONFIRM=true",
    "--env", "GOTRUE_DISABLE_SIGNUP=false",
    "--env", "GOTRUE_RATE_LIMIT_HEADER=X-Forwarded-For",
    "--env", "GOTRUE_RATE_LIMIT_TOKEN_REFRESH=150",
    "public.ecr.aws/supabase/gotrue:v2.199.0",
  ]);

  let publishedPorts;
  try {
    publishedPorts = docker(["port", auth, "9999/tcp"]);
  } catch (error) {
    const state = spawnSync("docker", ["inspect", "--format", "{{.State.Status}} {{.State.Error}}", auth], {
      encoding: "utf8",
      windowsHide: true,
    }).stdout?.trim();
    const logResult = spawnSync("docker", ["logs", "--tail", "20", auth], {
      encoding: "utf8",
      windowsHide: true,
    });
    const hints = `${logResult.stdout ?? ""}\n${logResult.stderr ?? ""}`
      .split(/\r?\n/)
      .filter((line) => /error|fatal|invalid|failed/i.test(line))
      .map((line) => line.replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "postgres://[redacted]").slice(-1_000))
      .slice(-5);
    console.error(`GoTrue container state: ${state || "unavailable"}`);
    if (hints.length) console.error(`GoTrue container log hints: ${hints.join(" | ")}`);
    throw error;
  }
  const portLine = publishedPorts
    .split(/\r?\n/)
    .find((line) => line.startsWith("127.0.0.1:"));
  assert.ok(portLine, "Auth API must bind to loopback only");
  const port = Number(portLine.slice(portLine.lastIndexOf(":") + 1));
  assert.ok(Number.isInteger(port) && port > 0);
  const authUrl = `http://127.0.0.1:${port}`;

  try {
    await waitFor(async () => {
      const response = await fetch(`${authUrl}/health`, { signal: AbortSignal.timeout(2_000) });
      return response.ok;
    }, "isolated GoTrue Auth API");
  } catch (error) {
    const state = spawnSync("docker", ["inspect", "--format", "{{.State.Status}} {{.State.Error}}", auth], {
      encoding: "utf8",
      windowsHide: true,
    }).stdout?.trim();
    const logResult = spawnSync("docker", ["logs", "--tail", "20", auth], {
      encoding: "utf8",
      windowsHide: true,
    });
    const hints = `${logResult.stdout ?? ""}\n${logResult.stderr ?? ""}`
      .split(/\r?\n/)
      .filter((line) => /error|fatal|invalid|failed/i.test(line))
      .map((line) => line.replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "postgres://[redacted]").slice(-1_000))
      .slice(-5);
    console.error(`GoTrue startup state: ${state || "unavailable"}`);
    if (hints.length) console.error(`GoTrue startup log hints: ${hints.join(" | ")}`);
    throw error;
  }

  const tokenUrl = `${authUrl}/token?grant_type=password`;
  const body = JSON.stringify({
    email: "rate-limit-probe@example.invalid",
    password: "deliberately-invalid-test-password",
  });
  const headers = {
    "content-type": "application/json",
    "x-forwarded-for": "198.51.100.42",
  };
  const statuses = [];
  let firstResponseBody = "";

  for (let attempt = 0; attempt < 40; attempt += 1) {
    const response = await fetch(tokenUrl, {
      method: "POST",
      headers,
      body,
      signal: AbortSignal.timeout(5_000),
    });
    statuses.push(response.status);
    const responseBody = await response.text();
    if (attempt === 0) firstResponseBody = responseBody;
    if (response.status === 429) break;
  }

  if (statuses.includes(500)) {
    const logResult = spawnSync("docker", ["logs", "--tail", "20", auth], {
      encoding: "utf8",
      windowsHide: true,
    });
    const hints = `${logResult.stdout ?? ""}\n${logResult.stderr ?? ""}`
      .split(/\r?\n/)
      .filter((line) => /level.*error|error.*schema|database error/i.test(line))
      .map((line) => line.replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "postgres://[redacted]").slice(-500))
      .slice(-5);
    if (hints.length) console.error(`GoTrue request log hints: ${hints.join(" | ")}`);
  }

  const limitedAt = statuses.indexOf(429);
  assert.notEqual(
    limitedAt,
    -1,
    `same client must be rate-limited with HTTP 429 (observed ${statuses.join(",")})`,
  );
  assert.ok(
    statuses.slice(0, limitedAt).some((status) => status === 400 || status === 401),
    `invalid credentials should be rejected before the bucket is exhausted (observed ${statuses.join(",")}; first body: ${firstResponseBody.slice(0, 300)})`,
  );

  const secondClientResponse = await fetch(tokenUrl, {
    method: "POST",
    headers: { ...headers, "x-forwarded-for": "198.51.100.43" },
    body,
    signal: AbortSignal.timeout(5_000),
  });
  await secondClientResponse.arrayBuffer();
  assert.equal(secondClientResponse.status, 400, "rate limit must be scoped to the forwarded client IP");

  console.log(`PASS: same client received HTTP 429 after ${limitedAt} rejected attempts.`);
  console.log("PASS: a separate client IP retained its independent bucket.");
  console.log("PASS: isolated Postgres and GoTrue were bound to a private Docker network and loopback port.");
} finally {
  spawnSync("docker", ["rm", "--force", postgres, auth], {
    encoding: "utf8",
    windowsHide: true,
    timeout: 30_000,
  });
  spawnSync("docker", ["network", "rm", network], {
    encoding: "utf8",
    windowsHide: true,
    timeout: 30_000,
  });
}
