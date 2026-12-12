import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { getTrustedAppOrigin } from "../src/lib/appUrl.ts";

test("production internal requests use only the configured HTTPS site origin", () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  try {
    process.env.NODE_ENV = "production";
    process.env.NEXT_PUBLIC_SITE_URL = "https://closeflow.example/";
    assert.equal(getTrustedAppOrigin(), "https://closeflow.example");

    for (const invalid of [
      "",
      "http://closeflow.example",
      "https://localhost",
      "https://127.0.0.1",
      "https://user:password@closeflow.example",
      "https://closeflow.example/path",
      "https://closeflow.example/?next=internal",
      "https://closeflow.example/#fragment",
      "not a URL",
    ]) {
      process.env.NEXT_PUBLIC_SITE_URL = invalid;
      assert.throws(() => getTrustedAppOrigin(), undefined, invalid || "missing URL must fail closed");
    }
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = previousSiteUrl;
  }
});

test("development without a configured public origin stays on loopback", () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  try {
    process.env.NODE_ENV = "development";
    delete process.env.NEXT_PUBLIC_SITE_URL;
    assert.equal(getTrustedAppOrigin(), "http://localhost:3000");
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = previousSiteUrl;
  }
});

test("onboarding demo seeding never derives its outbound target from the request Host", async () => {
  const source = await readFile(new URL("../src/app/api/onboarding/route.ts", import.meta.url), "utf8");
  assert.match(source, /new URL\("\/api\/demo\/seed", getTrustedAppOrigin\(\)\)/);
  assert.doesNotMatch(source, /new URL\(request\.url\)\.origin/);
  assert.match(source, /Authorization:\s*authorization/);
});
