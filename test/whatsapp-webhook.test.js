'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { requireDb, freshDb, sign, post, startServer } = require('./helpers');
const { verifyWebhookSignature } = require('../src/services/whatsapp');

const SECRET = 'meta-app-secret-for-tests';
test.after(async () => { try { const db = require('../db'); await (db.pool || db.getPool()).end(); } catch (_) {} });
const payload = id => JSON.stringify({ object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: {
  metadata: { phone_number_id: 'PNID1' }, contacts: [{ wa_id: '6591234567', profile: { name: 'Sam' } }],
  messages: [{ id, from: '6591234567', type: 'text', timestamp: '1760000000', text: { body: 'Need a plumber today' } }] } }] }] });

test('verifyWebhookSignature accepts a correct signature and rejects everything else', () => {
  const body = Buffer.from('{"a":1}');
  assert.equal(verifyWebhookSignature(body, sign(body, SECRET), SECRET), true);
  assert.equal(verifyWebhookSignature(body, sign(body, 'wrong'), SECRET), false);
  assert.equal(verifyWebhookSignature(body, undefined, SECRET), false);
  assert.equal(verifyWebhookSignature(body, 'sha256=', SECRET), false);
  assert.equal(verifyWebhookSignature(Buffer.from('{"a":2}'), sign(body, SECRET), SECRET), false, 'tampered body');
  assert.equal(verifyWebhookSignature(body, sign(body, SECRET), ''), false, 'no secret configured fails closed');
});

test('webhook: forged messages are rejected and never queued; signed ones are queued once', async t => {
  if (!requireDb(t)) return;
  const db = await freshDb();
  const srv = startServer({ META_APP_SECRET: SECRET, WHATSAPP_VERIFY_TOKEN: 'v', NODE_ENV: 'test' });
  try {
    await srv.ready;
    const body = payload('wamid.FORGED');
    assert.equal(await post(srv.port, '/api/leads/whatsapp/webhook', body), 401, 'no signature');
    assert.equal(await post(srv.port, '/api/leads/whatsapp/webhook', body, { 'x-hub-signature-256': sign(body, 'attacker') }), 401, 'wrong signature');
    assert.equal((await db.queryOne('SELECT count(*)::int AS n FROM inbound_events')).n, 0, 'nothing queued from forged requests');

    const good = payload('wamid.REAL');
    const sig = { 'x-hub-signature-256': sign(good, SECRET) };
    assert.equal(await post(srv.port, '/api/leads/whatsapp/webhook', good, sig), 200);
    assert.equal(await post(srv.port, '/api/leads/whatsapp/webhook', good, sig), 200, 'Meta retry is accepted');
    assert.equal((await db.queryOne('SELECT count(*)::int AS n FROM inbound_events')).n, 1, 'retry did not create a second row');
  } finally { await srv.stop(); }
});

test('webhook: in production with no META_APP_SECRET, nothing is trusted', async t => {
  if (!requireDb(t)) return;
  const db = await freshDb();
  const srv = startServer({ META_APP_SECRET: '', NODE_ENV: 'production', APP_URL: 'http://localhost', ALLOWED_ORIGIN: 'http://localhost' });
  try {
    await srv.ready;
    assert.equal(await post(srv.port, '/api/leads/whatsapp/webhook', payload('wamid.X')), 401);
    assert.equal((await db.queryOne('SELECT count(*)::int AS n FROM inbound_events')).n, 0);
  } finally { await srv.stop(); }
});
