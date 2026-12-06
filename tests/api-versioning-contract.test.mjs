import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const apiRoot = join(root, 'src', 'app', 'api');

async function findRouteFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return findRouteFiles(path);
    return entry.isFile() && entry.name === 'route.ts' ? [path] : [];
  }));
  return nested.flat();
}

test('API version policy matches the current route inventory and future public contract gates', async () => {
  const [files, inventory, policy, controlRegister, workflow, packageJson] = await Promise.all([
    findRouteFiles(apiRoot),
    readFile(join(root, 'docs', 'api-route-inventory.md'), 'utf8'),
    readFile(join(root, 'docs', 'api-compatibility-policy.md'), 'utf8'),
    readFile(join(root, 'docs', 'security-control-register.md'), 'utf8'),
    readFile(join(root, '.github', 'workflows', 'ci.yml'), 'utf8'),
    readFile(join(root, 'package.json'), 'utf8'),
  ]);

  assert.equal(files.length, 76, 'route inventory count changes require a reviewed inventory update');
  assert.match(inventory, /Gefunden: 76 Route-Dateien/);
  const documentedRoutes = new Set(
    [...inventory.matchAll(/^\| `(\/api[^`]*)` \|/gm)].map((match) => match[1]),
  );
  const routePaths = files.map((file) => {
    const route = relative(apiRoot, file).split(sep).join('/').replace(/\/route\.ts$/, '');
    return `/api/${route}`;
  });
  for (const route of routePaths) {
    assert.ok(documentedRoutes.has(route), `${route} must appear in the security route inventory`);
  }
  assert.ok(documentedRoutes.has('/api/security/session-events'));

  for (const requirement of [
    'keine Kunden-API',
    'First-Party-App-/Backend-Endpunkte',
    '/api/v1',
    'OpenAPI-Spezifikation',
    'Deprecation-/Sunset-Mitteilung',
    '90 Tagen Vorlauf',
    'Lockstep-Policy',
  ]) {
    assert.ok(policy.includes(requirement), `API policy must define ${requirement}`);
  }
  const row = controlRegister.split('\n').find((line) => line.startsWith('| 04.07 |'));
  assert.ok(row);
  assert.match(row, /\| Teilweise \|/);

  const scripts = JSON.parse(packageJson).scripts;
  assert.equal(scripts['test:api-versioning-contract'], 'node --test-isolation=none --test tests/api-versioning-contract.test.mjs');
  assert.match(workflow, /npm run test:api-versioning-contract/);
});
