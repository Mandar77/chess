// Tests for Power Chess abilities + cooldown state machine (pure).

import {
  ABILITIES, abilityForPiece, initCooldowns, isReady, trigger, tick, resetAll,
} from './abilities';

function emptyBoard() {
  return Array.from({ length: 8 }, () => Array(8).fill(''));
}

describe('ability catalogue', () => {
  test('every standard piece type has an ability', () => {
    for (const t of ['p', 'n', 'b', 'r', 'q', 'k']) {
      expect(ABILITIES[t]).toBeDefined();
      expect(typeof ABILITIES[t].cooldown).toBe('number');
    }
  });
  test('abilityForPiece resolves by any case', () => {
    expect(abilityForPiece('P').id).toBe('sprint');
    expect(abilityForPiece('n').id).toBe('leap');
    expect(abilityForPiece('')).toBeNull();
    expect(abilityForPiece(null)).toBeNull();
  });
});

describe('Sprint (pawn) extra moves', () => {
  test('adds a two-square advance from a non-start rank when both squares empty', () => {
    const b = emptyBoard();
    b[4][3] = 'P'; // white pawn mid-board
    const extra = ABILITIES.p.extraMoves(b, { row: 4, col: 3 }, true);
    expect(extra).toContainEqual({ row: 2, col: 3, type: 'normal' });
  });
  test('blocked if an intervening or landing square is occupied', () => {
    const b = emptyBoard();
    b[4][3] = 'P';
    b[3][3] = 'p'; // blocker directly ahead
    expect(ABILITIES.p.extraMoves(b, { row: 4, col: 3 }, true)).toHaveLength(0);
  });
});

describe('Leap (knight) extra moves', () => {
  test('reaches any square within distance 2 onto empty/enemy, not friendly', () => {
    const b = emptyBoard();
    b[4][4] = 'N';
    b[4][6] = 'P'; // friendly at distance 2 — excluded
    b[2][2] = 'p'; // enemy at distance 2 — capture
    const extra = ABILITIES.n.extraMoves(b, { row: 4, col: 4 }, true);
    const set = new Set(extra.map(m => `${m.row},${m.col}`));
    expect(set.has('4,6')).toBe(false);
    expect(set.has('2,2')).toBe(true);
    expect(set.has('5,5')).toBe(true); // distance 1 empty
    // All within Chebyshev distance 2, excluding self and the friendly square.
    extra.forEach(m => {
      expect(Math.max(Math.abs(m.row - 4), Math.abs(m.col - 4))).toBeLessThanOrEqual(2);
    });
  });
});

describe('cooldown state machine', () => {
  test('init: all abilities ready for both colours', () => {
    const cd = initCooldowns();
    for (const color of ['white', 'black']) {
      for (const a of Object.values(ABILITIES)) {
        expect(isReady(cd, color, a.id)).toBe(true);
      }
    }
  });

  test('trigger sets the ability to its cooldown for that colour only', () => {
    let cd = initCooldowns();
    cd = trigger(cd, 'white', 'sprint');
    expect(isReady(cd, 'white', 'sprint')).toBe(false);
    expect(cd.white.sprint).toBe(ABILITIES.p.cooldown);
    expect(isReady(cd, 'black', 'sprint')).toBe(true); // black unaffected
  });

  test('tick decrements only the acting colour and clamps at 0', () => {
    let cd = trigger(initCooldowns(), 'white', 'sprint'); // sprint CD = 3
    cd = tick(cd, 'black'); // black turn — white unaffected
    expect(cd.white.sprint).toBe(3);
    cd = tick(cd, 'white'); expect(cd.white.sprint).toBe(2);
    cd = tick(cd, 'white'); cd = tick(cd, 'white'); cd = tick(cd, 'white');
    expect(cd.white.sprint).toBe(0); // clamped, ready again
    expect(isReady(cd, 'white', 'sprint')).toBe(true);
  });

  test('resetAll makes every ability ready for a colour (Royal Command)', () => {
    let cd = initCooldowns();
    cd = trigger(cd, 'black', 'blitz');
    cd = trigger(cd, 'black', 'fortify');
    cd = resetAll(cd, 'black');
    for (const a of Object.values(ABILITIES)) expect(isReady(cd, 'black', a.id)).toBe(true);
  });

  test('trigger/tick are immutable (do not mutate the input state)', () => {
    const cd = initCooldowns();
    const after = trigger(cd, 'white', 'blitz');
    expect(cd.white.blitz).toBe(0);   // original untouched
    expect(after).not.toBe(cd);
  });
});
