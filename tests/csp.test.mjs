import assert from "node:assert/strict";
import test from "node:test";
import { buildCsp, generateNonce } from "../src/lib/csp.ts";

test("script-src is nonce-based without unsafe-inline or unsafe-eval in production", () => {
  const csp = buildCsp({ nonce: "abc123", supabaseUrl: "https://proj.supabase.co" });
  const script = csp.split("; ").find((d) => d.startsWith("script-src"));
  assert.ok(script.includes("'nonce-abc123'"));
  assert.ok(script.includes("'strict-dynamic'"));
  assert.ok(!script.includes("unsafe-inline"));
  assert.ok(!script.includes("unsafe-eval"));
});

test("keeps framing, base and object restrictions and allows Supabase", () => {
  const csp = buildCsp({ nonce: "n", supabaseUrl: "https://proj.supabase.co/" });
  for (const d of ["frame-ancestors 'none'", "base-uri 'none'", "form-action 'self'", "object-src 'none'", "upgrade-insecure-requests"]) {
    assert.ok(csp.includes(d), d);
  }
  assert.ok(csp.includes("connect-src 'self' https://proj.supabase.co wss://proj.supabase.co"));
  assert.ok(csp.includes("https://*.hcaptcha.com"));
  assert.ok(csp.includes("style-src 'self' 'unsafe-inline' https://hcaptcha.com https://*.hcaptcha.com"));
  assert.ok(csp.includes("img-src 'self' data: blob:"));
  assert.ok(!csp.includes("img-src 'self' data: blob: https:"));
  assert.ok(csp.includes("frame-src 'self' https://hcaptcha.com https://*.hcaptcha.com"));
});

test("dev mode adds unsafe-eval only in dev", () => {
  assert.ok(buildCsp({ nonce: "n", isDev: true }).includes("'unsafe-eval'"));
  assert.ok(!buildCsp({ nonce: "n" }).includes("'unsafe-eval'"));
});

test("ignores an invalid Supabase URL and nonces are unique", () => {
  const csp = buildCsp({ nonce: "n", supabaseUrl: "not a url" });
  assert.ok(csp.includes("connect-src 'self' https://hcaptcha.com https://*.hcaptcha.com"));
  assert.ok(!csp.includes("https://not a url"));
  const first = generateNonce();
  const second = generateNonce();
  assert.notEqual(first, second);
  assert.equal(Buffer.from(first, "base64").byteLength, 16, "CSP nonce has 128 CSPRNG bits");
  assert.equal(Buffer.from(second, "base64").byteLength, 16, "CSP nonce has 128 CSPRNG bits");
});
