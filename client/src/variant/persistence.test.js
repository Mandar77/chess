// File: client/src/variant/persistence.test.js
// Tests for the localStorage snapshot layer (save/load/clear, versioning,
// validation, config-mismatch, corruption handling).

import {
  saveSnapshot,
  loadSnapshot,
  clearSnapshot,
  buildSnapshot,
  isStructurallyValid,
  __TEST__,
} from './persistence';

// A minimal valid snapshot.
function validSnap(overrides = {}) {
  return buildSnapshot({
    config: { opponent: 'ai', difficulty: 'easy' },
    gameState: { board: Array.from({ length: 8 }, () => Array(8).fill('')), turn: 'white', moves: [] },
    moveHistory: [],
    deck: [{ card_id: 'x', instance_id: 'x_0' }],
    discard: [],
    whiteHand: [],
    blackHand: [],
    currentPlayer: 'white',
    turnState: { movesAllowed: 1, movesMade: 0, rules: {} },
    skips: { white: 0, black: 0 },
    humanColor: 'white',
    aiColor: 'black',
    boardFlipped: false,
    catalog: [{ card_id: 'x', rarity: 'common', effect_json: {} }],
    ...overrides,
  });
}

beforeEach(() => {
  window.localStorage.clear();
});

describe('save / load round-trip', () => {
  test('a saved snapshot loads back equal', () => {
    const snap = validSnap();
    saveSnapshot(snap);
    expect(loadSnapshot()).toEqual(snap);
  });

  test('loadSnapshot returns null when nothing is stored', () => {
    expect(loadSnapshot()).toBeNull();
  });

  test('clearSnapshot removes the stored snapshot', () => {
    saveSnapshot(validSnap());
    clearSnapshot();
    expect(loadSnapshot()).toBeNull();
    expect(window.localStorage.getItem(__TEST__.STORAGE_KEY)).toBeNull();
  });

  test('saveSnapshot(null) is a no-op', () => {
    saveSnapshot(null);
    expect(loadSnapshot()).toBeNull();
  });
});

describe('versioning', () => {
  test('a snapshot with a mismatched version is ignored and cleared', () => {
    window.localStorage.setItem(
      __TEST__.STORAGE_KEY,
      JSON.stringify({ version: __TEST__.SNAPSHOT_VERSION + 1, snapshot: validSnap() })
    );
    expect(loadSnapshot()).toBeNull();
    expect(window.localStorage.getItem(__TEST__.STORAGE_KEY)).toBeNull();
  });
});

describe('corruption handling', () => {
  test('non-JSON payload returns null and is cleared', () => {
    window.localStorage.setItem(__TEST__.STORAGE_KEY, 'not json {');
    expect(loadSnapshot()).toBeNull();
    expect(window.localStorage.getItem(__TEST__.STORAGE_KEY)).toBeNull();
  });

  test('structurally invalid snapshot returns null and is cleared', () => {
    window.localStorage.setItem(
      __TEST__.STORAGE_KEY,
      JSON.stringify({ version: __TEST__.SNAPSHOT_VERSION, snapshot: { gameState: null } })
    );
    expect(loadSnapshot()).toBeNull();
    expect(window.localStorage.getItem(__TEST__.STORAGE_KEY)).toBeNull();
  });
});

describe('config matching', () => {
  test('snapshot for a different opponent type is not resumed', () => {
    saveSnapshot(validSnap({ config: { opponent: 'ai', difficulty: 'easy' } }));
    // Now starting a vs-Friend game -> should not resume the vs-AI snapshot.
    expect(loadSnapshot({ opponent: 'local' })).toBeNull();
  });

  test('snapshot for the same opponent type is resumed', () => {
    const snap = validSnap({ config: { opponent: 'ai', difficulty: 'hard' } });
    saveSnapshot(snap);
    expect(loadSnapshot({ opponent: 'ai' })).toEqual(snap);
  });
});

describe('isStructurallyValid', () => {
  test('accepts a well-formed snapshot', () => {
    expect(isStructurallyValid(validSnap())).toBe(true);
  });

  test.each([
    ['null', null],
    ['missing gameState', { deck: [], whiteHand: [], blackHand: [], currentPlayer: 'white', catalog: [] }],
    ['board not length 8', validSnapWithBoard(Array(3).fill([]))],
    ['deck not array', validSnap({ deck: 'nope' })],
    ['bad currentPlayer', validSnap({ currentPlayer: 'green' })],
    ['catalog not array', validSnap({ catalog: null })],
  ])('rejects %s', (_label, bad) => {
    expect(isStructurallyValid(bad)).toBe(false);
  });
});

// Helper for the board-length case.
function validSnapWithBoard(board) {
  return validSnap({ gameState: { board, turn: 'white', moves: [] } });
}
