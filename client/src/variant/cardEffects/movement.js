// File: client/src/variant/cardEffects/movement.js
//
// Movement-rule effects. These declare a turn-scoped `rule` in onPlay and do the
// real work in transformLegalMoves, which the variant layer calls with the chess
// engine's legal-move list for a square and may replace/filter (DESIGN PRINCIPLE
// #1: we post-process the engine's output, we don't edit the engine).
//
// Full transformLegalMoves logic (knight-pattern generation, distance filtering,
// pawn riot) is implemented in Milestone 7; for now onPlay records the rule so the
// registry is complete and the intent is testable.
//
//   'movement_override' (pattern: 'knight')  -> Knight Fever
//   'movement_limit'    (piece, maxDistance) -> Tiny Queen
//   'pawn_riot'                               -> every pawn advances one square now

export const movementOverride = {
  kind: 'movement_override',
  onPlay: ({ card }) => {
    const pattern = (card.effect_json && card.effect_json.pattern) || 'knight';
    return {
      rule: { movementOverride: pattern },
      message: `${card.name}: all your pieces move like a ${pattern} this turn.`,
    };
  },
  // transformLegalMoves implemented in M7.
};

export const movementLimit = {
  kind: 'movement_limit',
  onPlay: ({ card }) => {
    const { piece = 'Q', maxDistance = 3 } = card.effect_json || {};
    return {
      rule: { movementLimit: { piece, maxDistance } },
      message: `${card.name}: your ${piece} may move at most ${maxDistance} squares this turn.`,
    };
  },
  // transformLegalMoves implemented in M7.
};

export const pawnRiot = {
  kind: 'pawn_riot',
  onPlay: ({ card }) => ({
    // immediateMoves are computed by the variant layer (needs the board); we flag
    // the intent here. Engine wiring in M7.
    rule: { pawnRiot: true },
    message: `${card.name}: every pawn that can advance does so now.`,
  }),
};
