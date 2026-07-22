// Tests for Zombie Chess pure logic + the engine custom-piece integration.

import {
  REVIVE_DELAY, ZOMBIE_WHITE, ZOMBIE_BLACK, isZombie, zombieFor, isKing,
  zombiePieceDef, queueRevival, advanceRevivals, findEmptyNear,
} from './zombieLogic';
import {
  registerCustomPiece, getValidMoves, isInCheck, findKing,
} from '../../utils/chessLogic';

function emptyBoard() {
  return Array.from({ length: 8 }, () => Array(8).fill(''));
}

describe('zombie identity helpers', () => {
  test('isZombie / zombieFor / isKing', () => {
    expect(isZombie('Z')).toBe(true);
    expect(isZombie('z')).toBe(true);
    expect(isZombie('Q')).toBe(false);
    expect(zombieFor('white')).toBe(ZOMBIE_WHITE);
    expect(zombieFor('black')).toBe(ZOMBIE_BLACK);
    expect(isKing('K')).toBe(true);
    expect(isKing('k')).toBe(true);
    expect(isKing('q')).toBe(false);
  });
});

describe('zombie piece definition', () => {
  test('moves one square in any direction onto empty/enemy, not onto friendly', () => {
    const board = emptyBoard();
    board[4][4] = ZOMBIE_WHITE;
    board[3][4] = 'P';  // friendly above — blocked
    board[5][4] = 'p';  // enemy below — capturable
    const moves = zombiePieceDef.moves(board, { row: 4, col: 4 }, true);
    const set = new Set(moves.map(m => `${m.row},${m.col}`));
    expect(set.has('3,4')).toBe(false); // friendly blocks
    expect(set.has('5,4')).toBe(true);  // enemy capture
    expect(set.has('4,5')).toBe(true);  // empty
    expect(moves.length).toBe(7);       // 8 neighbours minus the friendly
  });

  test('attack is adjacent-only (for check detection)', () => {
    const b = emptyBoard();
    expect(zombiePieceDef.attack(b, { row: 4, col: 4 }, { row: 3, col: 3 })).toBe(true);  // diagonal adj
    expect(zombiePieceDef.attack(b, { row: 4, col: 4 }, { row: 4, col: 6 })).toBe(false); // 2 away
    expect(zombiePieceDef.attack(b, { row: 4, col: 4 }, { row: 4, col: 4 })).toBe(false); // itself
  });
});

describe('revival queue', () => {
  test('queueRevival adds an entry for the capturer; kings are excluded', () => {
    let q = queueRevival([], 'q', 'white', { row: 2, col: 2 });
    expect(q).toHaveLength(1);
    expect(q[0]).toMatchObject({ color: 'white', turnsLeft: REVIVE_DELAY });
    q = queueRevival(q, 'k', 'white', { row: 0, col: 4 }); // king — not queued
    expect(q).toHaveLength(1);
  });

  test('advanceRevivals decrements only the acting color and spawns at zero', () => {
    const board = emptyBoard();
    let q = queueRevival([], 'q', 'white', { row: 4, col: 4 });
    // Black's turns should NOT decrement white's entry.
    let res = advanceRevivals(q, board, 'black');
    expect(res.queue[0].turnsLeft).toBe(REVIVE_DELAY);
    expect(res.spawned).toHaveLength(0);
    // Three of white's turns -> spawn.
    q = res.queue;
    for (let i = 0; i < REVIVE_DELAY - 1; i++) q = advanceRevivals(q, board, 'white').queue;
    res = advanceRevivals(q, board, 'white');
    expect(res.queue).toHaveLength(0);
    expect(res.spawned).toHaveLength(1);
    expect(board[4][4]).toBe(ZOMBIE_WHITE);
  });

  test('spawns on the nearest empty square when the capture square is occupied', () => {
    const board = emptyBoard();
    board[4][4] = 'P'; // capture square now occupied
    let q = [{ color: 'black', turnsLeft: 1, square: { row: 4, col: 4 } }];
    const res = advanceRevivals(q, board, 'black');
    expect(res.spawned).toHaveLength(1);
    const s = res.spawned[0];
    expect(Math.max(Math.abs(s.row - 4), Math.abs(s.col - 4))).toBe(1); // adjacent ring
    expect(board[s.row][s.col]).toBe(ZOMBIE_BLACK);
  });

  test('findEmptyNear returns the square itself when empty', () => {
    const board = emptyBoard();
    expect(findEmptyNear(board, { row: 2, col: 3 })).toEqual({ row: 2, col: 3 });
  });
});

describe('engine integration (custom piece)', () => {
  beforeAll(() => {
    registerCustomPiece(ZOMBIE_WHITE, zombiePieceDef);
    registerCustomPiece(ZOMBIE_BLACK, zombiePieceDef);
  });

  test('getValidMoves returns king-like moves for a zombie', () => {
    const board = emptyBoard();
    board[4][4] = ZOMBIE_WHITE;
    board[7][7] = 'K'; board[0][0] = 'k'; // kings so state is sane
    const gs = { board, turn: 'white', castlingRights: {}, enPassantTarget: null, moves: [] };
    const moves = getValidMoves(gs, { row: 4, col: 4 });
    expect(moves.length).toBe(8); // free centre square, all 8 neighbours
  });

  test('a zombie gives check only when adjacent to the enemy king', () => {
    const board = emptyBoard();
    board[0][0] = 'k';
    board[7][7] = 'K';
    // Zombie two squares from the black king: NOT check.
    board[2][2] = ZOMBIE_WHITE;
    expect(isInCheck(board, false)).toBe(false);
    // Move it adjacent: now it IS check.
    board[2][2] = '';
    board[1][1] = ZOMBIE_WHITE;
    expect(isInCheck(board, false)).toBe(true);
    expect(findKing(board, false)).toEqual({ row: 0, col: 0 });
  });

  test('a lone standard queen still gives long-range check (engine unaffected)', () => {
    const board = emptyBoard();
    board[0][0] = 'k';
    board[0][7] = 'Q'; // same rank, clear path
    board[7][4] = 'K';
    expect(isInCheck(board, false)).toBe(true); // classic behaviour intact
  });
});
