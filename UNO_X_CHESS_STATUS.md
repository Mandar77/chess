# UNO X CHESS — Implementation Status

> Working branch: **`feature/uno-chess`** (off `main`). Nothing pushed yet.
> Last updated: 2026-07-22. Status: M0–M7 implemented + reviewed; ready for manual verification.

UNO X CHESS is an optional game mode layered on top of the existing chess app via
**composition, not forks**. Classic chess is untouched and carries near-zero overhead.

## Architecture (decided, grounded in the real code)

```
App.js (mode==='uno')
  └─ VariantController        owns deck/hand/effect state; renders card UI as a
       └─ GameScreen          SIBLING of the board; passes moveMiddleware down (M5)
            └─ chessLogic.js   the chess engine — SOURCE OF TRUTH, never edited
```

- **Chess engine stays authoritative.** Cards compute *directives*; the engine
  applies moves. The single move funnel is `executeMove`/`finishMove` in
  `GameScreen.js` (lines ~119–153) — that is where `moveMiddleware` hooks in (M5).
- **Effects are modular, no switch.** Each card behaviour is one object in
  `client/src/variant/cardEffects/`, registered by `effect_json.kind` in a Map.
  Adding a card = a row in `server/db/cardDefinitions.js` (+ a handler only if the
  `kind` is new).
- **Card catalog has one source of truth:** the DB (seeded from
  `cardDefinitions.js`), fetched by the client via `GET /api/games/cards`.

## Scope decisions for this pass

- **Local + AI only.** Online UNO is deferred (the server is a pure move-relay with
  no board; hidden/random card state would need a server-authority rewrite).
- **AI plays normal chess, ignores cards.** Card effects still apply *to* it.
- Copilot's broken `feature/uno-chess-phase-a` branch was **cherry-picked + fixed**,
  not merged.

## Done

### M0 — Stop the bleeding (`c9a7844`)
- Added missing `server/db/cardDefinitions.js` (11 cards) — `seedCards.js` required
  it but it never existed → server crashed on boot (`MODULE_NOT_FOUND`). **Fixed.**
- Seeding is idempotent (UPSERT) and **isolated** from core boot: variant init runs
  in its own try/catch in `init.js` and can never `process.exit(1)` classic chess.
- Schema fixes: `game_effects` scoped by `target_color` (not user id, since AI isn't
  a user); idempotent per-column `games` migration.
- Verified: require chain loads; boot fails gracefully on DB error, not variant code.

### M1 — Game-mode selection (`642a897`)
- MainMenu "🃏 UNO X CHESS" section (vs Computer / vs Friend); `App.js` routes
  `mode:'uno'` → `VariantController` (currently a transparent pass-through to
  GameScreen, so UNO plays exactly like classic chess).
- Verified: client builds clean (CI=true, warnings-as-errors); bundle +452 B.

### M2 — Effect-engine skeleton (`2b38679`)
- `GET /api/games/cards` endpoint (public; before the `/:id` catch-all).
- `CardEffect.js` hook interface; `effectEngine.js` registry + pure `mergePatch` +
  turn-state + `applyCardOnPlay`. `bonus_moves` and `skip_opponent` fully implemented
  (incl. "no same piece twice" veto); `reverse`/`trade_hands`/`movement_*`/`pawn_riot`
  emit correct onPlay directives (engine wiring deferred to M6/M7).
- **21 passing tests.** Run: `cd client && CI=true npx react-scripts test --watchAll=false src/variant`

### M3–M7 — Deck, hand UI, middleware, card effects (`683667a` + fixes `b7775f1`)
Authored in Google Antigravity, then reviewed and fixed.
- `variant/deck.js`: seeded LCG PRNG, rarity-weighted deck (common×4 / uncommon×2 /
  rare×1), `drawCard` with 5-card cap. **Catalog is passed in** (fetched from the
  server), not imported — no client duplication.
