// File: client/src/variant/deck.test.js
// Unit tests for card definition and deck management.

import { generateDeck, drawCard } from './deck';
import { CARD_DEFINITIONS } from './cardDefinitions';

describe('deck generation', () => {
  test('generates deck with expected size and rarity counts', () => {
    const deck = generateDeck(42);

    // Compute expected size:
    // Common: number_2, draw_two (2 cards * 4 = 8)
    // Uncommon: number_3, skip, trade_hands, tiny_queen, pawn_riot (5 cards * 2 = 10)
    // Rare: number_4, draw_four, reverse, knight_fever (4 cards * 1 = 4)
    // Total = 8 + 10 + 4 = 22
    let expectedTotal = 0;
    CARD_DEFINITIONS.forEach(card => {
      if (card.rarity === 'common') expectedTotal += 4;
      else if (card.rarity === 'uncommon') expectedTotal += 2;
      else if (card.rarity === 'rare') expectedTotal += 1;
    });

    expect(deck).toHaveLength(expectedTotal);

    // Verify all cards have instance_id
    deck.forEach(c => {
      expect(c.instance_id).toBeDefined();
    });
  });

  test('deck shuffling is deterministic with the same seed', () => {
    const deck1 = generateDeck(12345);
    const deck2 = generateDeck(12345);
    expect(deck1).toEqual(deck2);
  });

  test('deck shuffling yields different order for different seeds', () => {
    const deck1 = generateDeck(11111);
    const deck2 = generateDeck(22222);
    // While theoretically they could be identical, practically they should differ.
    const order1 = deck1.map(c => c.card_id);
    const order2 = deck2.map(c => c.card_id);
    expect(order1).not.toEqual(order2);
  });
});

describe('drawing cards', () => {
  test('drawing adds card to hand and removes from deck', () => {
    const deck = generateDeck(100);
    const initialDeckSize = deck.length;
    const hand = [];

    const { deck: d1, hand: h1, drawnCard } = drawCard(deck, hand, 5);
    expect(h1).toHaveLength(1);
    expect(h1[0]).toBe(drawnCard);
    expect(d1).toHaveLength(initialDeckSize - 1);
  });

  test('drawing respects hand size limit', () => {
    const deck = generateDeck(100);
    const fullHand = deck.slice(0, 5);
    const remainingDeck = deck.slice(5);

    const { deck: d1, hand: h1, drawnCard } = drawCard(remainingDeck, fullHand, 5);
    expect(h1).toHaveLength(5);
    expect(h1).toEqual(fullHand); // unchanged
    expect(d1).toEqual(remainingDeck); // unchanged
    expect(drawnCard).toBeNull();
  });

  test('drawing handles empty deck gracefully', () => {
    const emptyDeck = [];
    const hand = [{ card_id: 'number_2' }];

    const { deck: d1, hand: h1, drawnCard } = drawCard(emptyDeck, hand, 5);
    expect(h1).toEqual(hand);
    expect(d1).toEqual([]);
    expect(drawnCard).toBeNull();
  });
});
