// Tests for the variant registry + contract normalisation.

import {
  registerVariant, getVariant, hasVariant, listVariants, __resetRegistry,
} from './variantRegistry';
import { normalizeRuntime } from './variantContract';

const rb = { overview: 'o', objective: 'obj' };

beforeEach(() => __resetRegistry());

describe('registry', () => {
  test('register + get round-trips and normalises defaults', () => {
    registerVariant({ id: 'x', name: 'X', rulebook: rb });
    const v = getVariant('x');
    expect(v.id).toBe('x');
    expect(v.icon).toBe('♟️');            // default
    expect(v.supportedGameTypes).toEqual(['ai', 'local']); // default
    expect(typeof v.useRuntime).toBe('function'); // default no-op hook
    expect(v.useRuntime()).toBeNull();
  });

  test('hasVariant reflects registration', () => {
    expect(hasVariant('x')).toBe(false);
    registerVariant({ id: 'x', rulebook: rb });
    expect(hasVariant('x')).toBe(true);
  });

  test('listVariants sorts by order then name', () => {
    registerVariant({ id: 'b', name: 'Bravo', order: 5, rulebook: rb });
    registerVariant({ id: 'a', name: 'Alpha', order: 1, rulebook: rb });
    registerVariant({ id: 'c', name: 'Charlie', order: 1, rulebook: rb });
    expect(listVariants().map(v => v.id)).toEqual(['a', 'c', 'b']); // order 1 (a,c) then 5 (b)
  });

  test('re-registering the same id replaces it', () => {
    registerVariant({ id: 'x', name: 'First', rulebook: rb });
    registerVariant({ id: 'x', name: 'Second', rulebook: rb });
    expect(getVariant('x').name).toBe('Second');
    expect(listVariants()).toHaveLength(1);
  });

  test('rejects modules without id or rulebook', () => {
    expect(() => registerVariant({ rulebook: rb })).toThrow();
    expect(() => registerVariant({ id: 'x' })).toThrow();
    expect(() => registerVariant({ id: 'x', rulebook: { overview: 'o' } })).toThrow(); // no objective
  });
});

describe('normalizeRuntime', () => {
  test('null runtime yields a fully-populated no-op runtime', () => {
    const r = normalizeRuntime(null);
    expect(r.moveMiddleware).toEqual({});
    expect(r.getInitialGameState()).toBeNull();
    expect(r.getVictory()).toBeNull();
    expect(r.getPersistencePayload()).toBeNull();
    expect(r.renderOverlay('top')).toBeNull();
    expect(r.boardFlipped).toBe(false);
    expect(r.aiColor).toBe('black');
    expect(r.pendingMoves).toBeNull();
    expect(r.onMovesApplied).toBeNull();
  });

  test('passes through provided fields', () => {
    const mw = { beforeMove: () => ({ allow: true }) };
    const r = normalizeRuntime({
      moveMiddleware: mw,
      boardFlipped: true,
      aiColor: 'white',
      getVictory: () => ({ over: true, result: 'checkmate', winner: 'white' }),
    });
    expect(r.moveMiddleware).toBe(mw);
    expect(r.boardFlipped).toBe(true);
    expect(r.aiColor).toBe('white');
    expect(r.getVictory().result).toBe('checkmate');
  });
});

describe('built-in variants register cleanly', () => {
  test('classic + uno register and expose rulebooks', () => {
    // eslint-disable-next-line global-require
    const { __forceReregisterVariants } = require('../variants');
    __resetRegistry();
    __forceReregisterVariants();
    expect(hasVariant('classic')).toBe(true);
    expect(hasVariant('uno')).toBe(true);
    expect(getVariant('classic').rulebook.overview).toBeTruthy();
    expect(getVariant('uno').rulebook.mechanics.length).toBeGreaterThan(0);
  });
});
