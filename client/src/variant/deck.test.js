// File: client/src/variant/deck.test.js
// Unit tests for deck generation and drawing. The catalog is passed in (fetched
// from the server at runtime), so tests use a self-contained fixture.

import { generateDeck, drawCard } from './deck';

// Fixture: 1 common (x4), 1 uncommon (x2), 1 rare (x1) -> 7 cards total.
const CATALOG = [
  { card_id: 'c1', rarity: 'common', effect_json: { kind: 'bonus_moves' } },
  { card_id: 'u1', rarity: 'uncommon', effect_json: { kind: 'skip_opponent' } },
  { card_id: 'r1', rarity: 'rare', effect_json: { kind: 'reverse' } },
];
const EXPECTED_TOTAL = 4 + 2 + 1;

describe('deck generation', () => {
  test('generates deck with expected size and rarity counts', () => {
    const deck = generateDeck(42, CATALOG);
    expect(deck).toHaveLength(EXPECTED_TOTAL);
    deck.forEach(c => expect(c.instance_id).toBeDefined());
    // instance_ids are unique
    const ids = new Set(deck.map(c => c.instance_id));
    expect(ids.size).toBe(EXPECTED_TOTAL);
  });

  test('unknown/missing rarity contributes zero copies', () => {
    const deck = generateDeck(1, [{ card_id: 'x', rarity: 'legendary', effect_json: {} }]);
    expect(deck).toHaveLength(0);
  });

  test('empty catalog yields an empty deck', () => {
    expect(generateDeck(1, [])).toHaveLength(0);
    expect(generateDeck(1)).toHaveLength(0); // default catalog = []
  });

  test('deck shuffling is deterministic with the same seed', () => {
    expect(generateDeck(12345, CATALOG)).toEqual(generateDeck(12345, CATALOG));
  });

  test('deck shuffling yields different order for different seeds', () => {
    // Use a larger catalog so a reordering is practically guaranteed.
    const big = Array.from({ length: 10 }, (_, i) => ({
      card_id: `k${i}`, rarity: 'common', effect_json: {},
    }));
    const order1 = generateDeck(11111, big).map(c => c.instance_id);
    const order2 = generateDeck(22222, big).map(c => c.instance_id);
    expect(order1).not.toEqual(order2);
  });
});

describe('drawing cards', () => {
  test('drawing adds card to hand and removes from deck', () => {
    const deck = generateDeck(100, CATALOG);
    const initialDeckSize = deck.length;
    const { deck: d1, hand: h1, drawnCard } = drawCard(deck, [], 5);
    expect(h1).toHaveLength(1);
    expect(h1[0]).toBe(drawnCard);
    expect(d1).toHaveLength(initialDeckSize - 1);
  });

  test('drawing respects hand size limit', () => {
    const deck = generateDeck(100, CATALOG);
    const fullHand = deck.slice(0, 5);
    const remainingDeck = deck.slice(5);
    const { deck: d1, hand: h1, drawnCard } = drawCard(remainingDeck, fullHand, 5);
    expect(h1).toHaveLength(5);
    expect(h1).toEqual(fullHand);
    expect(d1).toEqual(remainingDeck);
    expect(drawnCard).toBeNull();
  });

  test('drawing handles empty deck gracefully', () => {
    const hand = [{ card_id: 'number_2' }];
    const { deck: d1, hand: h1, drawnCard } = drawCard([], hand, 5);
    expect(h1).toEqual(hand);
    expect(d1).toEqual([]);
    expect(drawnCard).toBeNull();
  });

  test('drawCard does not mutate its inputs', () => {
    const deck = generateDeck(7, CATALOG);
    const deckCopy = [...deck];
    const hand = [];
    drawCard(deck, hand, 5);
    expect(deck).toEqual(deckCopy); // original deck unchanged
    expect(hand).toHaveLength(0);   // original hand unchanged
  });
});
