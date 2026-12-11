import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const sourceRoot = join(root, 'src');
const sourceExtensions = new Set(['.js', '.jsx', '.mjs', '.ts', '.tsx']);

async function sourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.isFile() && sourceExtensions.has(path.slice(path.lastIndexOf('.'))) ? [path] : [];
  }));
  return nested.flat();
}

test('database account separation documents the live limitation and prevents direct database credentials in app source', async () => {
  const [files, register, evidence] = await Promise.all([
    sourceFiles(sourceRoot),
    readFile(join(root, 'docs', 'security-control-register.md'), 'utf8'),
    readFile(join(root, 'docs', 'database-account-separation-evidence.md'), 'utf8'),
  ]);
  const adminClientSource = await readFile(join(sourceRoot, 'lib', 'supabase', 'admin.ts'), 'utf8');

  const directDatabasePatterns = [
    /postgres(?:ql)?:\/\//i,
    /\b(?:SUPABASE_DB_URL|DATABASE_URL)\b/,
    /from\s*["']pg["']/i,
    /require\s*\(\s*["']pg["']\s*\)/i,
    /new\s+Pool\s*\(/,
  ];

  for (const file of files) {
    const source = await readFile(file, 'utf8');
    for (const pattern of directDatabasePatterns) {
      assert.doesNotMatch(source, pattern, `${file.slice(root.length + 1)} must not introduce direct database access`);
    }
    assert.doesNotMatch(source, /NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY/);
  }

  const row = register.split(/\r?\n/).find((line) => line.startsWith('| 02.04 |'));
  assert.ok(row, 'security register must include 02.04');
  assert.match(row, /\| Teilweise \|/);
  assert.match(adminClientSource, /import\s+["']server-only["']/,
    'the service-role client factory must be restricted to the Next.js server graph');
  assert.match(row, /BYPASSRLS/);
  for (const evidenceItem of ['ACTIVE_HEALTHY', 'authenticator', 'service_role', 'keinen separaten', 'MFA']) {
    assert.ok(evidence.includes(evidenceItem), `evidence must preserve ${evidenceItem}`);
  }
});
