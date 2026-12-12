import assert from "node:assert/strict";
import test from "node:test";
import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("../src/app/api/", import.meta.url));
const nextConfigPath = fileURLToPath(new URL("../next.config.ts", import.meta.url));
const publicMethodGuards = new Map([
  ["health/route.ts:GET", /checkRateLimit/],
  ["feedback/route.ts:POST", /verifyFeedbackToken/],
  ["stripe/webhook/route.ts:POST", /stripe-signature[\s\S]*constructEvent/],
  ["cron/alerts/route.ts:GET", /isAuthorized/],
  ["cron/automations/route.ts:GET", /isAuthorized/],
  ["cron/notifications/route.ts:GET", /isAuthorized/],
]);
const methods = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);
const authGuard = /getRouteUser|auth\.getUser|requireAiWorkspaceQuota|isAuthorized\s*\(|verifyFeedbackToken|constructEvent\s*\(|withWorkspaceImportLock\s*\(/;

async function findRoutes(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const routes = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) routes.push(...await findRoutes(path));
    else if (entry.name === "route.ts") routes.push(path);
  }
  return routes;
}

test("API route surface has an explicit authentication marker", async () => {
  const routes = await findRoutes(root);
  const importLock = await readFile(new URL("../src/lib/import-lock.ts", import.meta.url), "utf8");
  const unaudited = [];
  const missingMethods = [];
  let methodCount = 0;
  for (const route of routes) {
    const source = await readFile(route, "utf8");
    const routeName = relative(root, route).replaceAll("\\", "/");
    const sourceFile = ts.createSourceFile(route, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const exportedMethods = [];
    for (const statement of sourceFile.statements) {
      const isExported = statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword);
      if (!isExported) continue;
      if (ts.isFunctionDeclaration(statement) && statement.name && methods.has(statement.name.text)) {
        exportedMethods.push([statement.name.text, statement]);
      } else if (ts.isVariableStatement(statement)) {
        for (const declaration of statement.declarationList.declarations) {
          if (ts.isIdentifier(declaration.name) && methods.has(declaration.name.text) && declaration.initializer) {
            exportedMethods.push([declaration.name.text, declaration.initializer]);
          }
        }
      }
    }
    if (exportedMethods.length === 0) missingMethods.push(routeName);
    for (const [method, node] of exportedMethods) {
      methodCount += 1;
      const handler = node.getText(sourceFile);
      const key = `${routeName}:${method}`;
      const expectedGuard = publicMethodGuards.get(key);
      if (!(expectedGuard ?? authGuard).test(handler)) unaudited.push(key);
    }
  }
  assert.ok(methodCount > 0, "the route scan must inspect exported HTTP handlers");
  assert.deepEqual(missingMethods, [], `Every route file must expose a discovered HTTP handler:\n${missingMethods.join("\n")}`);
  assert.deepEqual(unaudited, [], `Every HTTP method must apply its own auth or explicit public guard:\n${unaudited.join("\n")}`);
  assert.match(importLock, /getRouteUser\(request\)/);
  assert.match(importLock, /loadWorkspaceForUser\(supabase, user\.id\)/);
  assert.match(importLock, /status:\s*401/);
  assert.match(importLock, /status:\s*403/);
});

test("API responses are explicitly excluded from shared and browser caches", async () => {
  const config = await readFile(nextConfigPath, "utf8");
  assert.match(config, /source:\s*"\/api\/:path\*"/);
  assert.match(config, /key:\s*"Cache-Control",\s*value:\s*"private, no-store"/);
});

test("API responses use a non-executable CSP instead of the partial page baseline", async () => {
  const config = await readFile(nextConfigPath, "utf8");
  assert.match(config, /const apiContentSecurityPolicy = \[/);
  for (const directive of [
    "default-src 'none'",
    "connect-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    "script-src 'none'",
    "style-src 'none'",
    "worker-src 'none'",
  ]) {
    assert.ok(config.includes(`\"${directive}\"`), `API CSP must include ${directive}`);
  }
  assert.match(
    config,
    /source:\s*"\/api\/:path\*",\s*headers:\s*\[[\s\S]*?key:\s*"Content-Security-Policy",\s*value:\s*apiContentSecurityPolicy/,
  );
});
