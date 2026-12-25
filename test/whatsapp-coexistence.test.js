'use strict';
const test = require('node:test');
const assert = require('node:assert');
const H = require('./helpers');

test('coexistence signup skips /register and reads the number from the account', async () => {
  const w = require('../src/services/whatsapp');
  const real = global.fetch, calls = [];
  process.env.META_APP_ID = 'a'; process.env.META_APP_SECRET = 's';
  global.fetch = async url => {
    calls.push(String(url));
    const body = /oauth/.test(url) ? { access_token: 't' } : /phone_numbers/.test(url) ? { data: [{ id: 'P1', is_on_biz_app: true }] } : { success: true, is_on_biz_app: true };
    return { ok: true, status: 200, json: async () => body };
  };
  try {
    const r = await w.completeEmbeddedSignup({ code: 'c', wabaId: 'W1', coexistence: true });
    assert.equal(r.phoneNumberId, 'P1');
    assert.equal(r.coexistence, true);
    assert.ok(!calls.some(u => u.endsWith('/register')));
  } finally { global.fetch = real; }
});

test('a reply from the phone pauses the AI, and known chats are left to the owner', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  delete process.env.ANTHROPIC_API_KEY;
  const db = await H.freshDb();
  const co = require('../src/services/whatsapp-coexistence');
  await db.query(`INSERT INTO users (id, email, name, password_hash, plan, integrations) VALUES ('u1','o@x.com','O','x','business',$1)`,
    [JSON.stringify({ whatsapp: { phoneNumberId: 'P1', wabaId: 'W1', coexistence: true } })]);
  const { storeLead, getLeadById } = require('../src/routes/leads');
  await storeLead('u1', { id: 'L1', source: 'whatsapp', whatsappThreadPhone: '+6590000001', status: 'new', conversationHistory: [{ role: 'customer', body: 'hi' }] }, db, { strict: true });

  const metadata = { phone_number_id: 'P1' };
  const send = (field, value) => co.handleWebhook(db, { entry: [{ id: 'W1', changes: [{ field, value: { metadata, ...value } }] }] });
  const echo = { id: 'wamid.1', to: '6590000001', type: 'text', text: { body: 'I will call you' }, timestamp: String(Math.floor(Date.now() / 1000)) };
  await send('smb_message_echoes', { message_echoes: [echo] });
  await send('smb_message_echoes', { message_echoes: [echo] });   // redelivery
  const lead = await getLeadById('u1', 'L1', db);
  assert.equal(lead.needsHumanReview, true);
  assert.equal(lead.conversationHistory.length, 2);

  await send('history', { history: [{ threads: [{ id: '6590000002', messages: [] }] }] });
  await send('smb_app_state_sync', { state_sync: [{ action: 'add', contact: { phone_number: '6590000003' } }] });
  assert.ok(await co.knownChat(db, 'u1', '+6590000002'));
  assert.ok(await co.knownChat(db, 'u1', '+6590000003'));
  assert.equal(await co.knownChat(db, 'u1', '+6590000004'), null);

  const { processWhatsAppBatch } = require('../src/services/whatsapp-inbound');
  const progress = {};
  await processWhatsAppBatch(db, { messageId: 'in.1', messageIds: ['in.1'], fromPhone: '+6590000002', fromName: 'Known', body: 'How much for aircon servicing?', phoneNumberId: 'P1', timestamp: new Date().toISOString() },
    { progress, saveProgress: async p => Object.assign(progress, p) });
  assert.ok(!progress.sending, 'nothing may be sent to someone the owner already chats with');
  if (!progress.skipped) assert.equal((await getLeadById('u1', progress.leadId, db)).needsHumanReview, true);
});
