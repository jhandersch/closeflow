import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

async function listSourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return listSourceFiles(path);
    if (entry.isFile() && /\.(?:[cm]?[jt]sx?)$/.test(entry.name)) return [path];
    return [];
  }));
  return nested.flat();
}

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

test('ASVS level 2 inventory is complete and its published totals match the CSV', async () => {
  const [csv, crosswalk, register] = await Promise.all([
    readFile(join(root, 'docs', 'asvs-5-l2-requirements.csv'), 'utf8'),
    readFile(join(root, 'docs', 'asvs-5-l2-crosswalk.md'), 'utf8'),
    readFile(join(root, 'docs', 'security-control-register.md'), 'utf8'),
  ]);

  const parseCsvRow = (line) => {
    const fields = [];
    let field = '';
    let quoted = false;
    for (let index = 0; index < line.length; index += 1) {
      const character = line[index];
      if (character === '"' && quoted && line[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = !quoted;
      } else if (character === ',' && !quoted) {
        fields.push(field);
        field = '';
      } else {
        field += character;
      }
    }
    fields.push(field);
    assert.equal(quoted, false, 'CSV row must close every quoted field');
    return fields;
  };

  const rows = csv.trim().split(/\r?\n/).slice(1).map(parseCsvRow);
  assert.equal(rows.length, 253);
  const ids = rows.map((row) => row[1]);
  assert.equal(new Set(ids).size, 253, 'ASVS requirement IDs must be unique');
  assert.ok(ids.every((id) => /^V(?:[1-9]|1[0-7])\.\d+\.\d+$/.test(id)));

  const counts = rows.reduce((result, row) => {
    result[row[7]] = (result[row[7]] ?? 0) + 1;
    return result;
  }, {});
  assert.deepEqual(counts, { 'N/A': 52, Partial: 185, Open: 16 });
  assert.match(crosswalk, /52 begründet N\/A, 185 Partial, 16 Open und keine mehr ungeprüft/);
  const asvsControl = register.split(/\r?\n/).find((line) => line.startsWith('| 03.01 |'));
  assert.ok(asvsControl);
  assert.match(asvsControl, /52 begründet N\/A, 185 Partial, 16 Open, 0 Unreviewed/);
});

test('raw HTML sinks stay limited to the static, non-interpolated theme bootstrap', async () => {
  const files = await listSourceFiles(join(root, 'src'));
  const source = (await Promise.all(files.map((file) => readFile(file, 'utf8'))).then((contents) => contents.join('\n')));
  const rawHtmlSinks = source.match(/dangerouslySetInnerHTML|\.innerHTML\s*=|\.outerHTML\s*=|document\.write\s*\(/g) ?? [];

  assert.equal(rawHtmlSinks.length, 1, 'new raw HTML/DOM sinks require an explicit security review');
  assert.deepEqual(rawHtmlSinks, ['dangerouslySetInnerHTML']);

  const [layout, searchRoute] = await Promise.all([
    readFile(join(root, 'src', 'app', 'layout.tsx'), 'utf8'),
    readFile(join(root, 'src', 'app', 'api', 'search', 'route.ts'), 'utf8'),
  ]);
  const inlineScript = layout.match(/dangerouslySetInnerHTML\s*=\s*\{\{\s*__html:\s*`([\s\S]*?)`,\s*\}\}/)?.[1];
  assert.ok(inlineScript, 'the allowed raw HTML sink must remain the root theme bootstrap');
  assert.doesNotMatch(inlineScript, /\$\{/u, 'the theme script must not interpolate dynamic values');
  assert.match(inlineScript, /localStorage\.getItem\("closeflow_theme"\)/);

  assert.match(searchRoute, /href:\s*`\/leads\/\$\{lead\.id\}`/);
  assert.match(searchRoute, /href:\s*`\/leads\/\$\{task\.lead_id\}`/);
  assert.match(searchRoute, /href:\s*`\/customers\/\$\{encodeURIComponent\(customerId\)\}`/);
  assert.match(searchRoute, /const pages\s*=\s*\[/, 'page search links must come from the static route list');
});
