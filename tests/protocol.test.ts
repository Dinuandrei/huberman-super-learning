import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STEPS,
  buildPhases,
  completeStep,
  dayKey,
  emptyState,
  formatTime,
  nextOpenIndex,
  phaseAt,
  readState,
  totalSeconds,
  unmarkStep,
} from '../lib/protocol.ts';

test('four steps, unique ids', () => {
  assert.equal(STEPS.length, 4);
  assert.equal(new Set(STEPS.map((step) => step.id)).size, 4);
});

test('alert: 25 breaths produce 50 phases plus two holds (130s)', () => {
  const phases = buildPhases(STEPS[0], 0);
  assert.equal(phases.length, 52);
  assert.equal(totalSeconds(phases), 130);
});

test('phaseAt walks phases and ends after the last one', () => {
  const phases = buildPhases(STEPS[0], 0);
  assert.equal(phaseAt(phases, 0)?.label, 'Inhale');
  assert.equal(phaseAt(phases, 2)?.label, 'Exhale');
  assert.equal(phaseAt(phases, 100)?.label, 'Hold — lungs empty');
  assert.equal(phaseAt(phases, 115)?.label, 'Hold — lungs full');
  assert.equal(phaseAt(phases, 130), null);
});

test('preset index is clamped', () => {
  assert.equal(totalSeconds(buildPhases(STEPS[1], -5)), 30);
  assert.equal(totalSeconds(buildPhases(STEPS[1], 99)), 60);
});

test('formatTime is minutes:seconds and never negative', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(-3), '0:00');
  assert.equal(formatTime(59.2), '1:00');
  assert.equal(formatTime(130), '2:10');
  assert.equal(formatTime(5400), '90:00');
});

test('readState tolerates garbage and resets on a new day', () => {
  const today = '2026-01-01';
  assert.deepEqual(readState(null, today), emptyState(today));
  assert.deepEqual(readState('not json', today), emptyState(today));
  assert.deepEqual(readState(JSON.stringify({ date: '2025-12-31', done: ['alert'] }), today), emptyState(today));
  assert.deepEqual(
    readState(JSON.stringify({ date: today, done: ['alert', 42, null] }), today),
    { date: today, done: ['alert'] }
  );
});

test('readState keeps only known, unique step ids', () => {
  const today = '2026-01-01';
  assert.deepEqual(
    readState(
      JSON.stringify({ date: today, done: ['alert', 'alert', 'bogus', 'focus', 'focus', 42] }),
      today
    ),
    { date: today, done: ['alert', 'focus'] }
  );
});

test('completeStep is idempotent and rolls over', () => {
  const today = '2026-01-01';
  const once = completeStep(emptyState(today), 'alert', today);
  const twice = completeStep(once, 'alert', today);
  assert.deepEqual(once, { date: today, done: ['alert'] });
  assert.deepEqual(twice, once);
  assert.deepEqual(completeStep(once, 'focus', '2026-01-02'), {
    date: '2026-01-02',
    done: ['focus'],
  });
});

test('unmarkStep removes one id, is idempotent and rolls over', () => {
  const today = '2026-01-01';
  const both = completeStep(completeStep(emptyState(today), 'alert', today), 'focus', today);
  assert.deepEqual(unmarkStep(both, 'alert', today), { date: today, done: ['focus'] });
  assert.deepEqual(unmarkStep(emptyState(today), 'alert', today), emptyState(today));
  assert.deepEqual(unmarkStep(both, 'focus', '2026-01-02'), { date: '2026-01-02', done: [] });
});

test('dayKey is local YYYY-MM-DD', () => {
  assert.equal(dayKey(new Date(2026, 0, 5)), '2026-01-05');
});

test('nextOpenIndex moves forward and skips finished steps', () => {
  assert.equal(nextOpenIndex([], 0), 1);
  assert.equal(nextOpenIndex(['focus'], 0), 2);
  assert.equal(nextOpenIndex(['alert', 'focus'], 0), 2);
});

test('nextOpenIndex wraps, clamps and reports a finished day', () => {
  assert.equal(nextOpenIndex(['nsdr'], 3), 0);
  assert.equal(nextOpenIndex([], 4), 1);
  assert.equal(nextOpenIndex([], -1), 0);
  assert.equal(nextOpenIndex(['alert', 'focus', 'bout', 'nsdr'], 0), null);
});
