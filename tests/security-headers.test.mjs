import assert from "node:assert/strict";
import test from "node:test";
import config from "../next.config.ts";
import { buildCsp, generateNonce } from "../src/lib/csp.ts";

test("global response headers protect transport and framing", async () => {
  const rules = await config.headers();
  const global = rules.find((rule) => rule.source === "/:path*");
  assert.ok(global);
  const headers = new Map(global.headers.map(({ key, value }) => [key.toLowerCase(), value]));
  assert.match(headers.get("strict-transport-security"), /max-age=\d+/);
  assert.equal(headers.get("x-content-type-options"), "nosniff");
  assert.equal(headers.get("x-frame-options"), "DENY");
  assert.match(headers.get("content-security-policy"), /frame-ancestors 'none'/);
  assert.ok(headers.get("referrer-policy"));
  assert.ok(headers.get("permissions-policy"));
});

test("production CSP uses a fresh nonce and keeps development relaxations disabled", () => {
  const nonce = generateNonce();
  assert.notEqual(nonce, generateNonce());
  const policy = buildCsp({ nonce, supabaseUrl: "https://example.supabase.co" });
  assert.ok(policy.includes(`'nonce-${nonce}'`));
  assert.match(policy, /frame-ancestors 'none'/);
  assert.match(policy, /object-src 'none'/);
  assert.match(policy, /wss:\/\/example\.supabase\.co/);
  assert.doesNotMatch(policy, /'unsafe-eval'/);
});
