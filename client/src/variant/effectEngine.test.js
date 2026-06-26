// Tests for the UNO X CHESS effect engine (registry, patch merging, turn state,
// and card onPlay folding). Pure logic — no React, no DOM.

import {
  registerEffect,
  getEffect,
  getEffectForCard,
  registeredKinds,
  __resetRegistry,
  mergePatch,
  emptyDirective,
  createTurnState,
  applyCardOnPlay,
} from './effectEngine';
import { NULL_EFFECT } from './CardEffect';
import { __forceReregister } from './cardEffects';

describe('registry', () => {
  beforeEach(() => __resetRegistry());

  test('registerEffect + getEffect round-trips by kind', () => {
    const e = { kind: 'foo', onPlay: () => ({}) };
    registerEffect(e);
    expect(getEffect('foo')).toBe(e);
    expect(registeredKinds()).toEqual(['foo']);
  });

  test('getEffect falls back to NULL_EFFECT for unknown kind (never undefined)', () => {
    expect(getEffect('does-not-exist')).toBe(NULL_EFFECT);
  });

  test('getEffectForCard resolves via card.effect_json.kind', () => {
    const e = { kind: 'bar', onPlay: () => ({}) };
    registerEffect(e);
    expect(getEffectForCard({ effect_json: { kind: 'bar' } })).toBe(e);
    expect(getEffectForCard({})).toBe(NULL_EFFECT);
    expect(getEffectForCard(null)).toBe(NULL_EFFECT);
  });

  test('registerEffect rejects malformed effects', () => {
    expect(() => registerEffect(null)).toThrow();
    expect(() => registerEffect({})).toThrow();
    expect(() => registerEffect({ kind: '' })).toThrow();
  });

  test('last registration wins for a kind', () => {
    const a = { kind: 'dup', tag: 'a' };
    const b = { kind: 'dup', tag: 'b' };
    registerEffect(a);
    registerEffect(b);
    expect(getEffect('dup')).toBe(b);
  });
});

describe('mergePatch', () => {
  test('ignores undefined / empty patches', () => {
    const acc = emptyDirective();
    expect(mergePatch(acc, undefined)).toBe(acc);
    expect(mergePatch(acc, null)).toBe(acc);
  });

  test('accumulates numeric fields', () => {
    let d = emptyDirective();
    d = mergePatch(d, { bonusMoves: 1 });
    d = mergePatch(d, { bonusMoves: 2 });
    expect(d.bonusMoves).toBe(3);
    d = mergePatch(d, { skipOpponentTurns: 1 });
    expect(d.skipOpponentTurns).toBe(1);
  });

  test('ORs booleans and concatenates arrays/messages', () => {
    let d = emptyDirective();
    d = mergePatch(d, { swapControl: true });
    d = mergePatch(d, { tradeHands: true, message: 'hi' });
    d = mergePatch(d, { immediateMoves: [{ from: [1, 0], to: [2, 0] }], message: 'bye' });
    expect(d.swapControl).toBe(true);
    expect(d.tradeHands).toBe(true);
    expect(d.immediateMoves).toHaveLength(1);
    expect(d.messages).toEqual(['hi', 'bye']);
  });

  test('merges rule objects', () => {
    let d = emptyDirective();
    d = mergePatch(d, { rule: { noSamePieceTwice: true } });
    d = mergePatch(d, { rule: { movementOverride: 'knight' } });
    expect(d.rules).toEqual({ noSamePieceTwice: true, movementOverride: 'knight' });
  });

  test('does not mutate the accumulator', () => {
    const acc = emptyDirective();
    const out = mergePatch(acc, { bonusMoves: 5 });
    expect(acc.bonusMoves).toBe(0);
    expect(out).not.toBe(acc);
  });
});

describe('createTurnState', () => {
  test('a normal turn allows exactly one move', () => {
    const ts = createTurnState('white');
    expect(ts.movesAllowed).toBe(1);
    expect(ts.movesMade).toBe(0);
    expect(ts.cardPlayed).toBe(false);
    expect(ts.playerColor).toBe('white');
  });
});

