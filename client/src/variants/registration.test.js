// Integration test: every built-in variant registers cleanly with a valid contract
// and a complete-enough rulebook. Guards against a future variant shipping a
// malformed module or an empty rulebook.

import { __resetRegistry, listVariants, getVariant } from '../platform/variantRegistry';
import { __forceReregisterVariants } from './index';

const EXPECTED_IDS = [
  'classic', 'uno', 'royale', 'zombie', 'randomizer', 'power', 'mayhem', 'party', 'chaos',
];

beforeEach(() => {
  __resetRegistry();
  __forceReregisterVariants();
});

test('all nine variants register', () => {
  const ids = listVariants().map(v => v.id);
  expect(ids.sort()).toEqual([...EXPECTED_IDS].sort());
});

test('variants are listed in ascending order (classic first)', () => {
  const ordered = listVariants();
  expect(ordered[0].id).toBe('classic');
  for (let i = 1; i < ordered.length; i++) {
    expect(ordered[i].order).toBeGreaterThanOrEqual(ordered[i - 1].order);
  }
});

test('every variant has required metadata + a useRuntime hook', () => {
  for (const id of EXPECTED_IDS) {
    const v = getVariant(id);
    expect(v).toBeDefined();
    expect(typeof v.name).toBe('string');
    expect(v.name.length).toBeGreaterThan(0);
    expect(typeof v.icon).toBe('string');
    expect(Array.isArray(v.supportedGameTypes)).toBe(true);
    expect(v.supportedGameTypes.length).toBeGreaterThan(0);
    expect(typeof v.useRuntime).toBe('function');
  }
});

test('every variant rulebook has the required sections + win conditions', () => {
  for (const id of EXPECTED_IDS) {
    const rb = getVariant(id).rulebook;
    expect(typeof rb.overview).toBe('string');
    expect(rb.overview.length).toBeGreaterThan(0);
    expect(typeof rb.objective).toBe('string');
    expect(rb.objective.length).toBeGreaterThan(0);
    expect(Array.isArray(rb.winConditions)).toBe(true);
    expect(rb.winConditions.length).toBeGreaterThan(0);
  }
});

test('variant ids and names are unique', () => {
  const vs = listVariants();
  expect(new Set(vs.map(v => v.id)).size).toBe(vs.length);
  expect(new Set(vs.map(v => v.name)).size).toBe(vs.length);
});

test('classic is a pure plugin (its runtime hook returns null)', () => {
  // Classic supplies no useRuntime, so the contract normaliser gives a null-returning
  // hook — the host then uses pure engine behaviour.
  expect(getVariant('classic').useRuntime()).toBeNull();
});
