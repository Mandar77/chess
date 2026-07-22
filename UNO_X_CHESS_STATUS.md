# Chess Variants Platform — Status

> Working branch: **`feature/uno-chess`** (off `main`). Nothing pushed yet.
> Last updated: 2026-07-22. Status: **platform + all 9 variants implemented & unit-tested; pending manual (in-browser) verification.**

What began as "add UNO X CHESS" became a **Chess Variants Platform**: every game
mode is an isolated plugin. Adding a variant is one folder + one line in the registry
— no changes to the host, the chess engine, or other variants.

## Architecture

```
chessLogic.js  (chess engine — source of truth; ONE opt-in custom-piece hook)
      ↑ generic hooks: moveMiddleware, victoryOverride, overlay slots, initialState
components/GameScreen.js  (the single game loop; human + AI moves funnel through it)
      ↑ driven by
platform/VariantHost.js   (generic; knows NOTHING variant-specific; persists an
                           opaque per-variant payload)
      ↑ resolves via
platform/variantRegistry.js  ← MainMenu renders one card per registered variant
      ↑
variants/{classic,uno,royale,zombie,randomizer,power,mayhem,party,chaos}/
   each: index.js (metadata + rulebook + useRuntime) · rulebook.js · [logic + tests]
```

**Key contracts** (`platform/`):
- `variantContract.js` — a variant is `{ id, name, icon, supportedGameTypes, rulebook,
  useRuntime? }`; the runtime returns `{ moveMiddleware, getVictory, renderOverlay,
  getPersistencePayload, boardFlipped/aiColor/pendingMoves }`. Normalisers fill
  defaults so the host treats all variants uniformly.
- `rulebookContract.js` + `RulebookModal.js` — one data contract, one generic renderer
  (viewable in the setup modal and in-game via "How to Play").
- `variantRegistry.js` — register/get/list, validated, **no if/else on ids**.
- `hostPersistence.js` — variant-agnostic localStorage snapshot (opaque payload).

**Shared systems** (extracted only once ≥2 variants needed them):
- `prng.js` — seeded LCG (UNO deck + all RNG variants).
- `modifiers.js` — pure board/rule modifier catalog (Randomizer, Mayhem, Party, Chaos).
- `composeMiddleware.js` — stacks conflict-free middleware contributions (Chaos).

**The one engine change:** an opt-in **custom-piece registry** in `chessLogic.js`
(`registerCustomPiece`). Defaults empty → classic/UNO/Royale/etc. are byte-for-byte
unchanged (guarded by a test asserting a classic long-range queen check is unaffected).
Zombie Chess uses it so check/checkmate correctly treat a zombie as adjacent-only.

## The nine variants

| # | Variant | Mechanic | Runtime seam used | Tests |
|---|---------|----------|-------------------|-------|
| 1 | **Classic** | standard chess | none (pure) | (covered by engine tests) |
| 2 | **UNO X CHESS** | one rule-bending card per turn | before/after/transform + pendingMoves | 37 |
| 3 | **Chess Royale** | board collapses 8→6→4→2 every 5 turns; last king alive | afterMove board-mutate, transform, victory | 19 |
| 4 | **Zombie Chess** | captures rise as your zombies after 3 turns | custom piece + before/afterMove | 10 |
| 5 | **Randomizer Chess** | previewed random event every 3 turns | afterMove + transform | (shared modifier tests) |
| 6 | **Power Chess** | per-piece RPG abilities w/ cooldowns | transform + before/afterMove | 10 |
| 7 | **Chess Mayhem** | random modifier every turn | afterMove + transform | (shared) |
| 8 | **Party Chess** | vote on 3 modifiers every 4 turns | before/afterMove + overlay UI | 8 |
| 9 | **Chaos Chess** | sandbox: toggle events/shrink/gravity/meteor | composeMiddleware + victory | 9 (compose) |

Every variant ships a full rulebook (overview/objective/setup/turn-flow/mechanics/
win/tips/known-interactions) and documents any rule reinterpretations + AI limits.

**123 tests across 13 suites; production build clean.**

Run tests: `cd client && CI=true npx react-scripts test --watchAll=false`
Build:     `cd client && CI=true npm run build`

## Rule decisions & reinterpretations (documented in each rulebook)

- **Royale**: kings start on the first ring to collapse — relocate within 5 turns or
  lose; both left on the rim → draw. Arena is centred.
- **Zombie**: revived pieces come back as a generic zombie (king-move, worth 0)
  controlled by the capturer; kings never zombify.
- **Randomizer/Mayhem**: kings are never destroyed by events. Fog of War omitted
  (needs a server-authoritative hidden board).
- **Power**: Bishop "Heal" → **Cleanse** (capture-immunity, no debuff system exists);
  Knight "Leap" → reach distance-2 ignoring blockers.
- **Mayhem/Party (vs AI)**: rule modifiers that would target the AI are skipped
  (the AI plays base chess and isn't rule-aware; enforcing one-sidedly is unfair).
- **Chaos**: curated composable toggles rather than merging whole runtimes (avoids
  cross-variant conflicts).

## AI

Per the brief, the AI is not made variant-aware. It plays standard chess in every
mode; variant effects still apply to it where the board is real (Royale ring, Zombie
board, board modifiers). Rule-movement variants document the limitation and, vs AI,
avoid enforcing rules one-sidedly. A `VariantAI` hook is defined in the contract for
future per-variant AI enhancement.

## Not done / follow-ups

- **Manual in-browser verification** of all 9 modes (unit tests cover pure logic, not
  the live React wiring). This is the main remaining confidence gap.
- **Chaos toggle UI**: `settingsSchema` is defined; a setup-modal renderer for the
  toggles is a follow-up (defaults apply for now).
- **Advanced UNO cards** (~20 from the brief: King Swap, Black Hole, Multiverse, …):
  deferred; need new mechanics/engines.
- **Online multiplayer**: still `OnlineGame` (classic only). Server-authoritative
  variant state is a large future phase.
- **AI variant-awareness**: optional `VariantAI` hook exists but is unused.
