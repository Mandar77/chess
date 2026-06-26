// File: server/db/variantTables.js
// Handles creation of variant game tables for UNO X CHESS

const { pool } = require('./init');
const { seedCardDefinitions } = require('./seedCards');

const initVariantTables = async () => {
  const client = await pool.connect();
  
  try {
    console.log('🃏 Initializing UNO X CHESS variant tables...');

    // ===========================================
    // TABLE 1: Card Definitions (Static Reference)
    // ===========================================
    await client.query(`
      CREATE TABLE IF NOT EXISTS card_definitions (
        id SERIAL PRIMARY KEY,
        card_id VARCHAR(50) UNIQUE NOT NULL,
        name VARCHAR(100) NOT NULL,
        description TEXT,
        rarity VARCHAR(20) NOT NULL,
        card_type VARCHAR(30) NOT NULL,
        effect_json JSONB NOT NULL,
        duration_turns INTEGER DEFAULT 1,
        playable_phases VARCHAR(100) DEFAULT 'move',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('  ✓ card_definitions table ready');
    // Note: card_id is already UNIQUE (auto-indexed); no extra index needed.

    // ===========================================
    // TABLE 2: Game Decks (Per-Game Instance)
    // ===========================================
    await client.query(`
      CREATE TABLE IF NOT EXISTS game_decks (
        id SERIAL PRIMARY KEY,
        game_id INTEGER REFERENCES games(id) ON DELETE CASCADE,
        deck JSONB NOT NULL DEFAULT '[]',
        discard_pile JSONB NOT NULL DEFAULT '[]',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('  ✓ game_decks table ready');

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_game_decks_game_id 
      ON game_decks(game_id)
    `);

    // ===========================================
    // TABLE 3: Player Hands (Per-Game, Per-Player)
    // ===========================================
    await client.query(`
      CREATE TABLE IF NOT EXISTS player_hands (
        id SERIAL PRIMARY KEY,
        game_id INTEGER REFERENCES games(id) ON DELETE CASCADE,
        player_id INTEGER REFERENCES users(id),
        cards JSONB NOT NULL DEFAULT '[]',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(game_id, player_id)
      )
    `);
    console.log('  ✓ player_hands table ready');

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_player_hands_game_player 
      ON player_hands(game_id, player_id)
    `);

    // ===========================================
    // TABLE 4: Active Effects (Per-Game, Per-Side)
    // ===========================================
    // Effects are scoped to a SIDE ('white' | 'black'), not a user id, because in
    // local/AI games the opponent is not a row in `users`. `target_color` is the
    // side the effect acts on (e.g. Skip targets the opponent's color), which lets
    // us decrement durations only when that side actually takes a turn — fixing the
    // "decrement every effect on every half-move" bug.
    await client.query(`
      CREATE TABLE IF NOT EXISTS game_effects (
        id SERIAL PRIMARY KEY,
        game_id INTEGER REFERENCES games(id) ON DELETE CASCADE,
        player_id INTEGER REFERENCES users(id),
        target_color VARCHAR(5) NOT NULL DEFAULT 'white',
        effect_type VARCHAR(50) NOT NULL,
        effect_data JSONB,
        turns_remaining INTEGER NOT NULL DEFAULT 1,
        applied_turn_number INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('  ✓ game_effects table ready');

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_game_effects_game_color
      ON game_effects(game_id, target_color)
    `);

    // ===========================================
    // TABLE 5: Card Play History (Auditing)
    // ===========================================
    await client.query(`
      CREATE TABLE IF NOT EXISTS card_plays (
        id SERIAL PRIMARY KEY,
        game_id INTEGER REFERENCES games(id) ON DELETE CASCADE,
        player_id INTEGER REFERENCES users(id),
        card_id VARCHAR(50) NOT NULL,
        turn_number INTEGER NOT NULL,
        result VARCHAR(20) NOT NULL,
        effect_details JSONB,
        played_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('  ✓ card_plays table ready');

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_card_plays_game_player 
      ON card_plays(game_id, player_id)
    `);

    // ===========================================
    // MODIFY: games table (Add Variant Fields)
    // ===========================================
    // Per-column ADD COLUMN IF NOT EXISTS is idempotent and tolerant of a partial
    // prior migration (the old all-or-nothing check failed if only some columns
    // existed). game_mode defaults to 'classic' so every existing/new classic game
    // is unaffected (DESIGN PRINCIPLE #5).
    await client.query(`
      ALTER TABLE games
        ADD COLUMN IF NOT EXISTS game_mode VARCHAR(30) DEFAULT 'classic',
        ADD COLUMN IF NOT EXISTS variant_seed BIGINT,
        ADD COLUMN IF NOT EXISTS card_stats JSONB DEFAULT '{}',
        ADD COLUMN IF NOT EXISTS bonus_moves_remaining INTEGER DEFAULT 0
    `);
    console.log('  ✓ games table extended with variant fields (idempotent)');

    console.log('✅ All variant tables initialized successfully');

    // Seed card definitions (idempotent UPSERT). Kept inside this isolated flow so
    // any seeding failure surfaces here and is contained by the caller, never the
    // core boot path.
    await seedCardDefinitions();

    return true;
  } catch (err) {
    console.error('❌ Variant tables initialization error:', err.message);
    throw err;
  } finally {
    client.release();
  }
};

module.exports = { initVariantTables };
