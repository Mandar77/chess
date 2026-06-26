// File: server/db/seedCards.js
// Seed card definitions into the database

const { pool } = require('./init');
const { CARD_DEFINITIONS } = require('./cardDefinitions');

const seedCardDefinitions = async () => {
  const client = await pool.connect();
  
  try {
    console.log('🌱 Seeding card definitions...');

    // Check if cards already exist
    const existingCards = await client.query(
      'SELECT COUNT(*) as count FROM card_definitions'
    );

    if (existingCards.rows[0].count > 0) {
      console.log(`  ℹ Cards already seeded (${existingCards.rows[0].count} cards found)`);
      return true;
    }

    // Insert card definitions
    let insertedCount = 0;
    for (const card of CARD_DEFINITIONS) {
      await client.query(
        `INSERT INTO card_definitions 
         (card_id, name, description, rarity, card_type, effect_json, duration_turns) 
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (card_id) DO NOTHING`,
        [
          card.card_id,
          card.name,
          card.description,
          card.rarity,
          card.card_type,
          JSON.stringify(card.effect_json),
          card.duration_turns
        ]
      );
      insertedCount++;
    }

    console.log(`  ✓ Seeded ${insertedCount} card definitions`);
    return true;
  } catch (err) {
    console.error('❌ Card seeding error:', err.message);
    throw err;
  } finally {
    client.release();
  }
};

module.exports = { seedCardDefinitions };