- `variant/cardEffects/movement.js`: Knight Fever / Tiny Queen / Pawn Riot via
  `transformLegalMoves` + `onPlay`, post-processing the engine's moves (engine untouched).
- `GameScreen.js`: `moveMiddleware` (before/after/transformLegalMoves) wired into
  the `executeMove`/`finishMove` funnel; defaults keep classic chess identical.
- `VariantController.js`: deck/hand/effect/turn state; fetches catalog from
  `/api/games/cards` (loading spinner + error state); skip/reverse/trade directives.
- `CardHand.js`, `ActiveEffectsDisplay.js`: hand + active-effect UI.

**Review fixes applied (`b7775f1`):**
1. finishMove evaluates terminal status against the **opponent of the mover** →
   checkmate detected correctly mid bonus-move combo.
2. Pawn Riot routes through the same terminal check (+ correct notation/history).
3. Reverse control swap **deferred to the turn boundary** (no human lockout / AI
   hijack in vs-AI).
4. Trade Hands swaps via explicit setters (no nested setState / stale ref).
6. Removed duplicated client `cardDefinitions.js`; catalog fetched from server.

**37 tests passing.** Run: `cd client && CI=true npx react-scripts test --watchAll=false src/variant`

## To-do (next milestones)

| # | Milestone | Notes |
|---|---|---|
| **Verify** | Manual playthrough | Run the app; play each card type vs AI + local. Confirm classic chess + AI still normal. (Automated tests cover pure logic, not the React wiring.) |
| **M8** | Persistence | Save/restore in-progress variant games (deck/hands/effects keyed to `game_id`); currently local-only, lost on refresh. |
| **M9+** | Online | Extract a shared `useChessGame` hook (GameScreen↔OnlineGame are copy-paste twins) before online; make server authoritative for hands/deck. Fog of War flagged high-cost. |

## Open design questions (carried forward)

1. **Reverse under turn-authority (online).** Turn-altering cards desync client turn
   from server `game.turn`; needs an authoritative `turnOverride` round-trip. (Local only for now → moot.)
2. **Hidden/random state online** (hands, deck, teleport, Fog of War) needs server
   authority — out of scope this pass.
3. **Determinism vs `variant_seed`.** Initial deck = seeded (deterministic); server
   reshuffle = random-but-persisted. Keep these distinct.
4. **AI + cards.** AI ignores cards this pass; minimax also never promotes (watch
   Chaos Promotion later).
5. **Effect duration scoping.** Decrement per-side on that side's turn (schema now
   supports it via `target_color`); define ply-vs-turn semantics when M6 wires it.
6. **Hand-cap behaviour.** Current DB helper silently drops the oldest card at >5 —
   confirm that's an intended rule before relying on it.

## Files added/changed so far

```
server/db/cardDefinitions.js      (new)  card catalog — single source of truth
server/db/seedCards.js            (fix)  idempotent UPSERT seed
server/db/variantTables.js        (fix)  target_color scope, idempotent migration
server/db/variantQueries.js       (fix)  effect queries by color; transaction note
server/db/init.js                 (fix)  isolated, failure-tolerant variant init
server/routes/games.js            (chg)  GET /api/games/cards
client/src/App.js                 (chg)  route mode==='uno'
client/src/components/MainMenu.js  (chg)  UNO X CHESS menu section
client/src/components/VariantController.js  (new)  composition root
client/src/variant/CardEffect.js            (new)  hook interface
client/src/variant/effectEngine.js          (new)  registry + turn primitives
client/src/variant/effectEngine.test.js     (new)  21 tests
client/src/variant/cardEffects/*.js         (new)  one object per effect kind
```

## How to run / verify

```bash
# Variant unit tests (21):
cd client && CI=true npx react-scripts test --watchAll=false src/variant

# Client compiles (warnings-as-errors):
cd client && CI=true npm run build

# Server require chain loads (no DB needed):
node -e "require('./server/db/init'); require('./server/db/cardDefinitions'); console.log('ok')"
```
