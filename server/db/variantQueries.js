// File: server/db/variantQueries.js
// Database query functions for UNO X CHESS variant

const { pool } = require('./init');

// ===========================================
// CARD DEFINITION QUERIES
// ===========================================

/**
 * Get a card definition by ID
 */
const getCardDefinition = async (cardId) => {
  const result = await pool.query(
    'SELECT * FROM card_definitions WHERE card_id = $1',
    [cardId]
  );
  return result.rows[0];
};

/**
 * Get all card definitions
 */
const getAllCardDefinitions = async () => {
  const result = await pool.query(
    'SELECT * FROM card_definitions ORDER BY rarity, name'
  );
  return result.rows;
};

// ===========================================
// GAME DECK QUERIES
// ===========================================

/**
 * Create a new game deck
 */
const createGameDeck = async (gameId, deckArray) => {
  const result = await pool.query(
    `INSERT INTO game_decks (game_id, deck, discard_pile) 
     VALUES ($1, $2, $3) 
     RETURNING *`,
    [gameId, JSON.stringify(deckArray), JSON.stringify([])]
  );
  return result.rows[0];
};

/**
 * Get game deck
 */
const getGameDeck = async (gameId) => {
  const result = await pool.query(
    'SELECT * FROM game_decks WHERE game_id = $1',
    [gameId]
  );
  return result.rows[0];
};

/**
 * Draw a card from deck
 */
const drawCardFromDeck = async (gameId) => {
  const deckRecord = await getGameDeck(gameId);
  if (!deckRecord) throw new Error('Game deck not found');

  const deck = deckRecord.deck;
  if (deck.length === 0) {
    throw new Error('Deck is empty');
  }

  const card = deck.pop();
  
  await pool.query(
    'UPDATE game_decks SET deck = $1, updated_at = CURRENT_TIMESTAMP WHERE game_id = $2',
    [JSON.stringify(deck), gameId]
  );

  return card;
};

/**
 * Add card to discard pile
 */
const addToDiscardPile = async (gameId, cardId) => {
  const deckRecord = await getGameDeck(gameId);
  if (!deckRecord) throw new Error('Game deck not found');

  const discardPile = deckRecord.discard_pile;
  discardPile.push(cardId);

  await pool.query(
    'UPDATE game_decks SET discard_pile = $1, updated_at = CURRENT_TIMESTAMP WHERE game_id = $2',
    [JSON.stringify(discardPile), gameId]
  );
};

/**
 * Reshuffle discard pile into deck
 */
const reshuffleDiscardIntoDeck = async (gameId) => {
  const deckRecord = await getGameDeck(gameId);
  if (!deckRecord) throw new Error('Game deck not found');

  const combinedDeck = [...deckRecord.deck, ...deckRecord.discard_pile];

  // Fisher-Yates shuffle. NOTE: this is server-authoritative randomness — the
  // resulting order is persisted to game_decks.deck, so it remains reproducible on
  // reconnect. The INITIAL deck (built client-side for local/AI in Milestone 3) is
  // instead seeded from games.variant_seed for deterministic replay; the two paths
  // are deliberately distinct (see analysis: determinism vs variant_seed).
  for (let i = combinedDeck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [combinedDeck[i], combinedDeck[j]] = [combinedDeck[j], combinedDeck[i]];
  }

  await pool.query(
    `UPDATE game_decks 
     SET deck = $1, discard_pile = $2, updated_at = CURRENT_TIMESTAMP 
     WHERE game_id = $3`,
    [JSON.stringify(combinedDeck), JSON.stringify([]), gameId]
  );
};

// ===========================================
// PLAYER HAND QUERIES
// ===========================================

/**
 * Create a player hand
 */
const createPlayerHand = async (gameId, playerId) => {
  const result = await pool.query(
    `INSERT INTO player_hands (game_id, player_id, cards) 
     VALUES ($1, $2, $3) 
     RETURNING *`,
    [gameId, playerId, JSON.stringify([])]
  );
  return result.rows[0];
};

/**
 * Get player hand
 */
const getPlayerHand = async (gameId, playerId) => {
  const result = await pool.query(
    'SELECT * FROM player_hands WHERE game_id = $1 AND player_id = $2',
    [gameId, playerId]
  );
  return result.rows[0];
};

/**
 * Add card to player hand
 */
const addCardToHand = async (gameId, playerId, cardId) => {
  const hand = await getPlayerHand(gameId, playerId);
  if (!hand) throw new Error('Player hand not found');

  const cards = hand.cards;
  cards.push(cardId);

  // Limit hand to 5 cards (remove oldest if over)
  if (cards.length > 5) {
    cards.shift();
  }

  await pool.query(
    `UPDATE player_hands 
     SET cards = $1, updated_at = CURRENT_TIMESTAMP 
     WHERE game_id = $2 AND player_id = $3`,
    [JSON.stringify(cards), gameId, playerId]
  );

  return cards;
};

/**
 * Remove card from player hand
 */
