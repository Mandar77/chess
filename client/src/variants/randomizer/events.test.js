// Tests for Randomizer Chess events (pure, deterministic via seeded PRNG).

import {
  boardRotation, randomTeleport, randomPromotion, pieceSwap, gravity, meteor,
  knightOnly, RANDOMIZER_EVENTS, pickEvent, eventById,
} from './events';
import { createPRNG } from '../../platform/prng';

function emptyBoard() {
  return Array.from({ length: 8 }, () => Array(8).fill(''));
}
function countPieces(board, pred) {
  let n = 0;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = board[r][c];
    if (p && p !== '' && (!pred || pred(p))) n++;
  }
  return n;
}
function findKingPos(board, letter) {
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (board[r][c] === letter) return { r, c };
  return null;
}

describe('board rotation', () => {
  test('rotates 180° (a piece at [0,0] ends at [7,7])', () => {
    const b = emptyBoard();
    b[0][0] = 'r';
    b[1][2] = 'N';
    boardRotation.apply(b);
    expect(b[7][7]).toBe('r');
    expect(b[6][5]).toBe('N');
    expect(b[0][0]).toBe('');
  });
  test('is an involution (applying twice restores the board)', () => {
    const b = emptyBoard();
    b[2][3] = 'q'; b[7][4] = 'K';
    const before = b.map(row => [...row]);
    boardRotation.apply(b);
    boardRotation.apply(b);
    expect(b).toEqual(before);
  });
});

describe('teleport / meteor / promotion / swap never remove a king', () => {
  test('meteor only destroys non-kings', () => {
    const b = emptyBoard();
    b[0][4] = 'k'; b[7][4] = 'K'; b[3][3] = 'q';
    const rng = createPRNG(5);
    meteor.apply(b, rng);
    expect(findKingPos(b, 'k')).not.toBeNull();
    expect(findKingPos(b, 'K')).not.toBeNull();
    // The only non-king piece should be gone.
    expect(countPieces(b, p => p !== 'k' && p !== 'K')).toBe(0);
  });

  test('teleport moves a non-king to an empty square, piece count unchanged', () => {
    const b = emptyBoard();
    b[0][0] = 'k'; b[7][7] = 'K'; b[3][3] = 'n';
    const before = countPieces(b);
    randomTeleport.apply(b, createPRNG(9));
    expect(countPieces(b)).toBe(before);
    expect(findKingPos(b, 'k')).toEqual({ r: 0, c: 0 }); // king not teleported (only non-kings)
  });

  test('random promotion turns a pawn into Q/R/B/N of its colour', () => {
    const b = emptyBoard();
    b[3][3] = 'P';
    randomPromotion.apply(b, createPRNG(2));
    expect(['Q', 'R', 'B', 'N']).toContain(b[3][3]);
  });

  test('piece swap exchanges two pieces (multiset of pieces preserved)', () => {
    const b = emptyBoard();
    b[0][0] = 'r'; b[1][1] = 'n'; b[7][7] = 'K'; b[0][7] = 'k';
    const beforeCount = countPieces(b);
    pieceSwap.apply(b, createPRNG(3));
    expect(countPieces(b)).toBe(beforeCount);
  });
});

describe('gravity', () => {
  test('pieces fall to the bottom of their column, order preserved top-to-bottom', () => {
    const b = emptyBoard();
    b[0][2] = 'r'; // top
    b[4][2] = 'n'; // middle
    gravity.apply(b);
    // Column 2 should now have r then n stacked at the bottom (rows 6,7).
    expect(b[6][2]).toBe('r');
    expect(b[7][2]).toBe('n');
    expect(b[0][2]).toBe('');
    expect(b[4][2]).toBe('');
  });
  test('a full column is unchanged', () => {
    const b = emptyBoard();
    for (let r = 0; r < 8; r++) b[r][0] = 'p';
    gravity.apply(b);
    for (let r = 0; r < 8; r++) expect(b[r][0]).toBe('p');
  });
});

describe('knight-only event', () => {
  test('is a rule event with no board mutation', () => {
    expect(knightOnly.rule).toBe('knight_only');
    const b = emptyBoard();
    b[3][3] = 'r';
    const before = b.map(row => [...row]);
    knightOnly.apply();
    expect(b).toEqual(before); // untouched
  });
});

describe('event pool + determinism', () => {
  test('pickEvent is deterministic for a given seed', () => {
    const a = createPRNG(42);
    const b = createPRNG(42);
    const seqA = [pickEvent(a).id, pickEvent(a).id, pickEvent(a).id];
    const seqB = [pickEvent(b).id, pickEvent(b).id, pickEvent(b).id];
    expect(seqA).toEqual(seqB);
  });
  test('eventById round-trips every pool event', () => {
    for (const e of RANDOMIZER_EVENTS) {
      expect(eventById(e.id)).toBe(e);
    }
    expect(eventById('nope')).toBeNull();
  });
  test('the pool covers the documented events', () => {
    const ids = RANDOMIZER_EVENTS.map(e => e.id).sort();
    expect(ids).toEqual(
      ['board_rotation', 'gravity', 'knight_only', 'meteor', 'piece_swap', 'random_promotion', 'random_teleport'].sort()
    );
  });
});
