// File: server/db/seedCards.js
// Seed card definitions into the database (idempotent).
//
// Uses UPSERT so re-runs keep the table in sync with cardDefinitions.js without
// duplicating rows. This is called from initVariantTables() (see variantTables.js),
// which is itself isolated from core boot so a seeding failure can never take down
// classic chess (DESIGN PRINCIPLE #5).

const { pool } = require('./init');
const { CARD_DEFINITIONS } = require('./cardDefinitions');

const seedCardDefinitions = async () => {
  console.log('🌱 Seeding card definitions...');

  let upsertedCount = 0;
  for (const card of CARD_DEFINITIONS) {
    // UPSERT: insert new cards, refresh metadata of existing ones. card_id is the
    // unique key. We intentionally update name/description/effect so editing
    // cardDefinitions.js and rebooting keeps the DB authoritative.
    await pool.query(
      `INSERT INTO card_definitions
         (card_id, name, description, rarity, card_type, effect_json, duration_turns)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (card_id) DO UPDATE SET
         name          = EXCLUDED.name,
         description   = EXCLUDED.description,
         rarity        = EXCLUDED.rarity,
         card_type     = EXCLUDED.card_type,
         effect_json   = EXCLUDED.effect_json,
         duration_turns = EXCLUDED.duration_turns,
         updated_at    = CURRENT_TIMESTAMP`,
      [
        card.card_id,
        card.name,
        card.description,
        card.rarity,
        card.card_type,
        JSON.stringify(card.effect_json),
        card.duration_turns,
      ]
    );
    upsertedCount++;
  }

  console.log(`  ✓ Seeded ${upsertedCount} card definitions`);
  return upsertedCount;
};

module.exports = { seedCardDefinitions };
