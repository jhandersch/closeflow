import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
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

test('database test clients never disable TLS certificate validation', async () => {
  const entries = await readdir(join(root, 'tests'), { withFileTypes: true });
  const scripts = entries.filter((entry) => entry.isFile() && /\.(?:mjs|js|ts)$/.test(entry.name));
  for (const script of scripts) {
    const source = await readFile(join(root, 'tests', script.name), 'utf8');
    assert.doesNotMatch(
      source,
      /rejectUnauthorized\s*:\s*false/i,
      `${script.name} must not accept an untrusted database certificate`,
    );
  }
});
