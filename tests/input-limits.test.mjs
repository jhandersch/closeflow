import assert from "node:assert/strict";
import test from "node:test";

import { hasOversizedApiBody, isLimitedApiWrite, isOversizedApiRequest, readRequestBodyWithinLimit } from "../src/lib/inputLimits.ts";

test("rejects oversized write requests on regular API routes", () => {
  assert.equal(isOversizedApiRequest("POST", "/api/leads", String(2 * 1024 * 1024)), true);
  assert.equal(isOversizedApiRequest("PUT", "/api/activity", "1048577"), true);
});

test("allows normal sizes, reads, non-API paths and missing length", () => {
  assert.equal(isOversizedApiRequest("POST", "/api/leads", "2048"), false);
  assert.equal(isOversizedApiRequest("POST", "/api/leads", "1048576"), false);
  assert.equal(isOversizedApiRequest("GET", "/api/leads", "99999999"), false);
  assert.equal(isOversizedApiRequest("POST", "/login", "99999999"), false);
  assert.equal(isOversizedApiRequest("POST", "/api/leads", null), false);
  assert.equal(isOversizedApiRequest("POST", "/api/leads", "abc"), true);
});

test("enforces limits for chunked API writes and rejects invalid declared sizes", async () => {
  assert.equal(isLimitedApiWrite("PATCH", "/api/leads/123"), true);
  assert.equal(isLimitedApiWrite("GET", "/api/leads"), false);
  assert.equal(isLimitedApiWrite("POST", "/api/files"), false);
  assert.equal(isOversizedApiRequest("POST", "/api/leads", "invalid"), true);
  assert.equal(isOversizedApiRequest("POST", "/api/leads", "9007199254740992"), true);

  const withinLimit = new Request("https://example.test/api/leads", {
    method: "POST",
    body: new Uint8Array(1024 * 1024),
  });
  const oversized = new Request("https://example.test/api/leads", {
    method: "POST",
    body: new Uint8Array(1024 * 1024 + 1),
  });
  assert.equal(await hasOversizedApiBody(withinLimit), false);
  assert.equal(await hasOversizedApiBody(oversized), true);
});

test("exempts import, file, avatar and webhook routes", () => {
  for (const path of ["/api/leads/import", "/api/customers/import", "/api/files", "/api/profile/avatar", "/api/stripe/webhook"]) {
    assert.equal(isOversizedApiRequest("POST", path, String(4 * 1024 * 1024)), false, path);
  }
  assert.equal(isOversizedApiRequest("POST", "/api/leads/importer-evil", String(4 * 1024 * 1024)), true);
});

test("bounds upload request streams even when Content-Length is absent", async () => {
  const withinLimit = new Request("https://example.test/api/files", {
    method: "POST",
    body: new Uint8Array([1, 2, 3]),
  });
  assert.deepEqual(new Uint8Array(await readRequestBodyWithinLimit(withinLimit, 3)), new Uint8Array([1, 2, 3]));

  const oversized = new Request("https://example.test/api/files", {
    method: "POST",
    body: new Uint8Array([1, 2, 3, 4]),
  });
  assert.equal(await readRequestBodyWithinLimit(oversized, 3), null);
});

test("rejects declared oversized or malformed upload bodies before reading them", async () => {
  const oversized = new Request("https://example.test/api/files", {
    method: "POST",
    headers: { "content-length": "4" },
    body: new Uint8Array([1]),
  });
  assert.equal(await readRequestBodyWithinLimit(oversized, 3), null);
});
