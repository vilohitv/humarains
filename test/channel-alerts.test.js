'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { decide, onPollResult, readState, THRESHOLD_MS, REMIND_EVERY_MS } = require('../src/services/channel-alerts');
const { requireDb, freshDb, addUser } = require('./helpers');

const MIN = 60_000, T0 = 1_800_000_000_000;

test('a healthy poll with nothing stored changes nothing; a healthy poll after trouble clears it', () => {
  assert.deepEqual(decide(null, 'ok', T0), { patch: undefined, alert: false });
  assert.deepEqual(decide({ since: T0, reason: 'imap_failed' }, 'ok', T0 + MIN), { patch: null, alert: false });
  assert.deepEqual(decide({ since: T0, reason: 'imap_failed' }, 'recent', T0 + MIN), { patch: null, alert: false });
});

test('the first failure only starts the clock: no email yet', () => {
  const d = decide(null, 'imap_failed', T0);
  assert.equal(d.alert, false);
  assert.deepEqual(d.patch, { since: T0, reason: 'imap_failed', alertedAt: null });
});

test('a blip does not email the owner; a sustained failure does, exactly once', () => {
  const st = { since: T0, reason: 'imap_failed', alertedAt: null };
  assert.equal(decide(st, 'imap_failed', T0 + 5 * MIN).alert, false, '5 minutes: a blip');
  assert.equal(decide(st, 'imap_failed', T0 + THRESHOLD_MS.imap_failed - 1).alert, false);
  const due = decide(st, 'imap_failed', T0 + THRESHOLD_MS.imap_failed);
  assert.equal(due.alert, true);
  assert.equal(due.patch.alertedAt, T0 + THRESHOLD_MS.imap_failed);
  // the very next poll must not email again
  assert.equal(decide(due.patch, 'imap_failed', T0 + THRESHOLD_MS.imap_failed + 30_000).alert, false);
});

test('bad credentials are reported sooner than a network error, and reminded once a day', () => {
  assert.ok(THRESHOLD_MS.cannot_decrypt < THRESHOLD_MS.imap_failed);
  const alerted = { since: T0, reason: 'cannot_decrypt', alertedAt: T0 + 10 * MIN };
  assert.equal(decide(alerted, 'cannot_decrypt', T0 + 10 * MIN + REMIND_EVERY_MS - 1).alert, false);
  assert.equal(decide(alerted, 'cannot_decrypt', T0 + 10 * MIN + REMIND_EVERY_MS).alert, true);
});

test('a different failure restarts the clock; unrelated results are ignored', () => {
  const st = { since: T0, reason: 'imap_failed', alertedAt: null };
  assert.deepEqual(decide(st, 'cannot_decrypt', T0 + 99 * MIN).patch, { since: T0 + 99 * MIN, reason: 'cannot_decrypt', alertedAt: null });
  for (const r of ['busy', 'backoff', 'setup_incomplete', 'no_email_connected', 'something_new']) assert.deepEqual(decide(st, r, T0 + 999 * MIN), { patch: undefined, alert: false });
});

let db;
test.after(async () => { try { if (db) await (db.pool || db.getPool()).end(); } catch (_) {} });

test('end to end with a database: one email after sustained failure, a daily reminder, and silence once it recovers', async t => {
  if (!requireDb(t)) return;
  db = await freshDb();
  const id = await addUser(db);
  await db.query(`UPDATE users SET name = 'Sam Lee', integrations = '{"pipeline_email":{"type":"email"}}'::jsonb WHERE id = $1`, [id]);
  const sent = [];
  const sendMail = async m => { sent.push(m); return true; };
  const poll = async (reason, at) => onPollResult(db, await db.queryOne('SELECT * FROM users WHERE id = $1', [id]), { reason }, { sendMail, now: at });

  await poll('imap_failed', T0);                                         // starts the clock
  await poll('imap_failed', T0 + 10 * MIN);                              // still within the blip window
  assert.equal(sent.length, 0);
  await poll('imap_failed', T0 + 31 * MIN);                              // sustained: email
  await poll('imap_failed', T0 + 32 * MIN);                              // must not repeat
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, `${id}@example.com`);
  assert.match(sent[0].subject, /not connected/);
  assert.match(sent[0].html, /Sam/);
  assert.match(sent[0].html, /not being read or answered/);
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(sent[0].html), 'no emojis in the email');

  await poll('imap_failed', T0 + 31 * MIN + REMIND_EVERY_MS);            // a day later: one reminder
  assert.equal(sent.length, 2);

  await poll('ok', T0 + 40 * 60 * MIN);                                  // recovered
  const u = await db.queryOne('SELECT integrations FROM users WHERE id = $1', [id]);
  assert.equal(readState(u), null, 'state cleared');
  assert.ok(u.integrations.pipeline_email, 'the rest of the integrations were not touched');
  await poll('imap_failed', T0 + 41 * 60 * MIN);                         // a later, separate outage starts fresh: no instant email
  assert.equal(sent.length, 2);
});

test('if the email cannot be sent, the alert is retried on the next poll instead of being lost', async t => {
  if (!requireDb(t)) return;
  db = db || await freshDb();
  const id = await addUser(db);
  await db.query(`UPDATE users SET integrations = '{}'::jsonb WHERE id = $1`, [id]);
  let fail = true; const sent = [];
  const sendMail = async m => { if (fail) throw new Error('smtp down'); sent.push(m); return true; };
  const poll = async (at) => onPollResult(db, await db.queryOne('SELECT * FROM users WHERE id = $1', [id]), { reason: 'cannot_decrypt' }, { sendMail, now: at });
  await poll(T0); await poll(T0 + 11 * MIN);
  assert.equal(sent.length, 0);
  fail = false;
  await poll(T0 + 12 * MIN);
  assert.equal(sent.length, 1);
});
