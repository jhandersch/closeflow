import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { getCustomerRouteId } from "../src/lib/customerRouteParam.ts";

test("preserves already-decoded customer route segments without decoding twice", () => {
  assert.equal(getCustomerRouteId("Acme 100% GmbH"), "Acme 100% GmbH");
  assert.equal(getCustomerRouteId("customer%2Fsegment"), "customer%2Fsegment");
  assert.equal(getCustomerRouteId(undefined), "");
  assert.equal(getCustomerRouteId(["Acme"]), "");
});

test("customer detail uses the route value directly through the safe normalizer", async () => {
  const source = await readFile(
    new URL("../src/app/(dashboard)/customers/[id]/page.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /getCustomerRouteId\(params\?\.id\)/);
  assert.doesNotMatch(source, /decodeURIComponent\(params\.id\)/);
});
