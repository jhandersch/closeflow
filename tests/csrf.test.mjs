import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { isCrossSiteApiWrite } from "../src/lib/csrf.ts";

const base = { method: "POST", pathname: "/api/leads", origin: null, expectedOrigin: "https://www.closeflowapp.de", secFetchSite: "same-origin", hasAuthorizationHeader: false };

test("same-origin writes pass when Origin or Fetch Metadata proves the browser origin", () => {
  assert.equal(isCrossSiteApiWrite({ ...base, origin: "https://www.closeflowapp.de", secFetchSite: "same-origin" }), false);
  assert.equal(isCrossSiteApiWrite({ ...base, origin: null, secFetchSite: "same-origin" }), false);
});

test("cross-site writes are rejected", () => {
  assert.equal(isCrossSiteApiWrite({ ...base, secFetchSite: "cross-site" }), true);
  assert.equal(isCrossSiteApiWrite({ ...base, origin: "https://evil.example" }), true);
  assert.equal(isCrossSiteApiWrite({ ...base, origin: "not a url" }), true);
});

test("every unsafe HTTP method rejects cross-site API requests", () => {
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    assert.equal(
      isCrossSiteApiWrite({ ...base, method, origin: "https://evil.example", secFetchSite: "same-origin" }),
      true,
      `${method} must reject a mismatched Origin even if Fetch Metadata is misleading`,
    );
    assert.equal(
      isCrossSiteApiWrite({ ...base, method, origin: "https://www.closeflowapp.de:444" }),
      true,
      `${method} must treat a different origin port as cross-site`,
    );
    assert.equal(
      isCrossSiteApiWrite({ ...base, method, origin: "http://www.closeflowapp.de", secFetchSite: null }),
      true,
      `${method} must treat a different scheme as cross-origin`,
    );
  }
});

test("cookie-authenticated writes fail closed without same-origin evidence", () => {
  assert.equal(isCrossSiteApiWrite({ ...base, origin: null, secFetchSite: null }), true);
  assert.equal(isCrossSiteApiWrite({ ...base, origin: null, secFetchSite: "same-site" }), true);
  assert.equal(isCrossSiteApiWrite({ ...base, origin: "https://evil.closeflowapp.de", secFetchSite: "same-site" }), true);
  assert.equal(isCrossSiteApiWrite({ ...base, origin: "null", secFetchSite: null }), true);
  assert.equal(isCrossSiteApiWrite({ ...base, origin: "https://www.closeflowapp.de", expectedOrigin: null }), true);
});

test("reads, non-api paths, bearer calls, webhook and cron are not checked", () => {
  const evil = { ...base, origin: "https://evil.example", secFetchSite: "cross-site" };
  assert.equal(isCrossSiteApiWrite({ ...evil, method: "GET" }), false);
  assert.equal(isCrossSiteApiWrite({ ...evil, pathname: "/login" }), false);
  assert.equal(isCrossSiteApiWrite({ ...evil, hasAuthorizationHeader: true }), false);
  assert.equal(isCrossSiteApiWrite({ ...evil, pathname: "/api/stripe/webhook" }), false);
  assert.equal(isCrossSiteApiWrite({ ...evil, pathname: "/api/stripe/webhook-shadow" }), true);
  assert.equal(isCrossSiteApiWrite({ ...evil, pathname: "/api/stripe/webhook/extra" }), true);
  assert.equal(isCrossSiteApiWrite({ ...evil, pathname: "/api/maintenance/access" }), true);
  assert.equal(
    isCrossSiteApiWrite({ ...base, pathname: "/api/maintenance/access", origin: "https://www.closeflowapp.de" }),
    false,
  );
  assert.equal(isCrossSiteApiWrite({ ...evil, pathname: "/api/cron/alerts" }), false);
  assert.equal(isCrossSiteApiWrite({ ...evil, pathname: "/api/cron-shadow/alerts" }), true);
  assert.equal(isCrossSiteApiWrite({ ...evil, pathname: "/api/cron" }), true);
});

test("the Next.js proxy applies the CSRF guard across the complete request surface", async () => {
  const proxy = await readFile(new URL("../src/proxy.ts", import.meta.url), "utf8");
  const csrfCheck = proxy.indexOf("isCrossSiteApiWrite({");
  const maintenanceHandling = proxy.indexOf("isMaintenanceEnabled(");

  assert.ok(csrfCheck >= 0, "proxy must invoke the CSRF policy");
  assert.ok(maintenanceHandling > csrfCheck, "CSRF must be checked before route/maintenance handling");
  assert.match(proxy, /matcher:\s*"\/:path\*"/, "the proxy matcher must cover every request path");
  assert.match(proxy, /hasAuthorizationHeader:\s*request\.headers\.has\("authorization"\)/);
  assert.match(proxy, /expectedOrigin:\s*request\.nextUrl\.origin/);
});