const removeCardFromHand = async (gameId, playerId, cardIndex) => {
  const hand = await getPlayerHand(gameId, playerId);
  if (!hand) throw new Error('Player hand not found');

  const cards = hand.cards;
  if (cardIndex < 0 || cardIndex >= cards.length) {
    throw new Error('Invalid card index');
  }

  cards.splice(cardIndex, 1);

  await pool.query(
    `UPDATE player_hands 
     SET cards = $1, updated_at = CURRENT_TIMESTAMP 
     WHERE game_id = $2 AND player_id = $3`,
    [JSON.stringify(cards), gameId, playerId]
  );

  return cards;
};

/**
 * Swap hands between two players
 */
const swapPlayerHands = async (gameId, player1Id, player2Id) => {
  const hand1 = await getPlayerHand(gameId, player1Id);
  const hand2 = await getPlayerHand(gameId, player2Id);
  
  if (!hand1 || !hand2) throw new Error('Player hands not found');

  // Swap cards
  await pool.query(
    `UPDATE player_hands SET cards = $1 WHERE game_id = $2 AND player_id = $3`,
    [JSON.stringify(hand2.cards), gameId, player1Id]
  );

  await pool.query(
    `UPDATE player_hands SET cards = $1 WHERE game_id = $2 AND player_id = $3`,
    [JSON.stringify(hand1.cards), gameId, player2Id]
  );

  return { hand1: hand2.cards, hand2: hand1.cards };
};

// ===========================================
// ACTIVE EFFECTS QUERIES
// ===========================================
// Effects are scoped to a SIDE (target_color: 'white' | 'black'), not a user id,
// because in local/AI games the opponent is not a row in `users`. Durations are
// decremented only when that side actually takes a turn (see decrementEffectsForColor),
// which fixes the "decrement every effect on every half-move" bug. playerId is kept
// as an optional audit field (who played the card).

/**
 * Apply an effect targeting a side.
 */
const applyEffect = async (gameId, targetColor, effectType, effectData, turnsRemaining, appliedTurnNumber, playerId = null) => {
  const result = await pool.query(
    `INSERT INTO game_effects
     (game_id, player_id, target_color, effect_type, effect_data, turns_remaining, applied_turn_number)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [gameId, playerId, targetColor, effectType, JSON.stringify(effectData), turnsRemaining, appliedTurnNumber]
  );
  return result.rows[0];
};

/**
 * Get active effects targeting a side.
 */
const getEffectsForColor = async (gameId, targetColor) => {
  const result = await pool.query(
    `SELECT * FROM game_effects
     WHERE game_id = $1 AND target_color = $2 AND turns_remaining > 0
     ORDER BY created_at ASC`,
    [gameId, targetColor]
  );
  return result.rows;
};

/**
 * Decrement durations for one side's effects and delete the expired ones.
 * Call this when `targetColor` is about to start (or has just finished) a turn,
 * so per-side durations expire on the correct cadence.
 */
const decrementEffectsForColor = async (gameId, targetColor) => {
  await pool.query(
    `UPDATE game_effects
     SET turns_remaining = turns_remaining - 1, updated_at = CURRENT_TIMESTAMP
     WHERE game_id = $1 AND target_color = $2`,
    [gameId, targetColor]
  );

  await pool.query(
    `DELETE FROM game_effects
     WHERE game_id = $1 AND target_color = $2 AND turns_remaining <= 0`,
    [gameId, targetColor]
  );
};

/**
 * Clear all effects for a game (e.g. on game over / reset).
 */
const clearGameEffects = async (gameId) => {
  await pool.query(
    `DELETE FROM game_effects WHERE game_id = $1`,
    [gameId]
  );
};

// ===========================================
// CARD PLAY HISTORY QUERIES
// ===========================================

/**
 * Log a card play
 */
const logCardPlay = async (gameId, playerId, cardId, turnNumber, result, effectDetails) => {
  const resultRecord = await pool.query(
    `INSERT INTO card_plays 
     (game_id, player_id, card_id, turn_number, result, effect_details) 
     VALUES ($1, $2, $3, $4, $5, $6) 
     RETURNING *`,
    [gameId, playerId, cardId, turnNumber, result, JSON.stringify(effectDetails || {})]
  );
  return resultRecord.rows[0];
};

/**
 * Get card play history for a game
 */
const getGameCardPlayHistory = async (gameId) => {
  const result = await pool.query(
    `SELECT * FROM card_plays 
     WHERE game_id = $1 
     ORDER BY played_at ASC`,
    [gameId]
  );
  return result.rows;
};

module.exports = {
  // Card definitions
  getCardDefinition,
  getAllCardDefinitions,
  
  // Game decks
  createGameDeck,
  getGameDeck,
  drawCardFromDeck,
  addToDiscardPile,
  reshuffleDiscardIntoDeck,
  
  // Player hands
  createPlayerHand,
  getPlayerHand,
  addCardToHand,
  removeCardFromHand,
  swapPlayerHands,
  
  // Active effects (scoped by side / target_color)
  applyEffect,
  getEffectsForColor,
  decrementEffectsForColor,
  clearGameEffects,

  // Card play history
  logCardPlay,
  getGameCardPlayHistory
};
