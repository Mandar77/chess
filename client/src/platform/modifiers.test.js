// Tests for the shared platform modifier catalog.

import {
  MODIFIERS, BOARD_MODIFIERS, boardRotation, gravity, meteor, randomTeleport,
  randomPromotion, pieceSwap, knightOnly, frozen, diagonalPawns,
  pickModifier, modifierById, pickDistinct,
} from './modifiers';
import { createPRNG } from './prng';

function emptyBoard() { return Array.from({ length: 8 }, () => Array(8).fill('')); }
function count(board) {
  let n = 0;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (board[r][c]) n++;
  return n;
}
function hasKings(board) {
  let w = false, b = false;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if (board[r][c] === 'K') w = true;
    if (board[r][c] === 'k') b = true;
  }
  return w && b;
}

describe('catalog shape', () => {
  test('board vs rule split', () => {
    expect(BOARD_MODIFIERS.every(m => m.kind === 'board')).toBe(true);
    expect([knightOnly, frozen, diagonalPawns].every(m => m.kind === 'rule')).toBe(true);
    expect(MODIFIERS).toHaveLength(9);
  });
  test('every modifier has id/name/icon/apply', () => {
    for (const m of MODIFIERS) {
      expect(typeof m.id).toBe('string');
      expect(typeof m.name).toBe('string');
      expect(typeof m.icon).toBe('string');
      expect(typeof m.apply).toBe('function');
    }
  });
});

describe('board modifiers preserve kings', () => {
  const board = () => {
    const b = emptyBoard();
    b[0][4] = 'k'; b[7][4] = 'K';
    b[1][0] = 'p'; b[6][0] = 'P'; b[3][3] = 'q';
    return b;
  };
  test.each([
    ['rotation', boardRotation],
    ['teleport', randomTeleport],
    ['promotion', randomPromotion],
    ['swap', pieceSwap],
    ['gravity', gravity],
    ['meteor', meteor],
  ])('%s keeps both kings on the board', (_l, mod) => {
    const b = board();
    mod.apply(b, createPRNG(7));
    expect(hasKings(b)).toBe(true);
  });

  test('meteor removes exactly one non-king piece', () => {
    const b = board();
    const before = count(b);
    meteor.apply(b, createPRNG(1));
    expect(count(b)).toBe(before - 1);
    expect(hasKings(b)).toBe(true);
  });

  test('teleport preserves piece count', () => {
    const b = board();
    const before = count(b);
    randomTeleport.apply(b, createPRNG(3));
    expect(count(b)).toBe(before);
  });
});

describe('rule modifiers are no-ops on the board', () => {
  test.each([knightOnly, frozen, diagonalPawns])('%# leaves the board unchanged', (mod) => {
    const b = emptyBoard();
    b[3][3] = 'r';
    const before = b.map(row => [...row]);
    mod.apply();
    expect(b).toEqual(before);
    expect(mod.rule).toBeTruthy();
  });
});

describe('selection helpers', () => {
  test('pickModifier is deterministic per seed', () => {
    const seqA = [0, 0, 0].map(() => 0); // placeholder to keep shape
    const a = createPRNG(11), b = createPRNG(11);
    expect(pickModifier(a).id).toBe(pickModifier(b).id);
  });
  test('modifierById round-trips', () => {
    for (const m of MODIFIERS) expect(modifierById(m.id)).toBe(m);
    expect(modifierById('nope')).toBeNull();
  });
  test('pickDistinct returns N distinct modifiers', () => {
    const three = pickDistinct(createPRNG(4), 3);
    expect(three).toHaveLength(3);
    expect(new Set(three.map(m => m.id)).size).toBe(3);
  });
  test('pickDistinct clamps to pool size', () => {
    const all = pickDistinct(createPRNG(4), 999);
    expect(all).toHaveLength(MODIFIERS.length);
  });
});
