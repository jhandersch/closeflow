import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { sanitizeConsoleArgument } from "../src/lib/security/logRedaction.ts";

const sourceRoot = fileURLToPath(new URL("../src/", import.meta.url));

async function sourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(file);
    return /\.(?:ts|tsx)$/.test(entry.name) ? [file] : [];
  }));
  return nested.flat();
}

test("console boundary redacts secrets and omits arbitrary CRM objects", () => {
  const secretText = "Bearer sk_live_123 jan@example.invalid";
  const safeText = sanitizeConsoleArgument(secretText);
  assert.equal(typeof safeText, "string");
  assert.equal(safeText.includes("sk_live_123"), false);
  assert.equal(safeText.includes("jan@example.invalid"), false);
  assert.equal(sanitizeConsoleArgument({ lead: "Customer Name", notes: "private" }), "[REDACTED_OBJECT]");
  assert.equal(sanitizeConsoleArgument(503), 503);
});

test("console boundary retains only redacted fields from Error instances", () => {
  const error = new Error("refresh_token=secret for jane@example.invalid");
  const safeError = sanitizeConsoleArgument(error);
  assert.equal(typeof safeError, "object");
  assert.equal(safeError.message.includes("secret"), false);
  assert.equal(safeError.message.includes("jane@example.invalid"), false);
  assert.deepEqual(Object.keys(safeError).sort(), ["message", "name", "stack"]);
});

test("application console calls cannot receive dynamic or object values directly", async () => {
  const files = await sourceFiles(sourceRoot);
  const violations = [];

  for (const file of files) {
    if (file === path.join(sourceRoot, "lib", "security", "safeLog.ts")) continue;
    const source = await readFile(file, "utf8");
    const scriptKind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, scriptKind);

    function visit(node) {
      if (
        ts.isCallExpression(node)
        && ts.isPropertyAccessExpression(node.expression)
        && ts.isIdentifier(node.expression.expression)
        && node.expression.expression.text === "console"
        && node.arguments.some((argument) => {
          if (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument)) return false;
          if (ts.isNumericLiteral(argument) || argument.kind === ts.SyntaxKind.TrueKeyword || argument.kind === ts.SyntaxKind.FalseKeyword) return false;
          return argument.kind !== ts.SyntaxKind.NullKeyword;
        })
      ) {
        const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
        violations.push(`${path.relative(sourceRoot, file)}:${line + 1}`);
      }
      ts.forEachChild(node, visit);
    }

    visit(sourceFile);
  }

  assert.deepEqual(violations, [], `Use safeLog for dynamic console data:\n${violations.join("\n")}`);

  const safeLogSource = await readFile(path.join(sourceRoot, "lib", "security", "safeLog.ts"), "utf8");
  assert.match(safeLogSource, /console\[level\]\(\.\.\.values\.map\(sanitizeConsoleArgument\)\)/);
});
