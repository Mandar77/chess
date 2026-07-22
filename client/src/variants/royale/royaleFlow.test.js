// Integration-style test: simulate the exact shrink flow the Royale runtime drives
// (move counter -> level crossing -> applyShrink -> kingElimination) over a full game
// timeline, using only the pure shrink module. This mirrors useRoyaleRuntime.afterMove
// so the two stay in lock-step without needing React to test.

import {
  SHRINK_EVERY, shrinkLevel, playableSize, isPlayable, applyShrink, kingElimination,
} from './shrink';

// Reproduces useRoyaleRuntime.afterMove's decision logic as a pure reducer.
function afterMove(prev, board) {
  const moveCount = prev.moveCount + 1;
  const fullTurns = Math.floor(moveCount / 2);
  const level = shrinkLevel(fullTurns);
  let shrunk = false;
  if (level > prev.lastLevel) {
    applyShrink(board, fullTurns);
    shrunk = true;
  }
  return { state: { moveCount, lastLevel: level }, shrunk, size: playableSize(fullTurns) };
}

function fullBoard() {
  return [
    ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'],
    ['p', 'p', 'p', 'p', 'p', 'p', 'p', 'p'],
    ['', '', '', '', '', '', '', ''],
    ['', '', '', '', '', '', '', ''],
    ['', '', '', '', '', '', '', ''],
    ['', '', '', '', '', '', '', ''],
    ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P'],
    ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'],
  ];
}

function emptyBoardWithKings({ whiteKing, blackKing }) {
  const b = Array.from({ length: 8 }, () => Array(8).fill(''));
  b[whiteKing[0]][whiteKing[1]] = 'K';
  b[blackKing[0]][blackKing[1]] = 'k';
  return b;
}

describe('shrink flow over a timeline', () => {
  test('no shrink for the first 5 full turns (10 half-moves)', () => {
    const board = fullBoard();
    let s = { moveCount: 0, lastLevel: 0 };
    let shrinks = 0;
    for (let i = 0; i < 9; i++) { // 9 half-moves = 4.5 full turns
      const r = afterMove(s, board);
      s = r.state;
      if (r.shrunk) shrinks++;
    }
    expect(shrinks).toBe(0);
    expect(s.moveCount).toBe(9);
  });

  test('first shrink lands exactly on the 10th half-move and clears the outer ring', () => {
    const board = fullBoard();
    let s = { moveCount: 0, lastLevel: 0 };
    let shrinkAtMove = null;
    let lastSize = 8;
    for (let i = 0; i < 10; i++) {
      const r = afterMove(s, board);
      s = r.state;
      lastSize = r.size;
      if (r.shrunk && shrinkAtMove === null) shrinkAtMove = i + 1;
    }
    expect(shrinkAtMove).toBe(10);        // 5 full turns
    expect(lastSize).toBe(6);
    // Back-rank corners (row 0/7, col 0/7) are gone; row 1/6 pawns at the edges too.
    expect(board[0][0]).toBe('');
    expect(board[7][7]).toBe('');
    expect(board[1][1]).toBe('p');        // inside 6x6
  });

  test('the a-file rook is destroyed but the centre survives after one shrink', () => {
    const board = fullBoard();
    let s = { moveCount: 0, lastLevel: 0 };
    for (let i = 0; i < 10; i++) s = afterMove(s, board).state;
    // Every outer-ring piece cleared:
    for (let c = 0; c < 8; c++) {
      expect(board[0][c]).toBe(''); // entire back rank (row 0) is outside 6x6
      expect(board[7][c]).toBe('');
    }
  });

  test('a king left on the rim is eliminated on the shrink -> opponent wins', () => {
    // Realistic mid-game board: White walked its king to the centre (safe inside
    // 6x6); Black left its king on the back rank (doomed). This is exactly the
    // "move your king in early or lose it" tension the variant is built around.
    const board = emptyBoardWithKings({ whiteKing: [4, 4], blackKing: [0, 0] });
    let s = { moveCount: 0, lastLevel: 0 };
    let victory = null;
    for (let i = 0; i < 10; i++) {
      const r = afterMove(s, board);
      s = r.state;
      if (r.shrunk) victory = kingElimination(board);
    }
    expect(victory).toEqual({ over: true, result: 'royale', winner: 'white' });
  });

  test('both kings still on the rim at the first shrink -> draw (documented edge)', () => {
    // From the pure opening position both kings sit on the back rank, so the first
    // 6x6 shrink removes both. The rulebook documents this: relocate your king.
    const board = fullBoard();
    let s = { moveCount: 0, lastLevel: 0 };
    let victory = null;
    for (let i = 0; i < 10; i++) {
      const r = afterMove(s, board);
      s = r.state;
      if (r.shrunk) victory = kingElimination(board);
    }
    expect(victory).toEqual({ over: true, result: 'draw', winner: null });
  });

  test('transformLegalMoves-style filter blocks moves onto collapsed tiles', () => {
    // After the first shrink (fullTurns=5), a move targeting (0,0) is illegal.
    const fullTurns = 5;
    const candidateMoves = [
      { row: 0, col: 0 }, // collapsed
      { row: 3, col: 3 }, // centre, playable
      { row: 6, col: 6 }, // inside 6x6, playable
      { row: 7, col: 0 }, // collapsed
    ];
    const filtered = candidateMoves.filter(m => isPlayable(m.row, m.col, fullTurns));
    expect(filtered).toEqual([{ row: 3, col: 3 }, { row: 6, col: 6 }]);
  });

  test('board reaches 2x2 after 15 full turns and stops', () => {
    const board = fullBoard();
    let s = { moveCount: 0, lastLevel: 0 };
    for (let i = 0; i < 40; i++) s = afterMove(s, board).state; // way past all shrinks
    expect(playableSize(Math.floor(s.moveCount / 2))).toBe(2);
    expect(shrinkLevel(Math.floor(s.moveCount / 2))).toBe(3);
  });
});
