// File: client/src/variant/cardEffects/movement.test.js
// Unit tests for movement cards (Knight Fever, Tiny Queen, Pawn Riot).

import { movementOverride, movementLimit, pawnRiot } from './movement';

// Dummy implementation of check detection to mock chessLogic imports
jest.mock('../../utils/chessLogic', () => {
  const actual = jest.requireActual('../../utils/chessLogic');
  return {
    ...actual,
    // We can use the actual functions, or mock them if we want to isolate.
    // Let's use the actual chessLogic functions since they are pure and fast!
  };
});

describe('Knight Fever (movementOverride)', () => {
  test('generates knight moves for a non-knight piece', () => {
    // Standard starting board representation. Row 0: Black back rank. Row 7: White back rank.
    // Row 6: White pawns.
    const board = [
      ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'],
      ['p', 'p', 'p', 'p', 'p', 'p', 'p', 'p'],
      ['', '', '', '', '', '', '', ''],
      ['', '', '', '', '', '', '', ''],
      ['', '', '', '', '', '', '', ''],
      ['', '', '', '', '', '', '', ''],
      ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P'],
      ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'],
    ];

    const gameState = { board, turn: 'white', castlingRights: { white: { kingSide: true }, black: { kingSide: true } }, moves: [] };
    
    // Test rook on a1 (row 7, col 0). Under Knight Fever it moves like a knight.
    // Offsets from [7, 0]:
    // [5, 1] -> empty
    // [6, 2] -> occupied by White Pawn (blocked, same color)
    // [5, -1] -> off board
    const moves = movementOverride.transformLegalMoves({
      gameState,
      from: { row: 7, col: 0 },
      engineMoves: [],
    });

    expect(moves).toHaveLength(1);
    expect(moves[0]).toEqual({ row: 5, col: 1 });
  });
});

describe('Tiny Queen (movementLimit)', () => {
  test('filters moves exceeding max distance', () => {
    const from = { row: 3, col: 3 };
    const engineMoves = [
      { row: 3, col: 4 }, // dist 1
      { row: 3, col: 5 }, // dist 2
      { row: 3, col: 6 }, // dist 3
      { row: 3, col: 7 }, // dist 4 (exceeds)
      { row: 4, col: 4 }, // dist 1
      { row: 5, col: 5 }, // dist 2
      { row: 6, col: 6 }, // dist 3
      { row: 7, col: 7 }, // dist 4 (exceeds)
    ];

    const rules = { movementLimit: { piece: 'Q', maxDistance: 3 } };

    const filtered = movementLimit.transformLegalMoves({
      from,
      engineMoves,
      rules,
    });

    expect(filtered).toHaveLength(6);
    expect(filtered).not.toContainEqual({ row: 3, col: 7 });
    expect(filtered).not.toContainEqual({ row: 7, col: 7 });
  });
});

describe('Pawn Riot', () => {
  test('generates advances for all unblocked pawns', () => {
    const board = [
      ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'],
      ['p', 'p', 'p', 'p', 'p', 'p', 'p', 'p'],
      ['', '', '', '', '', '', '', ''],
      ['', '', '', '', '', '', '', ''],
      ['', '', '', '', '', '', '', ''],
      ['', '', '', 'p', '', '', '', ''], // Blocked White Pawn at [6, 3] by this black pawn at [5, 3]
      ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P'],
      ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'],
    ];

    const gameState = {
      board,
      turn: 'white',
      castlingRights: { white: { kingSide: false, queenSide: false }, black: { kingSide: false, queenSide: false } },
      moves: [],
    };

    const card = { name: 'Pawn Riot', effect_json: { kind: 'pawn_riot' } };

    const { immediateMoves } = pawnRiot.onPlay({
      card,
      gameState,
      playerColor: 'white',
    });

    // 8 White pawns total. Pawns at c0, c1, c2, c4, c5, c6, c7 are free to advance.
    // Pawn at c3 is blocked by 'p' at [4, 3].
    // So 7 pawns should advance.
    expect(immediateMoves).toHaveLength(7);

    // Verify pawn at column 3 is NOT in immediateMoves
    const col3Move = immediateMoves.find(m => m.from.col === 3);
    expect(col3Move).toBeUndefined();
  });
});
