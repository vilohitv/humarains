/**
 * db/ensure.js — small, additive, idempotent schema changes.
 *
 * db/schema.sql is applied once, when the database is created; existing databases are never altered by it.
 * Anything added after that goes here instead, written so it is safe to run on every start
 * (CREATE ... IF NOT EXISTS). It runs under an advisory lock so two instances starting together cannot collide.
 * A fresh database gets schema.sql first and then these, so both paths end in the same place.
 * When real customer data exists and a change is not purely additive, write a proper versioned migration instead.
 */
'use strict';

const LOCK_KEY = 727002;   // different from db/setup.js (727001)

const STATEMENTS = [
  // One row per inbound email, claimed BEFORE it is processed. The primary key is what makes "two processes
  // saw the same message" safe: only one INSERT wins, so only one lead and one reply can come out of it.
  `CREATE TABLE IF NOT EXISTS email_inbound_claims (
      user_id      character varying(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      message_key  text NOT NULL,
      status       text NOT NULL DEFAULT 'processing' CHECK (status IN ('processing','done')),
      lead_id      character varying(64),
      claimed_at   timestamp with time zone NOT NULL DEFAULT now(),
      finished_at  timestamp with time zone,
      PRIMARY KEY (user_id, message_key)
   )`,
  `CREATE INDEX IF NOT EXISTS idx_email_inbound_claims_claimed ON email_inbound_claims (claimed_at)`,
  `ALTER TABLE email_inbound_claims ENABLE ROW LEVEL SECURITY`,   // no policy: closed to everyone except the server
  // Overage packs: a balance of extra sends the owner bought, spent after the plan's monthly allowance runs out.
  `ALTER TABLE lead_business_settings ADD COLUMN IF NOT EXISTS overage_balance integer NOT NULL DEFAULT 0`,
  // One row per paid pack purchase. The Stripe checkout session id as primary key makes a retried webhook credit only once.
  `CREATE TABLE IF NOT EXISTS overage_purchases (
      session_id  text PRIMARY KEY,
      user_id     character varying(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      packs       integer NOT NULL,
      credits     integer NOT NULL,
      amount      integer NOT NULL DEFAULT 0,
      created_at  timestamp with time zone NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS idx_overage_purchases_user ON overage_purchases (user_id, created_at)`,
  `ALTER TABLE overage_purchases ENABLE ROW LEVEL SECURITY`,
  // WhatsApp coexistence: numbers the owner already chats with in the WhatsApp Business app (services/whatsapp-coexistence.js).
  `CREATE TABLE IF NOT EXISTS wa_app_chats (
      user_id        character varying(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      phone          text NOT NULL,
      last_owner_at  timestamp with time zone,
      PRIMARY KEY (user_id, phone)
   )`,
  `ALTER TABLE wa_app_chats ENABLE ROW LEVEL SECURITY`,
];

async function ensure(pool, { log = console } = {}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [LOCK_KEY]);
    for (const sql of STATEMENTS) await client.query(sql);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    err.message = `Database ensure step failed and was rolled back: ${err.message}`;
    throw err;
  } finally {
    client.release();
  }
  log.log('[DB] Additive schema is up to date.');
}

module.exports = { ensure, STATEMENTS };
