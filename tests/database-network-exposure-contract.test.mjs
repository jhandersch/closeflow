import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

test('database network exposure remains an explicit open release control while all source IPs are allowed', async () => {
  const [register, evidence] = await Promise.all([
    readFile(join(root, 'docs', 'security-control-register.md'), 'utf8'),
    readFile(join(root, 'docs', 'database-network-exposure-evidence.md'), 'utf8'),
  ]);

  const row = register.split(/\r?\n/).find((line) => line.startsWith('| 02.05 |'));
  assert.ok(row, 'security register must include 02.05');
  assert.match(row, /\| Offen \|/);
  for (const evidenceItem of [
    'Your database can be accessed by all IP addresses',
    '5432',
    '6543',
    'keine Restriktion angewandt',
    'Wiederherstellungs-/Administrationspfad',
    'Network Restrictions',
  ]) {
    assert.ok(evidence.includes(evidenceItem), `evidence must include ${evidenceItem}`);
  }
});
