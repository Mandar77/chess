// File: client/src/variant/cardDefinitions.js
// Client-side static definitions of all cards in UNO X CHESS.
// Matches server/db/cardDefinitions.js exactly.

export const CARD_DEFINITIONS = [
  // ===========================================
  // NUMBER CARDS — grant N legal moves this turn
  // ===========================================
  {
    card_id: 'number_2',
    name: 'Two',
    description: 'Make 2 legal moves this turn. You cannot move the same piece twice in a row, and checkmate still ends the game immediately.',
    rarity: 'common',
    card_type: 'number',
    effect_json: { kind: 'bonus_moves', totalMoves: 2, noSamePieceTwice: true },
    duration_turns: 1,
  },
  {
    card_id: 'number_3',
    name: 'Three',
    description: 'Make 3 legal moves this turn. You cannot move the same piece twice in a row.',
    rarity: 'uncommon',
    card_type: 'number',
    effect_json: { kind: 'bonus_moves', totalMoves: 3, noSamePieceTwice: true },
    duration_turns: 1,
  },
  {
    card_id: 'number_4',
    name: 'Four',
    description: 'Make 4 legal moves this turn. You cannot move the same piece twice in a row.',
    rarity: 'rare',
    card_type: 'number',
    effect_json: { kind: 'bonus_moves', totalMoves: 4, noSamePieceTwice: true },
    duration_turns: 1,
  },

  // ===========================================
  // ACTION CARDS — UNO-flavoured turn / hand effects
  // ===========================================
  {
    card_id: 'draw_two',
    name: 'Draw Two',
    description: 'Gain 2 additional legal moves this turn (3 total).',
    rarity: 'common',
    card_type: 'action',
    effect_json: { kind: 'bonus_moves', totalMoves: 3, noSamePieceTwice: true },
    duration_turns: 1,
  },
  {
    card_id: 'draw_four',
    name: 'Draw Four',
    description: 'Gain 4 additional legal moves this turn (5 total).',
    rarity: 'rare',
    card_type: 'action',
    effect_json: { kind: 'bonus_moves', totalMoves: 5, noSamePieceTwice: true },
    duration_turns: 1,
  },
  {
    card_id: 'skip',
    name: 'Skip',
    description: 'Your opponent loses their next turn.',
    rarity: 'uncommon',
    card_type: 'action',
    effect_json: { kind: 'skip_opponent' },
    duration_turns: 1,
  },
  {
    card_id: 'reverse',
    name: 'Reverse',
    description: 'The board rotates 180°. You now control the opponent’s pieces and continue from their position. Intentionally chaotic.',
    rarity: 'rare',
    card_type: 'action',
    effect_json: { kind: 'reverse' },
    duration_turns: 1,
  },
  {
    card_id: 'trade_hands',
    name: 'Trade Hands',
    description: 'Swap your hand of cards with your opponent.',
    rarity: 'uncommon',
    card_type: 'action',
    effect_json: { kind: 'trade_hands' },
    duration_turns: 1,
  },

  // ===========================================
  // RULE CARDS — temporarily change movement rules
  // ===========================================
  {
    card_id: 'knight_fever',
    name: 'Knight Fever',
    description: 'For your turn, all of your pieces move like knights.',
    rarity: 'rare',
    card_type: 'rule',
    effect_json: { kind: 'movement_override', pattern: 'knight' },
    duration_turns: 1,
  },
  {
    card_id: 'tiny_queen',
    name: 'Tiny Queen',
    description: 'Your queen may move at most 3 squares in any direction this turn.',
    rarity: 'uncommon',
    card_type: 'rule',
    effect_json: { kind: 'movement_limit', piece: 'Q', maxDistance: 3 },
    duration_turns: 1,
  },
  {
    card_id: 'pawn_riot',
    name: 'Pawn Riot',
    description: 'Every one of your pawns that can legally advance one square does so immediately.',
    rarity: 'uncommon',
    card_type: 'rule',
    effect_json: { kind: 'pawn_riot' },
    duration_turns: 1,
  },
];
