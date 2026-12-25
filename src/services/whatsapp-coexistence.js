/**
 * WhatsApp coexistence: the owner keeps using the WhatsApp Business app while Humarains uses the Cloud API on the same number.
 * https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users/
 *
 * Rule: a person the owner already talks to is the owner's. When the owner writes from the phone, the AI is paused on that
 * chat (the Inbox "Resume AI" button hands it back). Old chats and contacts are used ONLY to know which numbers are already
 * known; no message text or contact names from before are stored.
 */
'use strict';

const e164 = v => { const d = String(v || '').replace(/\D/g, ''); return d.length >= 6 ? '+' + d : null; };

async function userByPhoneNumberId(db, pid) {
  if (!pid) return null;
  return db.queryOne(`SELECT id FROM users WHERE integrations->'whatsapp'->>'phoneNumberId' = $1 LIMIT 1`, [String(pid)]);
}

async function remember(db, userId, phones, ownerAt = null) {
  const list = [...new Set(phones.map(e164).filter(Boolean))];
  for (let i = 0; i < list.length; i += 500) {
    await db.query(
      `INSERT INTO wa_app_chats (user_id, phone, last_owner_at)
       SELECT $1, p, $3::timestamptz FROM unnest($2::text[]) AS p
       ON CONFLICT (user_id, phone) DO UPDATE SET last_owner_at = GREATEST(wa_app_chats.last_owner_at, EXCLUDED.last_owner_at)`,
      [userId, list.slice(i, i + 500), ownerAt]);
  }
}

async function knownChat(db, userId, phone) {
  return db.queryOne('SELECT last_owner_at FROM wa_app_chats WHERE user_id=$1 AND phone=$2', [userId, e164(phone)]);
}

// The owner sent a message from the phone: show it in the Inbox and get the AI out of the way.
async function handleEcho(db, userId, echo) {
  const phone = e164(echo.to);
  if (!phone || echo.type === 'revoke' || echo.type === 'edit') return;
  const at = new Date(Number(echo.timestamp) * 1000 || Date.now());
  await remember(db, userId, [phone], at.toISOString());

  const { rowToLead, updateLead, INBOX_PAUSE_REASON } = require('../routes/leads');
  const row = await db.queryOne(
    `SELECT * FROM leads WHERE user_id=$1 AND whatsapp_thread_phone=$2 AND (status <> 'closed' OR updated_at > NOW() - INTERVAL '14 days')
      ORDER BY (status <> 'closed') DESC, created_at DESC LIMIT 1`, [userId, phone]);
  if (!row) return;
  const lead = rowToLead(row);
  const history = Array.isArray(lead.conversationHistory) ? lead.conversationHistory : [];
  if (history.some(t => t.externalId === echo.id)) return;          // Meta delivered it twice
  const body = (echo.text && echo.text.body) || (echo[echo.type] && echo[echo.type].caption) || `[${echo.type || 'message'} sent from your phone]`;
  const saved = await updateLead(userId, lead.id, {
    conversationHistory: [...history, { role: 'agent', body, sentAt: at.toISOString(), externalId: echo.id, source: 'owner' }],
    status: lead.status === 'new' ? 'replied' : lead.status,
    needsHumanReview: true, humanReviewReason: INBOX_PAUSE_REASON,
  }, db);
  if (!saved) throw new Error('could not save a message sent from the phone');
  await require('./leads/scheduler').cancelFollowUps(lead.id, db);
  const runs = await db.queryAll("SELECT id FROM workflow_runs WHERE lead_id=$1 AND user_id=$2 AND status IN ('running','waiting')", [lead.id, userId]);
  for (const r of runs) await require('./workflows/engine').cancelRun(db, r.id);
}

// Called by the webhook before it answers 200. Throws on a storage failure so that Meta retries.
async function handleWebhook(db, body) {
  for (const entry of (body && body.entry) || []) {
    for (const change of entry.changes || []) {
      const v = change.value || {};
      if (!['smb_message_echoes', 'smb_app_state_sync', 'history'].includes(change.field)) continue;
      const user = await userByPhoneNumberId(db, v.metadata && v.metadata.phone_number_id);
      if (!user) continue;
      if (change.field === 'smb_message_echoes') {
        for (const echo of v.message_echoes || []) await handleEcho(db, user.id, echo);
      } else if (change.field === 'smb_app_state_sync') {
        await remember(db, user.id, (v.state_sync || []).filter(s => s.action !== 'remove').map(s => s.contact && s.contact.phone_number));
      } else {
        await remember(db, user.id, (v.history || []).flatMap(h => (h.threads || []).map(t => (t.context && t.context.wa_id) || t.id)));
      }
    }
  }
}

// Meta requires both syncs within 24 hours of connecting, and allows each one once.
async function requestSync(db, userId, wa) {
  if (!wa || !wa.coexistence || Date.now() - Date.parse(wa.connectedAt) > 24 * 3600_000) return;
  const { requestAppSync } = require('./whatsapp');
  const done = { ...(wa.sync || {}) };
  for (const type of ['smb_app_state_sync', 'history']) {
    if (done[type]) continue;
    try { await requestAppSync({ phoneNumberId: wa.phoneNumberId, accessToken: wa.accessToken, type }); done[type] = true; }
    catch (e) { console.warn(`[WhatsApp] ${type} sync request failed for user ${userId}:`, e.message); break; }   // retried by maintenance
    await require('./wa-state').writeWaKey(db, userId, 'sync', done);
  }
}

module.exports = { handleWebhook, requestSync, knownChat, remember, e164 };
