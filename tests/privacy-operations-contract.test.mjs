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
