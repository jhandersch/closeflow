import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('privacy operations draft covers the operational GDPR workflow and unresolved approvals', async () => {
  const draft = await read('docs/privacy-operations-draft.md');

  for (const section of [
    'Nicht freigegeben',
    'Verzeichnis der Verarbeitungstätigkeiten',
    'Löschung, Aufbewahrung und Datenexport',
    'Verfahren für Betroffenenanfragen',
    'Datenschutzverletzungen und 72-Stunden-Frist',
    'DSFA-Screening',
    'Offene Freigaben vor Go-live',
  ]) {
    assert.ok(draft.includes(section), `privacy draft must include ${section}`);
  }

  assert.match(draft, /innerhalb eines Monats/);
  assert.match(draft, /innerhalb des ersten Monats/);
  assert.match(draft, /ohne unangemessene Verzögerung/);
  assert.match(draft, /Auftragsverarbeiter/);
  assert.match(draft, /kein vollständiger Auskunfts-\/Portabilitätsexport/);
});

test('incident plan uses risk-based GDPR breach notification criteria', async () => {
  const plan = await read('docs/incident-plan.md');

  assert.match(plan, /ohne unangemessene Verzögerung und, soweit machbar, binnen 72 Stunden/);
  assert.match(plan, /sofern die Verletzung voraussichtlich zu einem Risiko/);
  assert.match(plan, /Bei voraussichtlich fehlendem Risiko ist keine Behördenmeldung erforderlich/);
  assert.match(plan, /voraussichtlich hohem Risiko/);
  assert.match(plan, /Verletzung und die begründete Entscheidung dennoch dokumentieren/);
  assert.doesNotMatch(plan, /Behörde \*\*innerhalb von 72 Stunden\*\*/);
});

test('privacy checklist records only partial evidence where operations are still unapproved', async () => {
  const register = await read('docs/security-control-register.md');

  for (const id of ['09.10', '09.11', '09.12', '09.13', '09.14']) {
    const row = register.split('\n').find((line) => line.startsWith(`| ${id} |`));
    assert.ok(row, `register must include ${id}`);
    assert.match(row, /\| Teilweise \|/);
  }
});

