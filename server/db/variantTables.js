// File: server/db/variantTables.js
// Handles creation of variant game tables for UNO X CHESS

const { pool } = require('./init');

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

    // Create index for card lookups
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_card_definitions_card_id 
      ON card_definitions(card_id)
    `);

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
    // TABLE 4: Active Effects (Per-Game, Per-Player)
    // ===========================================
    await client.query(`
      CREATE TABLE IF NOT EXISTS game_effects (
        id SERIAL PRIMARY KEY,
        game_id INTEGER REFERENCES games(id) ON DELETE CASCADE,
        player_id INTEGER REFERENCES users(id),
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
      CREATE INDEX IF NOT EXISTS idx_game_effects_game_player 
      ON game_effects(game_id, player_id)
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
    // Check if columns exist before adding
    const checkGameModeCol = await client.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'games' AND column_name = 'game_mode'
    `);

    if (checkGameModeCol.rows.length === 0) {
      await client.query(`
        ALTER TABLE games 
        ADD COLUMN game_mode VARCHAR(30) DEFAULT 'classic',
        ADD COLUMN variant_seed INTEGER,
        ADD COLUMN card_stats JSONB DEFAULT '{}',
        ADD COLUMN bonus_moves_remaining INTEGER DEFAULT 0
      `);
      console.log('  ✓ games table extended with variant fields');
    } else {
      console.log('  ℹ games table already has variant fields');
    }

    console.log('✅ All variant tables initialized successfully');
    return true;
  } catch (err) {
    console.error('❌ Variant tables initialization error:', err.message);
    throw err;
  } finally {
    client.release();
  }
};

module.exports = { initVariantTables };