describe('applyCardOnPlay (with real effects registered)', () => {
  beforeEach(() => {
    __resetRegistry();
    __forceReregister();
  });

  const ctx = { gameState: {}, playerColor: 'white', opponentColor: 'black' };

  test('a Two card grants a total of 2 moves and arms noSamePieceTwice', () => {
    const card = {
      name: 'Two',
      effect_json: { kind: 'bonus_moves', totalMoves: 2, noSamePieceTwice: true },
    };
    const ts0 = createTurnState('white');
    const { directive, turnState } = applyCardOnPlay(card, ctx, ts0);
    expect(directive.bonusMoves).toBe(1); // total 2 = 1 normal + 1 bonus
    expect(turnState.movesAllowed).toBe(2);
    expect(turnState.cardPlayed).toBe(true);
    expect(turnState.rules.noSamePieceTwice).toBe(true);
  });

  test('a Four card grants 4 total moves', () => {
    const card = { name: 'Four', effect_json: { kind: 'bonus_moves', totalMoves: 4 } };
    const { turnState } = applyCardOnPlay(card, ctx, createTurnState('white'));
    expect(turnState.movesAllowed).toBe(4);
  });

  test('Skip sets skipOpponentTurns and does not add moves', () => {
    const card = { name: 'Skip', effect_json: { kind: 'skip_opponent' } };
    const { directive, turnState } = applyCardOnPlay(card, ctx, createTurnState('white'));
    expect(directive.skipOpponentTurns).toBe(1);
    expect(turnState.movesAllowed).toBe(1);
  });

  test('Reverse emits swapControl', () => {
    const card = { name: 'Reverse', effect_json: { kind: 'reverse' } };
    const { directive } = applyCardOnPlay(card, ctx, createTurnState('white'));
    expect(directive.swapControl).toBe(true);
  });

  test('an unknown kind falls back to NULL_EFFECT without throwing', () => {
    const card = { name: 'Mystery', effect_json: { kind: 'totally-unknown' } };
    expect(() => applyCardOnPlay(card, ctx, createTurnState('white'))).not.toThrow();
    const { turnState } = applyCardOnPlay(card, ctx, createTurnState('white'));
    expect(turnState.movesAllowed).toBe(1); // no change
  });
});

describe('bonus_moves beforeMove (no same piece twice)', () => {
  beforeEach(() => {
    __resetRegistry();
    __forceReregister();
  });

  test('first move of the turn is always allowed', () => {
    const effect = getEffect('bonus_moves');
    const ts = { rules: { noSamePieceTwice: true } };
    expect(effect.beforeMove({ turnState: ts, from: [1, 4], lastMovedPieceKey: null }))
      .toEqual({ allow: true });
  });

  test('moving the same piece consecutively is vetoed', () => {
    const effect = getEffect('bonus_moves');
    const ts = { rules: { noSamePieceTwice: true } };
    const res = effect.beforeMove({ turnState: ts, from: [3, 3], lastMovedPieceKey: '3,3' });
    expect(res.allow).toBe(false);
    expect(res.reason).toMatch(/same piece/i);
  });

  test('moving a different piece is allowed', () => {
    const effect = getEffect('bonus_moves');
    const ts = { rules: { noSamePieceTwice: true } };
    expect(effect.beforeMove({ turnState: ts, from: [1, 0], lastMovedPieceKey: '3,3' }))
      .toEqual({ allow: true });
  });

  test('rule inactive -> no opinion (undefined)', () => {
    const effect = getEffect('bonus_moves');
    expect(effect.beforeMove({ turnState: { rules: {} }, from: [3, 3], lastMovedPieceKey: '3,3' }))
      .toBeUndefined();
  });
});

describe('registerAllEffects registers every declared kind', () => {
  test('all card kinds resolve to a real (non-null) effect', () => {
    __resetRegistry();
    __forceReregister(); // resets the one-time guard so registration re-runs after reset
    const kinds = [
      'bonus_moves',
      'skip_opponent',
      'reverse',
      'trade_hands',
      'movement_override',
      'movement_limit',
      'pawn_riot',
    ];
    for (const k of kinds) {
      expect(getEffect(k)).not.toBe(NULL_EFFECT);
      expect(getEffect(k).kind).toBe(k);
    }
  });
});
