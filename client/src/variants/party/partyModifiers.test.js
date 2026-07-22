// Tests for Party Chess modifiers (pure).

import {
  extraQueen, bonusTurn, gift, PARTY_MODIFIERS, offerChoices,
} from './partyModifiers';
import { createPRNG } from '../../platform/prng';

function emptyBoard() { return Array.from({ length: 8 }, () => Array(8).fill('')); }

describe('extra queen', () => {
  test('adds a queen of the chooser colour on an empty square', () => {
    const b = emptyBoard();
    b[7][4] = 'K'; b[0][4] = 'k';
    extraQueen.apply(b, createPRNG(3), { chooser: 'white' });
    let queens = 0;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (b[r][c] === 'Q') queens++;
    expect(queens).toBe(1);
  });
  test('black chooser gets a lowercase queen', () => {
    const b = emptyBoard();
    extraQueen.apply(b, createPRNG(1), { chooser: 'black' });
    let q = 0;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (b[r][c] === 'q') q++;
    expect(q).toBe(1);
  });
});

describe('gift', () => {
  test('promotes one of the chooser’s pawns to a queen', () => {
    const b = emptyBoard();
    b[6][0] = 'P'; b[6][1] = 'P';
    gift.apply(b, createPRNG(2), { chooser: 'white' });
    const queens = b.flat().filter(x => x === 'Q').length;
    const pawns = b.flat().filter(x => x === 'P').length;
    expect(queens).toBe(1);
    expect(pawns).toBe(1);
  });
  test('no-op message when the chooser has no pawns', () => {
    const b = emptyBoard();
    expect(gift.apply(b, createPRNG(2), { chooser: 'white' })).toMatch(/no pawns/i);
  });
});

describe('bonus turn', () => {
  test('is a grant modifier and mutates nothing', () => {
    expect(bonusTurn.kind).toBe('grant');
    expect(bonusTurn.grant).toBe('bonus_move');
    const b = emptyBoard(); b[3][3] = 'r';
    const before = b.map(row => [...row]);
    bonusTurn.apply();
    expect(b).toEqual(before);
  });
});

describe('offerChoices', () => {
  test('returns 3 distinct modifiers from the party pool', () => {
    const opts = offerChoices(createPRNG(7), 3);
    expect(opts).toHaveLength(3);
    expect(new Set(opts.map(o => o.id)).size).toBe(3);
    opts.forEach(o => expect(PARTY_MODIFIERS).toContain(o));
  });
  test('excludes Meteor from the party pool (kept light)', () => {
    expect(PARTY_MODIFIERS.find(m => m.id === 'meteor')).toBeUndefined();
  });
  test('deterministic for a given seed', () => {
    const a = offerChoices(createPRNG(9), 3).map(m => m.id);
    const b = offerChoices(createPRNG(9), 3).map(m => m.id);
    expect(a).toEqual(b);
  });
});
