import assert from "node:assert/strict";

const base = new URL(process.env.CLOSEFLOW_SMOKE_URL ?? "http://127.0.0.1:3199");
if (base.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(base.hostname) ||
    base.username || base.password || base.search || base.hash || base.pathname !== "/") {
  throw new Error("CLOSEFLOW_SMOKE_URL must be a plain local HTTP origin.");
}

const nonces = [];
for (let i = 0; i < 2; i++) {
  const response = await fetch(new URL("/login", base), { redirect: "manual" });
  try {
    assert.equal(response.status, 200);
    for (const header of ["strict-transport-security", "x-frame-options", "x-content-type-options",
      "referrer-policy", "permissions-policy"]) {
      assert.ok(response.headers.get(header), `Missing ${header}`);
    }
    assert.equal(response.headers.get("x-frame-options"), "DENY");
    const policy = response.headers.get("content-security-policy") ?? "";
    const nonce = policy.match(/'nonce-([^']+)'/)?.[1];
    assert.ok(nonce, "Missing CSP nonce");
    assert.ok(policy.includes("frame-ancestors 'none'"));
    assert.ok(!policy.includes("'unsafe-eval'"));
    nonces.push(nonce);
  } finally {
    await response.body?.cancel();
  }
}
assert.notEqual(nonces[0], nonces[1], "CSP nonce must change between requests");
console.log("PASS local login response headers and CSP nonces");
