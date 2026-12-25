/**
 * services/channel-alerts.js — tells the owner when their inbox has stopped working.
 *
 * If a mailbox password changes or the provider blocks the sign-in, polling fails quietly and the product answers
 * nobody. The owner would only find out when a customer complains. This watches the result of every poll:
 *
 *   • the first failing poll is remembered (when it started, and why),
 *   • once it has been failing long enough to not be a blip, the owner gets ONE email telling them to reconnect,
 *   • then at most one reminder a day, and nothing at all once it works again.
 *
 * State lives in users.integrations.channel_health.email, so it survives restarts and is shared by every process.
 * decide() is pure so the timing rules can be tested without a database or a mail server.
 */
'use strict';

const MIN = 60_000;
// Wrong/missing credentials do not fix themselves: tell the owner soon. A network or IMAP error might be a blip: wait longer.
const THRESHOLD_MS = { cannot_decrypt: 10 * MIN, no_credentials: 10 * MIN, imap_failed: 30 * MIN };
const REMIND_EVERY_MS = 24 * 60 * MIN;
const HINTS = {
  cannot_decrypt: 'The saved password can no longer be read, so the inbox needs to be connected again.',
  no_credentials: 'There is no saved password for this inbox, so it needs to be connected again.',
  imap_failed: 'This usually means the email password or app password was changed or revoked, or the provider blocked the sign-in.',
};
const HEALTHY = new Set(['ok', 'recent']);
const IGNORED = new Set(['busy', 'backoff', 'setup_incomplete', 'no_email_connected']);   // not a fault of the connection, or nothing connected

/**
 * @param state   what was stored last time ({ since, reason, alertedAt }) or null
 * @param reason  the result of this poll
 * @returns { patch, alert }  patch: new state to store (null = clear it, undefined = leave it); alert: send the email now
 */
function decide(state, reason, now = Date.now()) {
  if (HEALTHY.has(reason)) return { patch: state ? null : undefined, alert: false };
  if (IGNORED.has(reason) || !THRESHOLD_MS[reason]) return { patch: undefined, alert: false };

  // A new problem, or a different one: start the clock (an alert already sent for the same reason is not repeated early)
  if (!state || state.reason !== reason) {
    return { patch: { since: now, reason, alertedAt: state && state.reason === reason ? state.alertedAt : null }, alert: false };
  }
  const failingFor = now - state.since;
  const due = failingFor >= THRESHOLD_MS[reason] && (!state.alertedAt || now - state.alertedAt >= REMIND_EVERY_MS);
  return due ? { patch: { ...state, alertedAt: now }, alert: true } : { patch: undefined, alert: false };
}

function readState(userRow) {
  try {
    const raw = userRow.integrations;
    const intg = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
    return (intg.channel_health && intg.channel_health.email) || null;
  } catch (_) { return null; }
}

async function writeState(db, userId, value) {
  if (value === null) {
    await db.query(`UPDATE users SET integrations = integrations #- '{channel_health,email}' WHERE id = $1 AND jsonb_typeof(integrations) = 'object'`, [userId]);
  } else {
    await db.query(
      `UPDATE users SET integrations = jsonb_set(COALESCE(integrations, '{}'::jsonb), '{channel_health}',
              COALESCE(integrations->'channel_health', '{}'::jsonb) || jsonb_build_object('email', $2::jsonb), true)
        WHERE id = $1 AND (integrations IS NULL OR jsonb_typeof(integrations) = 'object')`,
      [userId, JSON.stringify(value)]);
  }
}

/** Call with the result of every inbox poll. Never throws. */
async function onPollResult(db, userRow, result, { sendMail, now = Date.now() } = {}) {
  try {
    const reason = result && result.reason;
    const { patch, alert } = decide(readState(userRow), reason, now);
    if (alert && userRow.email) {
      const { channelDown } = require('../lib/email-templates');
      const mail = channelDown({ name: String(userRow.name || '').split(/\s+/)[0] || 'there', channel: 'email', hint: HINTS[reason] || '', appUrl: process.env.APP_URL || 'https://humarains.com' });
      const send = sendMail || (m => require('./mailer').sendMail(m));
      let sent = false;
      try { sent = !!(await send({ to: userRow.email, subject: mail.subject, html: mail.html })); }
      catch (e) { console.error('[ChannelAlert] email failed:', e.message); }
      if (!sent) return { alerted: false };   // keep the old state: try again on the next poll instead of staying silent for a day
      console.warn(`[ChannelAlert] told ${userRow.id} their inbox is down (${reason})`);
    }
    if (patch !== undefined) await writeState(db, userRow.id, patch);
    return { alerted: alert };
  } catch (e) {
    console.error('[ChannelAlert] could not evaluate:', e.message);
    return { alerted: false };
  }
}

module.exports = { decide, onPollResult, readState, THRESHOLD_MS, REMIND_EVERY_MS };
