import assert from "node:assert/strict";
import test from "node:test";

import {
  hasBypass,
  isAllowedDuringMaintenance,
  isMaintenanceEnabled,
  bypassToken,
  MAINTENANCE_SESSION_TTL_SECONDS,
  MAINTENANCE_HEADERS,
  maintenanceHtml,
  maintenanceRateLimitKey,
  verifyMaintenancePassword,
} from "../src/lib/maintenance.ts";
import { readFile } from "node:fs/promises";
import { POST as submitMaintenanceAccess } from "../src/app/api/maintenance/access/route.ts";

const secret = "a-long-enough-secret-for-testing-1234";

async function submitCode(password, { ip = "203.0.113.50", contentType = "application/x-www-form-urlencoded", maintenance = "on", configuredSecret = secret } = {}) {
  const previous = {
    NODE_ENV: process.env.NODE_ENV,
    MAINTENANCE_MODE: process.env.MAINTENANCE_MODE,
    MAINTENANCE_BYPASS_SECRET: process.env.MAINTENANCE_BYPASS_SECRET,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };
  process.env.NODE_ENV = "test";
  process.env.MAINTENANCE_MODE = maintenance;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.test.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
  if (configuredSecret === undefined) delete process.env.MAINTENANCE_BYPASS_SECRET;
  else process.env.MAINTENANCE_BYPASS_SECRET = configuredSecret;
  try {
    return await submitMaintenanceAccess(new Request("http://localhost:3000/api/maintenance/access", {
      method: "POST",
      headers: {
        "content-type": contentType,
        "x-forwarded-for": ip,
      },
      body: password,
    }));
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("maintenance flag parsing", () => {
  assert.equal(isMaintenanceEnabled("on"), true);
  assert.equal(isMaintenanceEnabled("1"), true);
  assert.equal(isMaintenanceEnabled("off"), false);
  assert.equal(isMaintenanceEnabled(undefined), false);
});

test("only monitoring, cron, webhook and the exact access endpoint stay open", () => {
  for (const path of ["/api/health", "/api/stripe/webhook", "/api/cron/automations", "/api/maintenance/access"]) {
    assert.equal(isAllowedDuringMaintenance(path), true, path);
  }
  for (const path of ["/", "/login", "/dashboard", "/api/leads", "/api/integrations/google/callback", "/api/maintenance/access/other"]) {
    assert.equal(isAllowedDuringMaintenance(path), false, path);
  }
});

test("password verification is fixed-time compared and fails closed", async () => {
  assert.equal(await verifyMaintenancePassword(secret, secret), true);
  assert.equal(await verifyMaintenancePassword("wrong-password", secret), false);
  assert.equal(await verifyMaintenancePassword("x".repeat(1025), secret), false);
  assert.equal(await verifyMaintenancePassword(secret, "short"), false);
  assert.equal(await verifyMaintenancePassword(secret, undefined), false);
});

test("bypass cookie is signed, expires after 30 minutes and rejects tampering", async () => {
  const nowSeconds = 1_800_000_000;
  const token = await bypassToken(secret, nowSeconds);
  assert.equal(await hasBypass({ cookie: token }, secret, nowSeconds), true);
  assert.equal(
    await hasBypass({ cookie: token }, secret, nowSeconds + MAINTENANCE_SESSION_TTL_SECONDS),
    false,
  );
  const [expiresAt, signature] = token.split(".");
  assert.equal(await hasBypass({ cookie: `${Number(expiresAt) + 1}.${signature}` }, secret, nowSeconds), false);
  assert.equal(await hasBypass({ cookie: "x" }, secret, nowSeconds), false);
  assert.equal(await hasBypass({ cookie: token }, "short", nowSeconds), false);
  assert.equal(await hasBypass({ cookie: token }, undefined, nowSeconds), false);
  assert.equal(await hasBypass({ cookie: null, header: secret }, secret, nowSeconds), false);
});

test("maintenance rate-limit identifiers are keyed and do not store the raw IP", async () => {
  const key = await maintenanceRateLimitKey("203.0.113.10", secret);
  assert.match(key, /^maintenance:access:[0-9a-f]{64}$/);
  assert.doesNotMatch(key, /203\.0\.113\.10/);
  assert.notEqual(await maintenanceRateLimitKey("203.0.113.10", `${secret}-rotated`), key);
});

test("maintenance screen posts only a password field to the access endpoint", () => {
  const html = maintenanceHtml();
  assert.match(html, /<form method="post" action="\/api\/maintenance\/access">/);
  assert.match(html, /name="password" type="password" autocomplete="current-password"/);
  assert.match(html, /Zum Login/);
  assert.doesNotMatch(html, /MAINTENANCE_BYPASS_SECRET|x-maintenance-bypass/);
  assert.match(maintenanceHtml(true), /role="alert"/);
  assert.match(MAINTENANCE_HEADERS["Content-Security-Policy"], /form-action 'self'/);
  assert.equal(MAINTENANCE_HEADERS["Cache-Control"], "no-store");
});

test("access endpoint rate-limits, bounds input and issues a short-lived protected cookie", async () => {
  const [route, proxy] = await Promise.all([
    readFile(new URL("../src/app/api/maintenance/access/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../src/proxy.ts", import.meta.url), "utf8"),
  ]);
  assert.match(route, /maintenanceRateLimitKey\(getClientIp\(request\), secret\)/);
  assert.match(route, /check_rate_limit/);
  assert.match(route, /readFormBody\(request\)/);
  assert.match(route, /verifyMaintenancePassword\(fields\[0\]\[1\], secret\)/);
  assert.match(route, /NextResponse\.redirect\(new URL\("\/login", request\.url\), 303\)/);
  assert.match(route, /httpOnly:\s*true/);
  assert.match(route, /sameSite:\s*"lax"/);
  assert.match(route, /maxAge:\s*MAINTENANCE_SESSION_TTL_SECONDS/);
  assert.match(route, /secure:\s*process\.env\.NODE_ENV === "production"/);
  assert.match(proxy, /cookie:\s*request\.cookies\.get\(BYPASS_COOKIE\)\?\.value/);
  assert.doesNotMatch(proxy, /BYPASS_HEADER|x-maintenance-bypass/);
  assert.match(proxy, /headers:\s*MAINTENANCE_HEADERS/);
  assert.match(proxy, /headers:\s*\{\s*"Content-Type": "text\/html; charset=utf-8", \.\.\.MAINTENANCE_HEADERS\s*\}/);
});

test("the live route fails closed when disabled or unconfigured", async () => {
  const disabled = await submitCode(`password=${encodeURIComponent(secret)}`, { maintenance: "off", ip: "203.0.113.51" });
  assert.equal(disabled.status, 404);
  const unconfigured = await submitCode(`password=${encodeURIComponent(secret)}`, { configuredSecret: "", ip: "203.0.113.52" });
  assert.equal(unconfigured.status, 503);
  assert.equal(unconfigured.headers.get("cache-control"), "no-store");
});

test("the live route rejects incorrect, malformed and duplicate credentials", async () => {
  const wrong = await submitCode("password=not-the-secret", { ip: "203.0.113.53" });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.headers.get("set-cookie"), null);

  const wrongType = await submitCode(`password=${encodeURIComponent(secret)}`, {
    ip: "203.0.113.54",
    contentType: "application/json",
  });
  assert.equal(wrongType.status, 415);

  const duplicate = await submitCode(`password=${encodeURIComponent(secret)}&password=second`, { ip: "203.0.113.55" });
  assert.equal(duplicate.status, 400);

  const oversized = await submitCode(`password=${"x".repeat(2050)}`, { ip: "203.0.113.59" });
  assert.equal(oversized.status, 413);
});

test("the live route accepts the correct code and sets an HttpOnly, SameSite cookie", async () => {
  const response = await submitCode(`password=${encodeURIComponent(secret)}`, { ip: "203.0.113.56" });
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), "http://localhost:3000/login");
  const cookie = response.headers.get("set-cookie") ?? "";
  assert.match(cookie, /^closeflow_maintenance_access=/);
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);
  assert.match(cookie, /Path=\//i);
  assert.match(cookie, /Max-Age=1800/i);
  assert.doesNotMatch(cookie, /Secure/i, "local test cookies use the development cookie policy");
});

