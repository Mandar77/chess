// File: client/src/variants/randomizer/events.js
//
// Pure event definitions for Randomizer Chess. Each event is a pure function
// (board, rng, ctx) that MUTATES the board and returns a short description. `rng` is
// a seeded PRNG returning [0,1) so events are deterministic and testable. Events
// never touch the chess engine; the runtime applies them between turns via the same
// board-mutation seam Royale uses.
//
// A couple of design decisions (documented in the rulebook):
//   - Events never remove a KING (that would end the game arbitrarily), except the
//     board-wide ones that relocate rather than destroy.
//   - 'knight_only' is a MOVEMENT event: it sets a flag the runtime reads in
//     transformLegalMoves for the next turn (it has no board mutation), so it's
//     represented as a rule event, not a board event.

// ---- helpers ----
function allPieces(board, predicate) {
  const out = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p !== '' && (!predicate || predicate(p, r, c))) out.push({ piece: p, row: r, col: c });
    }
  }
  return out;
}
function emptySquares(board) {
  const out = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (!board[r][c]) out.push({ row: r, col: c });
  return out;
}
function isKing(p) { return p === 'K' || p === 'k'; }
function pick(rng, arr) { return arr.length ? arr[Math.floor(rng() * arr.length)] : null; }

// ---- events ----

// Rotate the board 180°. Pieces keep their letters (colours unchanged), positions
// mirror. Purely spatial — always legal, never destroys anything.
export const boardRotation = {
  id: 'board_rotation',
  name: 'Board Rotation',
  icon: '🔄',
  describe: 'The board rotated 180°!',
  apply(board) {
    const snapshot = board.map(row => [...row]);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        board[r][c] = snapshot[7 - r][7 - c];
      }
    }
    return 'The board rotated 180°.';
  },
};

// Teleport one random non-king piece to a random empty square.
export const randomTeleport = {
  id: 'random_teleport',
  name: 'Teleport',
  icon: '✨',
  describe: 'A random piece teleported!',
  apply(board, rng) {
    const movable = allPieces(board, p => !isKing(p));
    const empties = emptySquares(board);
    const piece = pick(rng, movable);
    const dest = pick(rng, empties);
    if (!piece || !dest) return 'Teleport fizzled (no valid target).';
    board[dest.row][dest.col] = piece.piece;
    board[piece.row][piece.col] = '';
    return `A ${piece.piece} teleported.`;
  },
};

// Promote a random pawn to a random piece (Q/R/B/N).
export const randomPromotion = {
  id: 'random_promotion',
  name: 'Random Promotion',
  icon: '🎲',
  describe: 'A random pawn was promoted!',
  apply(board, rng) {
    const pawns = allPieces(board, p => p === 'P' || p === 'p');
    const target = pick(rng, pawns);
    if (!target) return 'No pawns to promote.';
    const isWhite = target.piece === 'P';
    const choices = isWhite ? ['Q', 'R', 'B', 'N'] : ['q', 'r', 'b', 'n'];
    const to = pick(rng, choices);
    board[target.row][target.col] = to;
    return `A pawn was promoted to ${to}.`;
  },
};

// Swap the positions of two random (non-king) pieces of any colour.
export const pieceSwap = {
  id: 'piece_swap',
  name: 'Piece Swap',
  icon: '🔀',
  describe: 'Two pieces swapped places!',
  apply(board, rng) {
    const pieces = allPieces(board, p => !isKing(p));
    if (pieces.length < 2) return 'Not enough pieces to swap.';
    const a = pick(rng, pieces);
    let b = pick(rng, pieces);
    let guard = 0;
    while (b && a && b.row === a.row && b.col === a.col && guard++ < 10) b = pick(rng, pieces);
    if (!a || !b) return 'Swap fizzled.';
    board[a.row][a.col] = b.piece;
    board[b.row][b.col] = a.piece;
    return `A ${a.piece} and a ${b.piece} swapped places.`;
  },
};

// Gravity: every piece "falls" toward the bottom of the board (higher row index),
// stacking without changing column. Kings fall too (they never leave the board).
export const gravity = {
  id: 'gravity',
  name: 'Gravity',
  icon: '⬇️',
  describe: 'Gravity pulled every piece down!',
  apply(board) {
    for (let c = 0; c < 8; c++) {
      const column = [];
      for (let r = 0; r < 8; r++) if (board[r][c]) column.push(board[r][c]);
      for (let r = 0; r < 8; r++) board[r][c] = '';
      let r = 7;
      for (let i = column.length - 1; i >= 0; i--) board[r--][c] = column[i];
    }
    return 'Gravity pulled every piece downward.';
  },
};

// Meteor: destroy one random non-king piece.
export const meteor = {
  id: 'meteor',
  name: 'Meteor Strike',
  icon: '☄️',
  describe: 'A meteor struck a piece!',
  apply(board, rng) {
    const targets = allPieces(board, p => !isKing(p));
    const t = pick(rng, targets);
    if (!t) return 'The meteor missed (only kings remain).';
    board[t.row][t.col] = '';
    return `A meteor destroyed a ${t.piece}.`;
  },
};

// Knight-only turn: a RULE event (no board mutation). The runtime reads this to make
// every piece move like a knight for the next turn (via transformLegalMoves).
export const knightOnly = {
  id: 'knight_only',
  name: 'Knight Fever',
  icon: '🐴',
  describe: 'Every piece moves like a knight next turn!',
  rule: 'knight_only', // signals the runtime; apply() is a no-op board-wise
  apply() {
    return 'Next turn, every piece moves like a knight.';
  },
};

// The event pool Randomizer draws from.
export const RANDOMIZER_EVENTS = [
  boardRotation,
  randomTeleport,
  randomPromotion,
  pieceSwap,
  gravity,
  meteor,
  knightOnly,
];

/** Pick the next event id from the pool using the rng (pure). */
export function pickEvent(rng, pool = RANDOMIZER_EVENTS) {
  return pick(rng, pool);
}

/** Look up an event by id. */
export function eventById(id, pool = RANDOMIZER_EVENTS) {
  return pool.find(e => e.id === id) || null;
}
