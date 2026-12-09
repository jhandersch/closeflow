import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const sourceRoot = join(root, 'src');
const extensions = new Set(['.js', '.jsx', '.mjs', '.ts', '.tsx']);

async function sourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.isFile() && extensions.has(path.slice(path.lastIndexOf('.'))) ? [path] : [];
  }));
  return nested.flat();
}

test('database RPCs and the only dynamic SQL path keep identifiers and values separated', async () => {
  const files = await sourceFiles(sourceRoot);
  let rpcCount = 0;

  for (const file of files) {
    const source = await readFile(file, 'utf8');
    for (const match of source.matchAll(/\.rpc\s*\(/g)) {
      rpcCount += 1;
      const firstArgument = source.slice(match.index + match[0].length).trimStart()[0];
      assert.ok(['"', "'", '`'].includes(firstArgument), `${file.slice(root.length + 1)} must use a static RPC name`);
    }
  }

  assert.ok(rpcCount >= 10, 'the test must inspect the current RPC surface');

  const migration = await readFile(
    join(root, 'supabase', 'migrations', '20261017230000_delete_account_data_transactional.sql'),
    'utf8',
  );
  const dynamicStatements = [...migration.matchAll(/\bexecute\s+format\s*\(/gi)];
  assert.equal(dynamicStatements.length, 2, 'the account cleanup migration must retain its inventoried dynamic SQL scope');
  assert.match(migration, /foreach v_table in array array\['calendar_events', 'activities', 'tasks', 'leads'\] loop/i);
  assert.equal([...migration.matchAll(/%I/g)].length, 2, 'dynamic identifiers must use identifier quoting');
  assert.equal([...migration.matchAll(/\busing\s+/gi)].length, 2, 'dynamic statements must bind row values with USING');
  assert.doesNotMatch(migration, /execute\s+format\([^\n]*(?:p_user_id|v_shared\.)\s*\|\|/i);

  const localTest = await readFile(join(root, 'tests', 'local-delete-account-rpc.mjs'), 'utf8');
  assert.match(localTest, /injection-shaped UUID is rejected and leaves the target data intact/);
  assert.match(localTest, /invalid UUID input must be rejected before the function runs/);
});
