// File: server/db/cardDefinitions.js
// Single source of truth for UNO X CHESS card definitions.
//
// This module is consumed by:
//   - server/db/seedCards.js  (seeds the card_definitions table)
//   - the client variant layer (via the GET /api/games/cards endpoint, so the
//     client never re-declares cards — see DESIGN PRINCIPLE #1: no duplication)
//
// Each card is a pure data object. Behaviour lives in the client effect engine,
// keyed by `effect_json.kind`. Adding a card here + an effect handler with the
// same `kind` is all it takes to introduce a new card (DESIGN PRINCIPLE #4:
// no giant switch statements — handlers self-register by kind).
//
// Field reference:
//   card_id        unique stable slug (never reuse / rename — it is the FK used
//                  in player_hands, card_plays, game_decks)
//   name           display name
//   description    human-readable rules text shown in the card UI / definitions modal
//   rarity         'common' | 'uncommon' | 'rare'  (drives deck weighting later)
//   card_type      'number' | 'action' | 'rule'    (UI grouping / coarse behaviour)
//   effect_json    machine-readable params the effect engine reads. MUST contain a
//                  `kind` string that maps 1:1 to an effect handler.
//   duration_turns how many turns the effect persists (1 = resolves this turn only)

const CARD_DEFINITIONS = [
  // ===========================================
  // NUMBER CARDS — grant N legal moves this turn
  // (kind: 'bonus_moves', amount = total moves allowed this turn)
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

module.exports = { CARD_DEFINITIONS };