test("the live route enforces the five-attempt shared rate-limit threshold", async () => {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await submitCode("password=wrong", { ip: "203.0.113.57" });
    assert.equal(response.status, 401, `attempt ${attempt + 1}`);
  }
  const blocked = await submitCode("password=wrong", { ip: "203.0.113.57" });
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get("retry-after")) > 0);
});

test("the live route fails closed when the shared limiter is unavailable", async () => {
  globalThis.__maintenanceRateLimitError = true;
  try {
    const response = await submitCode(`password=${encodeURIComponent(secret)}`, { ip: "203.0.113.58" });
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("set-cookie"), null);
    assert.equal(response.headers.get("retry-after"), "60");
  } finally {
    delete globalThis.__maintenanceRateLimitError;
  }
});

test("admin Supabase credentials are checked when the client is used, not at build import time", async () => {
  const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const previousServiceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    const { createAdminClient } = await import(`../src/lib/supabase/admin.ts?test=${Date.now()}`);
    assert.throws(() => createAdminClient(), /Missing NEXT_PUBLIC_SUPABASE_URL/);
  } finally {
    if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousServiceRole === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = previousServiceRole;
  }
});

test("email provider credentials are checked when sending, not at build import time", async () => {
  const previous = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  try {
    const email = await import(`../src/lib/email.ts?test=${Date.now()}`);
    await assert.rejects(
      email.sendWorkspaceInviteEmail({ to: "test@example.invalid", inviteUrl: "https://example.invalid/invite" }),
      /RESEND_API_KEY is missing/,
    );
  } finally {
    if (previous === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previous;
  }
});
