// Verifies OWASP-minimum Argon2id parameters on a disposable local Keycloak.
// Requires Docker; creates no public endpoint beyond loopback and no persistent volume.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unlinkSync, writeFileSync } from "node:fs";

if (process.env.CLOSEFLOW_LOCAL_ARGON2ID_PARAMETER_TEST !== "1") {
  throw new Error("Set CLOSEFLOW_LOCAL_ARGON2ID_PARAMETER_TEST=1 to run this disposable local test.");
}

const CONTAINER = "closeflow-point3-argon2id-parameters";
const IMAGE = "quay.io/keycloak/keycloak:26.7.5";
const KCADM = "/opt/keycloak/bin/kcadm.sh";
const realm = `cfp3-params-${randomUUID().replaceAll("-", "").slice(0, 16)}`;
const email = `argon2id-parameters-${randomUUID().replaceAll("-", "")}@example.invalid`;
const password = `Cf-${randomBytes(24).toString("base64url")}!`;
const bootstrapPassword = randomBytes(32).toString("base64url");
const envFile = join(tmpdir(), `closeflow-keycloak-${randomUUID()}.env`);
let containerStarted = false;

function docker(args) {
  try {
    return execFileSync("docker", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 60_000,
    }).trim();
  } catch (error) {
    const safeDetails = String(error.stderr ?? "")
      .replace(/\b[A-Za-z0-9_-]{16,}\b/g, "[redacted]")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 300);
    throw new Error(`Local Argon2id parameter test container command failed (${args[0]}): ${safeDetails || "no safe diagnostic available"}`);
  }
}

function kcadm(args) {
  const command = `${KCADM} config credentials --server http://127.0.0.1:8080 --realm master --user cfadmin --password "$KC_BOOTSTRAP_ADMIN_PASSWORD" >/dev/null 2>&1 && exec ${KCADM} "$@"`;
  return docker(["exec", CONTAINER, "sh", "-lc", command, "sh", ...args]);
}

async function waitForKeycloak() {
  for (let attempt = 0; attempt < 240; attempt += 1) {
    try {
      docker(["exec", CONTAINER, "bash", "-lc", "timeout 2 bash -c '</dev/tcp/127.0.0.1/8080'"]);
      return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  const status = docker(["inspect", "--format", "{{.State.Status}} exit={{.State.ExitCode}}", CONTAINER]);
  const logs = docker(["logs", "--tail", "12", CONTAINER])
    .replaceAll(bootstrapPassword, "[redacted]")
    .replaceAll(password, "[redacted]")
    .replaceAll(email, "[redacted]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(-700);
  throw new Error(`Disposable loopback Keycloak did not become ready (container ${status}; logs: ${logs || "none"}).`);
}

function parameter(parameters, name) {
  const value = parameters?.[name];
  return Array.isArray(value) ? value[0] : value;
}

try {
  assert.equal(
    docker(["ps", "-a", "--filter", `name=^/${CONTAINER}$`, "--format", "{{.Names}}"]),
    "",
    "disposable test container name must be unused",
  );
  writeFileSync(envFile, `KC_BOOTSTRAP_ADMIN_USERNAME=cfadmin\nKC_BOOTSTRAP_ADMIN_PASSWORD=${bootstrapPassword}\n`, { mode: 0o600 });
  docker([
    "run", "--detach", "--name", CONTAINER,
    "--publish", "127.0.0.1:8082:8080",
    "--env-file", envFile,
    "--env", "KC_SPI_PASSWORD_HASHING__ARGON2__TYPE=id",
    "--env", "KC_SPI_PASSWORD_HASHING__ARGON2__VERSION=1.3",
    "--env", "KC_SPI_PASSWORD_HASHING__ARGON2__MEMORY=19456",
    "--env", "KC_SPI_PASSWORD_HASHING__ARGON2__ITERATIONS=2",
    "--env", "KC_SPI_PASSWORD_HASHING__ARGON2__PARALLELISM=1",
    IMAGE, "start-dev", "--http-port=8080", "--hostname-strict=false",
  ]);
  containerStarted = true;
  const bindings = JSON.parse(docker(["inspect", "--format", "{{json .HostConfig.PortBindings}}", CONTAINER]));
  assert.equal(bindings["8080/tcp"]?.[0]?.HostIp, "127.0.0.1", "temporary Keycloak must bind only to loopback");
  assert.equal(bindings["8080/tcp"]?.[0]?.HostPort, "8082");
  await waitForKeycloak();

  kcadm([
    "create", "realms",
    "-s", `realm=${realm}`,
    "-s", "enabled=true",
    "-s", "sslRequired=none",
    "-s", "passwordPolicy=hashAlgorithm(argon2) and length(15)",
  ]);
  kcadm([
    "create", "users", "-r", realm,
    "-s", `username=${email}`,
    "-s", `email=${email}`,
    "-s", "enabled=true",
    "-s", "emailVerified=true",
  ]);
  kcadm(["set-password", "-r", realm, "--username", email, "--new-password", password]);

  const user = JSON.parse(kcadm(["get", "users", "-r", realm, "-q", `username=${email}`]))[0];
  assert.ok(user?.id, "synthetic Keycloak user must be present");
  const credentials = JSON.parse(kcadm(["get", `users/${user.id}/credentials`, "-r", realm]));
  const passwordCredential = credentials.find((credential) => credential.type === "password");
  assert.ok(passwordCredential, "synthetic password credential must be present");
  const credentialData = JSON.parse(passwordCredential.credentialData);
  const parameters = credentialData.additionalParameters;

  assert.equal(credentialData.algorithm, "argon2");
  assert.equal(credentialData.hashIterations, 2);
  assert.equal(parameter(parameters, "memory"), "19456", "Argon2id memory must meet the OWASP 19 MiB minimum");
  assert.equal(parameter(parameters, "parallelism"), "1");
  assert.equal(parameter(parameters, "type"), "id");
  assert.equal(parameter(parameters, "version"), "1.3");
  assert.equal(parameter(parameters, "hashLength"), "32");

  console.log("PASS: disposable local Keycloak generated Argon2id v1.3 with OWASP-minimum parameters (19 MiB, t=2, p=1); no credential hash or secret was printed.");
} finally {
  try {
    if (containerStarted) docker(["rm", "--force", CONTAINER]);
  } finally {
    try { unlinkSync(envFile); } catch {}
  }
}
