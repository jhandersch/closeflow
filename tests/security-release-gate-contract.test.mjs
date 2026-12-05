import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

test('release acceptance stays NO-GO while checklist controls remain open', async () => {
  const [register, plan, matrix, workflow, packageJson] = await Promise.all([
    readFile(join(root, 'docs', 'security-control-register.md'), 'utf8'),
    readFile(join(root, 'docs', 'security-release-plan.md'), 'utf8'),
    readFile(join(root, 'docs', 'release-acceptance-matrix.md'), 'utf8'),
    readFile(join(root, '.github', 'workflows', 'ci.yml'), 'utf8'),
    readFile(join(root, 'package.json'), 'utf8'),
  ]);

  const controlRows = register.split(/\r?\n/).filter((line) => /^\| \d{2}\.\d{2} \|/.test(line));
  assert.equal(controlRows.length, 182, 'the register must account for every checklist control');
  const unresolved = controlRows.filter((line) => /\| (?:Offen|Ungeprüft) \|/.test(line));
  assert.ok(unresolved.length > 0, 'external and operational gaps must not disappear from the register');
  for (const id of ['06.04', '06.16']) {
    const row = controlRows.find((line) => line.startsWith(`| ${id} |`));
    assert.ok(row, `the register must retain control ${id}`);
    assert.match(row, /\| Offen \|/, `${id} must remain open until reviews and production approval are enforced`);
  }
  assert.match(register, /required_approving_review_count: `?0/);
  assert.match(register, /bypass_mode: `?always/);

  assert.match(plan, /Release bleibt \*\*NO-GO\*\*/);
  assert.match(matrix, /Aktuelle Freigabe/);
  const currentAcceptance = matrix.split(/\r?\n## Update /, 1)[0];
  assert.match(
    currentAcceptance,
    /Bewerteter PR-Head: `[0-9a-f]{40}`/,
    'the current release decision must name a full commit SHA',
  );
  assert.match(matrix, /\*\*Releaseentscheidung: NO-GO\.\*\*/);
  for (const gate of ['Pentest', 'Restore', 'Datenschutz', 'Sicherheitsmigration']) {
    assert.ok(matrix.includes(gate), `the release matrix must retain the ${gate} gate`);
  }

  const scripts = JSON.parse(packageJson).scripts;
  assert.equal(
    scripts['test:security-release-gate-contract'],
    'node --test-isolation=none --test tests/security-release-gate-contract.test.mjs',
  );
  assert.match(workflow, /npm run test:security-release-gate-contract/);
});
