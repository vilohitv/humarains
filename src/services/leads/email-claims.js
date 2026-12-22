/**
 * services/leads/email-claims.js — makes "answer this email exactly once" true across processes.
 *
 * Before an email is turned into a lead (AI, quote, reply), the poller claims it here. The claim is one
 * INSERT on a primary key, so when the web service, the worker and a dashboard "check now" all see the same
 * message at the same moment, exactly one of them wins. The others see 'busy' (someone is on it) or 'done'.
 *
 *   claim()    → 'claimed' | 'done' | 'busy'
 *   markDone() after the message is handled (including "not a lead" and "gave up")
 *   release()  when processing failed and the message should be retried
 *
 * A claim left in 'processing' by a crashed process is taken over after STALE_MS.
 */
'use strict';

const STALE_MS = Number(process.env.EMAIL_CLAIM_STALE_MS) || 10 * 60_000;

async function claim(db, userId, key) {
  const ins = await db.query(
    `INSERT INTO email_inbound_claims (user_id, message_key) VALUES ($1, $2)
     ON CONFLICT (user_id, message_key) DO NOTHING`,
    [userId, key]
  );
  if (ins.rowCount === 1) return 'claimed';

  // Taken. Take it over only if a crashed run left it 'processing' for too long.
  const takeover = await db.query(
    `UPDATE email_inbound_claims SET claimed_at = now()
      WHERE user_id = $1 AND message_key = $2 AND status = 'processing'
        AND claimed_at < now() - ($3::int * interval '1 millisecond')`,
    [userId, key, STALE_MS]
  );
  if (takeover.rowCount === 1) return 'claimed';

  const row = await db.queryOne('SELECT status FROM email_inbound_claims WHERE user_id = $1 AND message_key = $2', [userId, key]);
  return row && row.status === 'done' ? 'done' : 'busy';
}

async function markDone(db, userId, key, leadId = null) {
  await db.query(
    `UPDATE email_inbound_claims SET status = 'done', lead_id = $3, finished_at = now()
      WHERE user_id = $1 AND message_key = $2`,
    [userId, key, leadId]
  );
}

async function release(db, userId, key) {
  await db.query(
    `DELETE FROM email_inbound_claims WHERE user_id = $1 AND message_key = $2 AND status = 'processing'`,
    [userId, key]
  );
}

module.exports = { claim, markDone, release, STALE_MS };
