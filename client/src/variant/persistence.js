// File: client/src/variant/persistence.js
//
// localStorage snapshot for in-progress LOCAL / AI UNO X CHESS games, so an
// accidental refresh doesn't lose the deck / hands / effects / board.
//
// Scope (deliberate): this is client-authoritative persistence for the single-
// device local/AI modes only. Online UNO (M9+) needs server-authoritative state
// and does NOT use this module. Classic chess is unaffected — nothing here runs
// unless VariantController mounts.
//
// The snapshot is versioned and validated on load: a snapshot from an older schema,
// a different game config, or corrupt JSON is ignored (returns null) rather than
// crashing or restoring a half-valid game.

const STORAGE_KEY = 'uno_chess_snapshot';
const SNAPSHOT_VERSION = 1;

// Guard against environments without localStorage (SSR, tests, privacy mode).
function getStore() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch (_) {
    /* access can throw in some privacy modes */
  }
  return null;
}

/**
 * Persist a full game snapshot. Silently no-ops if storage is unavailable or the
 * write fails (persistence is best-effort — never break the game over a quota error).
 * @param {object} snapshot the combined variant + chess state (see buildSnapshot)
 */
export function saveSnapshot(snapshot) {
  const store = getStore();
  if (!store || !snapshot) return;
  try {
    const payload = JSON.stringify({ version: SNAPSHOT_VERSION, savedAt: Date.now(), snapshot });
    store.setItem(STORAGE_KEY, payload);
  } catch (_) {
    /* quota / serialization error — ignore */
  }
}

/**
 * Load a snapshot, validating version and (optionally) that it matches the current
 * game config. Returns the inner snapshot object, or null if absent/invalid/mismatch.
 * @param {object} [expectedConfig] if given, the snapshot's config.opponent must match
 * @returns {object|null}
 */
export function loadSnapshot(expectedConfig) {
  const store = getStore();
  if (!store) return null;

  let raw;
  try {
    raw = store.getItem(STORAGE_KEY);
  } catch (_) {
    return null;
  }
  if (!raw) return null;

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (_) {
    clearSnapshot(); // corrupt — remove it
    return null;
  }

  if (!parsed || parsed.version !== SNAPSHOT_VERSION || !parsed.snapshot) {
    clearSnapshot(); // stale schema
    return null;
  }

  const snap = parsed.snapshot;
  if (!isStructurallyValid(snap)) {
    clearSnapshot();
    return null;
  }

  // Don't resume a snapshot that belongs to a different game setup (e.g. saved a
  // vs-AI game, now starting vs-Friend), which would be confusing/incorrect.
  if (expectedConfig && snap.config && snap.config.opponent !== expectedConfig.opponent) {
    return null;
  }

  return snap;
}

/** Remove any stored snapshot (call on game over, new game, or exit to menu). */
export function clearSnapshot() {
  const store = getStore();
  if (!store) return;
  try {
    store.removeItem(STORAGE_KEY);
  } catch (_) {
    /* ignore */
  }
}

/**
 * Assemble a snapshot object from the current controller + game state. Kept as a
 * pure builder so it is easy to test and so the shape is documented in one place.
 */
export function buildSnapshot({
  config,
  gameState,
  moveHistory,
  deck,
  discard,
  whiteHand,
  blackHand,
  currentPlayer,
  turnState,
  skips,
  humanColor,
  aiColor,
  boardFlipped,
  catalog,
}) {
  return {
    config: config ? { opponent: config.opponent, difficulty: config.difficulty } : null,
    gameState,
    moveHistory,
    deck,
    discard,
    whiteHand,
    blackHand,
    currentPlayer,
    turnState,
    skips,
    humanColor,
    aiColor,
    boardFlipped,
    catalog,
  };
}

/**
 * Minimal structural validation — enough to reject a snapshot that would crash the
 * restore path. We check the fields the controller relies on, not every leaf.
 */
export function isStructurallyValid(snap) {
  if (!snap || typeof snap !== 'object') return false;
  if (!snap.gameState || !Array.isArray(snap.gameState.board)) return false;
  if (snap.gameState.board.length !== 8) return false;
  if (!Array.isArray(snap.deck)) return false;
  if (!Array.isArray(snap.whiteHand) || !Array.isArray(snap.blackHand)) return false;
  if (snap.currentPlayer !== 'white' && snap.currentPlayer !== 'black') return false;
  if (!Array.isArray(snap.catalog)) return false;
  return true;
}

export const __TEST__ = { STORAGE_KEY, SNAPSHOT_VERSION };
