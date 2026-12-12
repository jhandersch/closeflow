import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  getMaintenanceCsrfDiagnostic,
  isCrossSiteApiWrite,
} from "../src/lib/csrf.ts";

const base = { method: "POST", pathname: "/api/leads", origin: null, host: "www.closeflowapp.de", secFetchSite: null, hasAuthorizationHeader: false };

test("same-origin and header-less writes pass", () => {
  assert.equal(isCrossSiteApiWrite({ ...base, origin: "https://www.closeflowapp.de", secFetchSite: "same-origin" }), false);
  assert.equal(isCrossSiteApiWrite(base), false);
});

test("proxy compares the browser origin with the parsed request host", () => {
  const proxy = readFileSync("src/proxy.ts", "utf8");
  assert.match(proxy, /host:\s*request\.nextUrl\.host/);
  assert.doesNotMatch(proxy, /host:\s*request\.headers\.get\("x-forwarded-host"\)/);
});

test("cross-site writes are rejected", () => {
  assert.equal(isCrossSiteApiWrite({ ...base, secFetchSite: "cross-site" }), true);
  assert.equal(isCrossSiteApiWrite({ ...base, origin: "https://evil.example" }), true);
  assert.equal(isCrossSiteApiWrite({ ...base, origin: "not a url" }), true);
  assert.equal(isCrossSiteApiWrite({
    ...base,
    pathname: "/api/maintenance/access",
    origin: "https://evil.example",
    secFetchSite: "cross-site",
  }), true);
});

test("maintenance access trusts only the exact CloseFlow origins", () => {
  const maintenance = { ...base, pathname: "/api/maintenance/access" };
  assert.equal(isCrossSiteApiWrite({
    ...maintenance,
    origin: "https://www.closeflowapp.de",
    secFetchSite: "cross-site",
  }), false);
  assert.equal(isCrossSiteApiWrite({
    ...maintenance,
    origin: "https://closeflowapp.de",
    host: "www.closeflowapp.de",
    secFetchSite: "cross-site",
  }), false);
  assert.equal(isCrossSiteApiWrite({
    ...maintenance,
    origin: "https://evil.example",
    secFetchSite: "same-site",
  }), true);
  assert.equal(isCrossSiteApiWrite({ ...maintenance, origin: null }), true);
});

test("maintenance access permits same-site requests with missing Origin only for official hosts", () => {
  const maintenance = { ...base, pathname: "/api/maintenance/access", origin: null };
  assert.equal(isCrossSiteApiWrite({ ...maintenance, secFetchSite: "same-origin" }), false);
  assert.equal(isCrossSiteApiWrite({ ...maintenance, secFetchSite: "same-site" }), false);
  assert.equal(isCrossSiteApiWrite({ ...maintenance, secFetchSite: "cross-site" }), true);
  assert.equal(isCrossSiteApiWrite({ ...maintenance, host: "evil.example", secFetchSite: "same-site" }), true);
});

test("opaque null Origin is accepted only with same-origin metadata and an official host", () => {
  const maintenance = { ...base, pathname: "/api/maintenance/access", origin: "null" };
  assert.equal(isCrossSiteApiWrite({ ...maintenance, secFetchSite: "same-origin" }), false);
  assert.equal(isCrossSiteApiWrite({ ...maintenance, secFetchSite: "same-site" }), true);
  assert.equal(isCrossSiteApiWrite({ ...maintenance, secFetchSite: "cross-site" }), true);
  assert.equal(isCrossSiteApiWrite({ ...maintenance, host: "evil.example", secFetchSite: "same-origin" }), true);
  assert.equal(isCrossSiteApiWrite({ ...maintenance, origin: "not a url", secFetchSite: "same-origin" }), true);
});

test("maintenance CSRF diagnostics classify only the rejection reason", () => {
  const maintenance = { ...base, pathname: "/api/maintenance/access" };
  assert.equal(getMaintenanceCsrfDiagnostic({ ...maintenance, origin: null, secFetchSite: "cross-site" }), "maintenance-origin-missing");
  assert.equal(getMaintenanceCsrfDiagnostic({ ...maintenance, origin: "not an origin" }), "maintenance-origin-invalid");
  assert.equal(getMaintenanceCsrfDiagnostic({ ...maintenance, origin: "https://evil.example" }), "maintenance-origin-untrusted");
  assert.equal(getMaintenanceCsrfDiagnostic({ ...maintenance, origin: "https://www.closeflowapp.de" }), null);
});

test("reads, non-api paths, bearer calls, webhook and cron are not checked", () => {
  const evil = { ...base, origin: "https://evil.example", secFetchSite: "cross-site" };
  assert.equal(isCrossSiteApiWrite({ ...evil, method: "GET" }), false);
  assert.equal(isCrossSiteApiWrite({ ...evil, pathname: "/login" }), false);
  assert.equal(isCrossSiteApiWrite({ ...evil, hasAuthorizationHeader: true }), false);
  assert.equal(isCrossSiteApiWrite({ ...evil, pathname: "/api/stripe/webhook" }), false);
  assert.equal(isCrossSiteApiWrite({ ...evil, pathname: "/api/cron/alerts" }), false);
});
