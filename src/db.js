const { Pool } = require('pg');
const logger = require('./logger');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

pool.on('error', (err) => {
  logger.error({ err }, 'Unexpected error on idle client');
});

// Initialize database schema
async function initializeDatabase() {
  try {
    const client = await pool.connect();
    try {
      // Create users table
      await client.query(`
        CREATE TABLE IF NOT EXISTS users (
          id BIGSERIAL PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          email VARCHAR(255) NOT NULL UNIQUE,
          created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
          is_deleted BOOLEAN NOT NULL DEFAULT FALSE
        );
      `);

      // Create index on updated_at
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_users_updated_at ON users(updated_at);
      `);

      // Create watermarks table
      await client.query(`
        CREATE TABLE IF NOT EXISTS watermarks (
          id SERIAL PRIMARY KEY,
          consumer_id VARCHAR(255) NOT NULL UNIQUE,
          last_exported_at TIMESTAMP WITH TIME ZONE NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
        );
      `);

      logger.info('Database schema initialized successfully');
    } finally {
      client.release();
    }
  } catch (error) {
    logger.error({ error }, 'Failed to initialize database schema');
    throw error;
  }
}

// Get a watermark for a consumer
async function getWatermark(consumerId) {
  try {
    const result = await pool.query(
      'SELECT consumer_id, last_exported_at FROM watermarks WHERE consumer_id = $1',
      [consumerId]
    );
    return result.rows[0] || null;
  } catch (error) {
    logger.error({ error, consumerId }, 'Failed to get watermark');
    throw error;
  }
}

// Create or update watermark
async function upsertWatermark(consumerId, lastExportedAt) {
  try {
    const result = await pool.query(
      `INSERT INTO watermarks (consumer_id, last_exported_at, updated_at) 
       VALUES ($1, $2, NOW())
       ON CONFLICT (consumer_id) 
       DO UPDATE SET last_exported_at = $2, updated_at = NOW()
       RETURNING consumer_id, last_exported_at`,
      [consumerId, lastExportedAt]
    );
    return result.rows[0];
  } catch (error) {
    logger.error({ error, consumerId, lastExportedAt }, 'Failed to upsert watermark');
    throw error;
  }
}

// Get users for full export
async function getUsersForFullExport() {
  try {
    const result = await pool.query(
      `SELECT id, name, email, created_at, updated_at, is_deleted 
       FROM users 
       WHERE is_deleted = FALSE 
       ORDER BY id`
    );
    return result.rows;
  } catch (error) {
    logger.error({ error }, 'Failed to fetch users for full export');
    throw error;
  }
}

// Get users for incremental export
async function getUsersForIncrementalExport(sinceTimestamp) {
  try {
    const result = await pool.query(
      `SELECT id, name, email, created_at, updated_at, is_deleted 
       FROM users 
       WHERE updated_at > $1 AND is_deleted = FALSE 
       ORDER BY id`,
      [sinceTimestamp]
    );
    return result.rows;
  } catch (error) {
    logger.error({ error, sinceTimestamp }, 'Failed to fetch users for incremental export');
    throw error;
  }
}

// Get users for delta export
async function getUsersForDeltaExport(sinceTimestamp) {
  try {
    const result = await pool.query(
      `SELECT id, name, email, created_at, updated_at, is_deleted 
       FROM users 
       WHERE updated_at > $1 
       ORDER BY id`,
      [sinceTimestamp]
    );
    return result.rows;
  } catch (error) {
    logger.error({ error, sinceTimestamp }, 'Failed to fetch users for delta export');
    throw error;
  }
}

// Get max updated_at for a set of users
async function getMaxUpdatedAt(userIds) {
  try {
    if (userIds.length === 0) {
      return null;
    }
    const result = await pool.query(
      'SELECT MAX(updated_at) as max_updated_at FROM users WHERE id = ANY($1)',
      [userIds]
    );
    return result.rows[0].max_updated_at;
  } catch (error) {
    logger.error({ error }, 'Failed to get max updated_at');
    throw error;
  }
}

module.exports = {
  pool,
  initializeDatabase,
  getWatermark,
  upsertWatermark,
  getUsersForFullExport,
  getUsersForIncrementalExport,
  getUsersForDeltaExport,
  getMaxUpdatedAt,
};
