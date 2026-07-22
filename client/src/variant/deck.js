// File: client/src/variant/deck.js
// Deterministic deck generation, shuffling, and drawing logic.

import { CARD_DEFINITIONS } from './cardDefinitions';

/**
 * Simple Linear Congruential Generator (LCG) for deterministic PRNG.
 * Safe, fast, and does not require third-party libraries.
 * @param {number} seed
 * @returns {function} random generator returning a float [0, 1)
 */
export function createPRNG(seed) {
  let s = seed;
  return function () {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

/**
 * Shuffles an array in place (purely cloned) using the provided PRNG.
 * @param {Array} array
 * @param {function} prng
 * @returns {Array} shuffled copy of the array
 */
export function shuffle(array, prng) {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(prng() * (i + 1));
    const temp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = temp;
  }
  return shuffled;
}

/**
 * Generates a full game deck of cards, weighted by rarity and shuffled with a seed.
 *   - Common: 4 copies
 *   - Uncommon: 2 copies
 *   - Rare: 1 copy
 * @param {number} seed
 * @returns {Array} List of card instances, each with a unique instance_id
 */
export function generateDeck(seed = 12345) {
  const rawDeck = [];
  let instanceCounter = 0;

  for (const cardDef of CARD_DEFINITIONS) {
    let count = 0;
    if (cardDef.rarity === 'common') count = 4;
    else if (cardDef.rarity === 'uncommon') count = 2;
    else if (cardDef.rarity === 'rare') count = 1;

    for (let i = 0; i < count; i++) {
      rawDeck.push({
        ...cardDef,
        // Unique ID for this card instance in the deck/hand
        instance_id: `${cardDef.card_id}_${instanceCounter++}`,
      });
    }
  }

  const prng = createPRNG(seed);
  return shuffle(rawDeck, prng);
}

/**
 * Pure helper to draw a card from a deck into a player's hand.
 * Respects maxHandSize. If hand is already full, returns the deck/hand unchanged.
 * @param {Array} deck
 * @param {Array} hand
 * @param {number} maxHandSize
 * @returns {{ deck: Array, hand: Array, drawnCard: object|null }}
 */
export function drawCard(deck, hand, maxHandSize = 5) {
  if (hand.length >= maxHandSize) {
    return { deck, hand, drawnCard: null };
  }
  if (deck.length === 0) {
    return { deck, hand, drawnCard: null };
  }
  const nextDeck = [...deck];
  const drawnCard = nextDeck.shift();
  const nextHand = [...hand, drawnCard];
  return { deck: nextDeck, hand: nextHand, drawnCard };
}
