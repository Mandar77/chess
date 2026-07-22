// Tests for composeMiddleware — the primitive Chaos Chess uses to stack toggles.

import { composeMiddleware } from './composeMiddleware';

describe('beforeMove composition', () => {
  test('allows when all contributions allow', () => {
    const mw = composeMiddleware([
      { beforeMove: () => ({ allow: true }) },
      { beforeMove: () => undefined },
      {},
    ]);
    expect(mw.beforeMove({}, {}, {})).toEqual({ allow: true });
  });

  test('first veto wins and its reason is returned', () => {
    const calls = [];
    const mw = composeMiddleware([
      { beforeMove: () => { calls.push('a'); return { allow: true }; } },
      { beforeMove: () => { calls.push('b'); return { allow: false, reason: 'nope' }; } },
      { beforeMove: () => { calls.push('c'); return { allow: false, reason: 'later' }; } },
    ]);
    const res = mw.beforeMove({}, {}, {});
    expect(res).toEqual({ allow: false, reason: 'nope' });
    expect(calls).toEqual(['a', 'b']); // short-circuits after the first veto
  });

  test('ignores null/undefined contributions', () => {
    const mw = composeMiddleware([null, undefined, { beforeMove: () => ({ allow: true }) }]);
    expect(mw.beforeMove({}, {}, {})).toEqual({ allow: true });
  });
});

describe('transformLegalMoves composition (chained)', () => {
  test('each contribution receives the previous output', () => {
    const mw = composeMiddleware([
      { transformLegalMoves: (gs, from, moves) => moves.filter(m => m.row !== 0) },
      { transformLegalMoves: (gs, from, moves) => moves.filter(m => m.col !== 7) },
    ]);
    const input = [{ row: 0, col: 1 }, { row: 3, col: 7 }, { row: 3, col: 3 }];
    expect(mw.transformLegalMoves({}, {}, input)).toEqual([{ row: 3, col: 3 }]);
  });

  test('a contribution returning falsy keeps the prior moves', () => {
    const mw = composeMiddleware([
      { transformLegalMoves: () => null },
      { transformLegalMoves: (gs, from, moves) => moves },
    ]);
    const input = [{ row: 1, col: 1 }];
    expect(mw.transformLegalMoves({}, {}, input)).toEqual(input);
  });
});

describe('afterMove composition', () => {
  test('runs every contribution (all may mutate the board)', () => {
    const board = [['']];
    const mw = composeMiddleware([
      { afterMove: (s) => { s.a = 1; } },
      { afterMove: (s) => { s.b = 2; } },
    ]);
    const state = { board };
    mw.afterMove(state, {}, {});
    expect(state).toMatchObject({ a: 1, b: 2 });
  });

  test('turn ends only if NO contribution keeps it open', () => {
    const allEnd = composeMiddleware([{ afterMove: () => ({ turnEnded: true }) }, { afterMove: () => undefined }]);
    expect(allEnd.afterMove({}, {}, {})).toEqual({ turnEnded: true });

    const oneOpen = composeMiddleware([
      { afterMove: () => ({ turnEnded: true }) },
      { afterMove: () => ({ turnEnded: false }) }, // keeps open
    ]);
    expect(oneOpen.afterMove({}, {}, {})).toEqual({ turnEnded: false });
  });

  test('increment-then-check ordering: a leading counter is visible to later checks', () => {
    let count = 0;
    const fired = [];
    const mw = composeMiddleware([
      { afterMove: () => { count += 1; } },                 // counting
      { afterMove: () => { if (count % 2 === 0) fired.push(count); } }, // check reads post-increment
    ]);
    mw.afterMove({}, {}, {}); // count -> 1, no fire
    mw.afterMove({}, {}, {}); // count -> 2, fire
    expect(fired).toEqual([2]);
  });
});
