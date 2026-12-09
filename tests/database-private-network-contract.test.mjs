import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

test('private database networking remains open until the application data path and provider prerequisites are addressed', async () => {
  const [register, evidence] = await Promise.all([
    readFile(join(root, 'docs', 'security-control-register.md'), 'utf8'),
    readFile(join(root, 'docs', 'database-private-network-evidence.md'), 'utf8'),
  ]);

  const row = register.split(/\r?\n/).find((line) => line.startsWith('| 02.06 |'));
  assert.ok(row, 'security register must include 02.06');
  assert.match(row, /\| Offen \|/);
  for (const requirement of [
    'Data API/Auth',
    'Free',
    'Hobby',
    'nur auf Team-/Enterprise-Tarifen',
    'weder Data API noch Auth',
    'Keine Provider-, Produktions-, Netzwerk- oder Tarifänderung',
  ]) {
    assert.ok(evidence.includes(requirement), `evidence must include ${requirement}`);
  }
});
