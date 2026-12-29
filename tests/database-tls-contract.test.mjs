import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { verifiedPostgresTls } from "./lib/verified-postgres-tls.mjs";

test("remote Postgres clients require an explicit PEM CA and verification", () => {
  const directory = mkdtempSync(join(tmpdir(), "closeflow-tls-test-"));
  const file = join(directory, "ca.crt");
  try {
    assert.throws(() => verifiedPostgresTls(""), /CLOSEFLOW_DB_ROOT_CERT/);
    writeFileSync(file, "invalid certificate");
    assert.throws(() => verifiedPostgresTls(file), /PEM certificate/);
    const pem = "-----BEGIN CERTIFICATE-----\ntest fixture\n-----END CERTIFICATE-----";
    writeFileSync(file, pem);
    assert.deepEqual(verifiedPostgresTls(file), { ca: pem, rejectUnauthorized: true });
  } finally {
    try { unlinkSync(file); } catch (error) { if (error.code !== "ENOENT") throw error; }
    rmdirSync(directory);
  }
});