test('sensitive authentication callback query credentials remain an explicit open control', async () => {
  const [callback, register, asvs, nextConfig] = await Promise.all([
    read('src/app/auth/callback/route.ts'),
    read('docs/security-control-register.md'),
    read('docs/asvs-5-l2-requirements.csv'),
    read('next.config.ts'),
  ]);
  const control = register.split('\n').find((line) => line.startsWith('| 03.13 |'));
  const requirement = asvs.split('\n').find((line) => line.includes('"V14.2.1"'));

  assert.match(callback, /searchParams\.get\("code"\)/);
  assert.match(callback, /searchParams\.get\("token_hash"\)/);
  assert.match(callback, /response\.headers\.set\("Cache-Control", "no-store"\)/);
  assert.match(callback, /response\.headers\.set\("Referrer-Policy", "no-referrer"\)/);
  assert.equal((callback.match(/NextResponse\.redirect\(/g) || []).length, 1, 'every callback redirect must use the hardened redirect helper');
  assert.match(nextConfig, /source: "\/auth\/callback"[\s\S]*?key: "Referrer-Policy", value: "no-referrer"/);
  assert.ok(control, 'register must include 03.13');
  assert.match(control, /\| Offen \|/);
  assert.match(control, /asvs-v14-data-protection-evidence\.md/);
  assert.ok(requirement, 'ASVS CSV must include V14.2.1');
  assert.match(requirement, /"Open"/);
});

test('governance runbook defines recurring reviews and preserves real-world release gates', async () => {
  const runbook = await read('docs/security-governance-runbook.md');
  const register = await read('docs/security-control-register.md');

  for (const section of [
    'Kontrollkalender',
    'Inventar und Klassifizierung',
    'Risiko- und Ausnahmeprozess',
    'Personal, Dienstleister und Zugriff',
    'Interne Prüfung, Training und unabhängiger Test',
  ]) {
    assert.ok(runbook.includes(section), `governance runbook must include ${section}`);
  }

  assert.match(runbook, /Hohes\/kritisches Restrisiko.*unabhängige Freigabe/);
  assert.match(runbook, /unabhängiger Penetrationstest.*qualifizierte externe Prüfer/);
  assert.match(runbook, /Derzeit gibt es keine Teilnehmenden, absolvierte Schulung/);
  for (const id of ['10.01', '10.02', '10.04', '10.05', '10.06', '10.07', '10.09', '10.10', '10.11', '10.12', '10.13']) {
    const row = register.split('\n').find((line) => line.startsWith(`| ${id} |`));
    assert.ok(row, `register must include ${id}`);
    assert.match(row, /\| Teilweise \|/);
  }
});

test('offboarding procedure defines prompt cross-provider revocation and preserves the drill gate', async () => {
  const procedure = await read('docs/offboarding-procedure.md');
  const register = await read('docs/security-control-register.md');

  for (const phrase of [
    'no later than 15 minutes',
    'active sessions',
    'refresh tokens',
    'OAuth grants',
    'GitHub',
    'Supabase',
    'Vercel',
    'existing sessions',
    '15-minute target',
    'complete offboarding drill',
  ]) {
    assert.ok(procedure.toLowerCase().includes(phrase.toLowerCase()), `offboarding procedure must include ${phrase}`);
  }
  assert.match(procedure, /not proof of global Supabase Auth session invalidation/);
  assert.match(procedure, /Control 01\.16 remains partial/);

  const row = register.split('\n').find((line) => line.startsWith('| 01.16 |'));
  assert.ok(row, 'register must include 01.16');
  assert.match(row, /\| Teilweise \|/);
  assert.match(row, /Offboarding-Drill/);
});

test('encryption evidence distinguishes managed AES-256 from free-plan and operator backup gaps', async () => {
  const evidence = await read('docs/encryption-at-rest-evidence.md');
  const register = await read('docs/security-control-register.md');
  const row = register.split('\n').find((line) => line.startsWith('| 02.01 |'));

  assert.match(evidence, /AES-256/);
  assert.match(evidence, /Free projects do not receive automatic backups/);
  assert.match(evidence, /D:\\?/);
  assert.match(evidence, /Control 02\.01 remains \*\*Partial\*\*/);
  assert.ok(row, 'register must include 02.01');
  assert.match(row, /\| Teilweise \|/);
  assert.match(row, /Free/);
});

test('database transport evidence does not claim SSL enforcement after a failed provider update', async () => {
  const evidence = await read('docs/database-transport-security-evidence.md');
  const register = await read('docs/security-control-register.md');
  const row = register.split('\n').find((line) => line.startsWith('| 02.02 |'));

  assert.match(evidence, /Enforce SSL on incoming connections: off/);
  assert.match(evidence, /SSL enforcement was not updated successfully/);
  assert.match(evidence, /Control 02\.02 remains \*\*Partial\*\*/);
  assert.ok(row, 'register must include 02.02');
  assert.match(row, /\| Teilweise \|/);
  assert.match(row, /postgres_exporter/);
});

test('database permission register stays partial while production findings and the fresh local retest are open', async () => {
  const progress = await read('docs/security-audit-progress.md');
  const register = await read('docs/security-control-register.md');
  const row = register.split('\n').find((line) => line.startsWith('| 02.03 |'));

  assert.match(progress, /51 Production-Migrationen/);
  assert.match(progress, /21.*ausstehend/);
  assert.match(progress, /23.*SECURITY DEFINER/);
  assert.match(progress, /9.*RLS-aktivierte Tabellen/);
  assert.match(progress, /Kein SQL wurde ausgeführt, keine Migration angewandt/);
  assert.ok(row, 'register must include 02.03');
  assert.match(row, /\| Teilweise \|/);
});

test('incident plan covers severity, targeted containment, evidence and communication', async () => {
  const plan = await read('docs/incident-plan.md');
  const exercise = await read('docs/incident-exercise-template.md');

  for (const phrase of [
    'Vertraulichkeit/Integrität/Verfügbarkeit',
    'betroffene Systeme/Tenants',
    'gezielt sperren/widerrufen',
    'Cron und Stripe-Webhook',
    'SHA-256',
    'UTC',
    'Statusmeldung an einen betroffenen Workspace-Kunden',
    'keine echte Kundennachricht',
  ]) {
    assert.ok(`${plan}\n${exercise}`.includes(phrase), `incident materials must include ${phrase}`);
  }
  assert.match(exercise, /Nur Übung, keine Live-Aktion/);
  assert.match(exercise, /Vorlage allein ist kein Übungsnachweis/);
});

test('current CI security automation is evidenced without closing unrelated release gates', async () => {
  const register = await read('docs/security-control-register.md');
  const row = register.split('\n').find((line) => line.startsWith('| 12.02 |'));
  assert.ok(row, 'register must include 12.02');
  assert.match(row, /\| Erfüllt \|/);
  assert.match(row, /CI #\d+\]\(https:\/\/github\.com\/jhandersch\/closeflow\/actions\/runs\/\d+\)/);
  assert.match(row, /nicht Produktions-\/Tenant-Negativtests oder unabhängigen Pentest/);
});
