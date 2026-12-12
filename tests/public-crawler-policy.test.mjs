import assert from "node:assert/strict";
import test from "node:test";

import robots from "../src/app/robots.ts";
import sitemap from "../src/app/sitemap.ts";

test("robots blocks app, auth, feedback-token, and API routes from indexing", () => {
  const policy = robots();
  assert.equal(policy.rules.userAgent, "*");
  assert.equal(policy.rules.allow, "/");

  for (const route of [
    "/api/",
    "/auth/",
    "/login",
    "/onboarding",
    "/mfa-setup",
    "/feedback/",
    "/admin",
    "/dashboard",
    "/leads",
    "/settings",
  ]) {
    assert.ok(policy.rules.disallow.includes(route), `${route} is excluded from crawlers`);
  }

  assert.equal(policy.sitemap, "https://closeflowapp.de/sitemap.xml");
});

test("sitemap contains only the explicit public marketing and legal pages", () => {
  const entries = sitemap();
  const paths = entries.map(({ url }) => new URL(url).pathname);

  assert.deepEqual(paths, ["/", "/pricing", "/agb", "/datenschutz", "/impressum", "/cookies"]);
  for (const { url } of entries) {
    assert.equal(new URL(url).origin, "https://closeflowapp.de");
    assert.equal(new URL(url).search, "");
    assert.equal(new URL(url).hash, "");
  }
});
