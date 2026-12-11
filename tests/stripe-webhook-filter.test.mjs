import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildStripeEventFreshnessFilter } from '../src/lib/stripeWebhookFilter.ts';

const root = fileURLToPath(new URL('..', import.meta.url));

test('builds a PostgREST freshness expression from a Stripe event', () => {
  const result = buildStripeEventFreshnessFilter(1_800_000_000, 'evt_1AbCdEf0123456789');

  assert.equal(result.eventAt, '2027-01-15T08:00:00Z');
  assert.equal(
    result.filter,
    'last_stripe_event_at.is.null,last_stripe_event_at.lt.2027-01-15T08:00:00Z,' +
      'and(last_stripe_event_at.eq.2027-01-15T08:00:00Z,last_stripe_event_id.is.null),' +
      'and(last_stripe_event_at.eq.2027-01-15T08:00:00Z,last_stripe_event_id.lt.evt_1AbCdEf0123456789)',
  );
  assert.doesNotMatch(result.filter, /[,()]evt_/);
  assert.equal(
    buildStripeEventFreshnessFilter(1_800_000_000, 'evt_test_webhook').eventAt,
    '2027-01-15T08:00:00Z',
  );
});

test('rejects event IDs that can alter PostgREST filter grammar', () => {
  for (const eventId of [
    '',
    'evt_',
    'sub_123',
    'evt_abc,or(id.eq.1)',
    'evt_abc.def',
    'evt_(abc)',
    'evt_abc"',
    'evt_abc%2C',
    'evt_abc\r\n',
    'evt_åbc',
    `evt_${'a'.repeat(252)}`,
  ]) {
    assert.throws(
      () => buildStripeEventFreshnessFilter(1_800_000_000, eventId),
      { name: 'TypeError' },
      `expected unsafe event ID to be rejected: ${JSON.stringify(eventId)}`,
    );
  }
});

test('rejects invalid and out-of-range event creation timestamps', () => {
  for (const createdSeconds of [
    -1,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.MAX_SAFE_INTEGER,
    '1800000000',
    null,
  ]) {
    assert.throws(
      () => buildStripeEventFreshnessFilter(createdSeconds, 'evt_1AbCdEf0123456789'),
      { name: 'TypeError' },
      `expected invalid timestamp to be rejected: ${String(createdSeconds)}`,
    );
  }
});

test('the Stripe webhook validates once and uses only the validated filter for both updates', async () => {
  const route = await readFile(`${root}/src/app/api/stripe/webhook/route.ts`, 'utf8');

  assert.match(route, /buildStripeEventFreshnessFilter\(\s*event\.created,\s*event\.id,?\s*\)/);
  assert.equal([...route.matchAll(/\.or\(notStale\)/g)].length, 2);
  assert.doesNotMatch(route, /\.or\(\s*`/);
  assert.doesNotMatch(route, /last_stripe_event_id\.lt\.\$\{event\.id\}/);
});
