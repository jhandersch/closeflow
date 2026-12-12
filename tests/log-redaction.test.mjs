import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { redactLogText, sanitizeErrorPath, sanitizeLogDetails } from "../src/lib/security/logRedaction.ts";

test("error text redacts credentials, bearer/JWT tokens, query secrets, and email addresses", () => {
  const jwt = `eyJ${"a".repeat(16)}.${"b".repeat(16)}.${"c".repeat(16)}`;
  const providerTokens = ["sb_secret_abcdefghijklmnop", "sk_live_abcdefghijklmnop1234", "ghp_abcdefghijklmnopqrstuvwxyz123456"];
  const raw = `Authorization: Bearer sk_live_example; refresh_token=refresh-secret private_key=private-secret https://app.invalid/callback?code=oauth-secret&email=jan@example.invalid ${jwt} ${providerTokens.join(" ")}`;
  const sanitized = redactLogText(raw);

  for (const secret of ["sk_live_example", "refresh-secret", "private-secret", "oauth-secret", "jan@example.invalid", jwt, ...providerTokens]) {
    assert.equal(sanitized.includes(secret), false);
  }
  assert.match(sanitized, /\[REDACTED\]/);
  assert.match(sanitized, /\[REDACTED_EMAIL\]/);
});

test("error paths omit external URLs, query strings, and fragments", () => {
  assert.equal(sanitizeErrorPath("/api/health?token=secret#fragment"), "/api/health");
  assert.equal(sanitizeErrorPath("https://app.invalid/path?secret=hidden"), "");
  assert.equal(sanitizeErrorPath("//external.invalid/path"), "");
});

test("untrusted control characters cannot split or forge runtime log records", () => {
  const sanitized = redactLogText("user input\r\nERROR forged\u2028next\tfield\u0000");

  assert.equal(sanitized, "user input\\u000d\\u000aERROR forged\\u2028next\\u0009field\\u0000");
  assert.equal(/[\r\n\u2028\u2029]/.test(sanitized), false);
});

test("details retain only bounded flat non-sensitive metadata", () => {
  const sanitized = sanitizeLogDetails({
    error: "token=hidden user jane@example.invalid",
    access_token: "must be dropped",
    status: 503,
    retryable: true,
    nested: { password: "must be dropped" },
    values: ["must be dropped"],
  });

  assert.deepEqual(sanitized, {
    error: "token=[REDACTED] user [REDACTED_EMAIL]",
    status: 503,
    retryable: true,
  });
});

test("AI API failure paths do not write raw provider or database errors to runtime logs", async () => {
  const paths = [
    "../src/app/api/activity-ai/route.ts",
    "../src/app/api/ai/chat/route.ts",
    "../src/app/api/ai/email-generator/route.ts",
    "../src/app/api/ai/meeting-prep/route.ts",
    "../src/app/api/ai-insight/route.ts",
    "../src/app/api/follow-up-ai/route.ts",
    "../src/app/api/lead-memory-ai/route.ts",
    "../src/app/api/leads/[id]/ai-analysis/route.ts",
    "../src/app/api/leads/[id]/follow-up-ai/route.ts",
    "../src/app/api/priority-ai/route.ts",
    "../src/app/api/priority-analysis/route.ts",
    "../src/app/api/revenue-forecast-ai/route.ts",
    "../src/app/api/sales-copilot/route.ts",
    "../src/app/api/stripe/webhook/route.ts",
  ];
  const sources = await Promise.all(paths.map((path) => readFile(new URL(path, import.meta.url), "utf8")));
  const rawErrorLog = /console\.(?:error|warn)\(\s*(?:(?:"[^"\n]*"|'[^'\n]*')\s*,\s*)?(?:error|azureError|leadError)\s*\)/;

  for (const [index, source] of sources.entries()) {
    assert.doesNotMatch(source, rawErrorLog, `${paths[index]} must not pass raw error objects to logs`);
  }
});
