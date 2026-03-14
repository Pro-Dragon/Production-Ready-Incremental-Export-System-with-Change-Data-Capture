-- Initialize database schema and seed data
-- This script is idempotent and safe to run multiple times

-- Create users table if it doesn't exist
CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE
);

-- Create index on updated_at if it doesn't exist
CREATE INDEX IF NOT EXISTS idx_users_updated_at ON users(updated_at);

-- Create watermarks table if it doesn't exist
CREATE TABLE IF NOT EXISTS watermarks (
  id SERIAL PRIMARY KEY,
  consumer_id VARCHAR(255) NOT NULL UNIQUE,
  last_exported_at TIMESTAMP WITH TIME ZONE NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Check if data already exists (idempotency check)
DO $$
BEGIN
  IF (SELECT COUNT(*) FROM users) = 0 THEN
    -- Seed users table with 100,000+ records
    -- Using generate_series to create batch insert
    INSERT INTO users (name, email, created_at, updated_at, is_deleted)
    SELECT
      'User ' || LPAD(i::text, 8, '0') AS name,
      'user' || LPAD(i::text, 8, '0') || '@example.com' AS email,
      (NOW() - INTERVAL '30 days' + (random() * INTERVAL '30 days')) AS created_at,
      (NOW() - INTERVAL '30 days' + (random() * INTERVAL '30 days')) AS updated_at,
      CASE WHEN random() < 0.01 THEN true ELSE false END AS is_deleted
    FROM generate_series(1, 120000) AS t(i);

    RAISE NOTICE 'Seeded users table with 120,000 records';
  END IF;
END $$;
