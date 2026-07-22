// Tests for Chess Royale shrink logic (pure).

import {
  SHRINK_EVERY, shrinkLevel, playableSize, playableRange, isPlayable,
  destroyedCells, applyShrink, kingElimination,
} from './shrink';

function emptyBoard() {
  return Array.from({ length: 8 }, () => Array(8).fill(''));
}

describe('shrink schedule', () => {
  test('SHRINK_EVERY is 5 full turns', () => {
    expect(SHRINK_EVERY).toBe(5);
  });

  test('shrinkLevel steps every 5 full turns, clamped at 3', () => {
    expect(shrinkLevel(0)).toBe(0);
    expect(shrinkLevel(4)).toBe(0);
    expect(shrinkLevel(5)).toBe(1);
    expect(shrinkLevel(9)).toBe(1);
    expect(shrinkLevel(10)).toBe(2);
    expect(shrinkLevel(15)).toBe(3);
    expect(shrinkLevel(100)).toBe(3); // clamped
  });

  test('playableSize follows 8,6,4,2', () => {
    expect(playableSize(0)).toBe(8);
    expect(playableSize(5)).toBe(6);
    expect(playableSize(10)).toBe(4);
    expect(playableSize(15)).toBe(2);
    expect(playableSize(999)).toBe(2);
  });

  test('playableRange is centred', () => {
    expect(playableRange(8)).toEqual({ min: 0, max: 7 });
    expect(playableRange(6)).toEqual({ min: 1, max: 6 });
    expect(playableRange(4)).toEqual({ min: 2, max: 5 });
    expect(playableRange(2)).toEqual({ min: 3, max: 4 });
  });
});

describe('isPlayable / destroyedCells', () => {
  test('full board: everything playable, nothing destroyed', () => {
    expect(isPlayable(0, 0, 0)).toBe(true);
    expect(isPlayable(7, 7, 0)).toBe(true);
    expect(destroyedCells(0)).toHaveLength(0);
  });

  test('after 1 shrink (6x6): the outer ring is destroyed', () => {
    expect(isPlayable(0, 0, 5)).toBe(false); // corner gone
    expect(isPlayable(1, 1, 5)).toBe(true);
    expect(isPlayable(6, 6, 5)).toBe(true);
    expect(isPlayable(7, 7, 5)).toBe(false);
    // 8x8=64 minus 6x6=36 -> 28 destroyed
    expect(destroyedCells(5)).toHaveLength(28);
  });

  test('at 2x2 only the centre four cells remain', () => {
    const remaining = [];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (isPlayable(r, c, 15)) remaining.push([r, c]);
    expect(remaining).toEqual([[3, 3], [3, 4], [4, 3], [4, 4]]);
  });
});

describe('applyShrink', () => {
  test('removes pieces outside the arena and reports them', () => {
    const board = emptyBoard();
    board[0][0] = 'r';   // corner — will be destroyed at 6x6
    board[1][1] = 'N';   // inside 6x6
    board[4][4] = 'K';   // centre — always safe
    const destroyed = applyShrink(board, 5); // 6x6
    expect(board[0][0]).toBe('');           // removed
    expect(board[1][1]).toBe('N');          // kept
    expect(board[4][4]).toBe('K');          // kept
    expect(destroyed).toContainEqual({ piece: 'r', row: 0, col: 0 });
    expect(destroyed).toHaveLength(1);
  });

  test('destroys a king caught in the ring', () => {
    const board = emptyBoard();
    board[0][0] = 'k'; // black king in a corner
    board[4][4] = 'K';
    applyShrink(board, 5);
    expect(board[0][0]).toBe('');
    expect(kingElimination(board)).toEqual({ over: true, result: 'royale', winner: 'white' });
  });
});

describe('kingElimination', () => {
  test('both kings present -> null', () => {
    const board = emptyBoard();
    board[4][4] = 'K'; board[3][3] = 'k';
    expect(kingElimination(board)).toBeNull();
  });
  test('white king gone -> black wins', () => {
    const board = emptyBoard();
    board[3][3] = 'k';
    expect(kingElimination(board)).toEqual({ over: true, result: 'royale', winner: 'black' });
  });
  test('both gone -> draw', () => {
    expect(kingElimination(emptyBoard())).toEqual({ over: true, result: 'draw', winner: null });
  });
});
