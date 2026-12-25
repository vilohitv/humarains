'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('child_process');
const path = require('path');
const { requireDb, freshDb, addUser, URL } = require('./helpers');

let db, uid;
const MSG = { uid: 7, messageId: '<same-mail@customer.example>', threadId: '<same-mail@customer.example>', fromEmail: 'customer@example.com',
              fromName: 'Pat', subject: 'Leaking tap', body: 'Can you come tomorrow?', date: new Date().toISOString(), isReply: false };

test.before(async t => {
  if (!requireDb(t)) return;
  db = await freshDb();
  uid = await addUser(db);
  process.env.JWT_SECRET = 'test-jwt';                      // the mailbox password is encrypted with a key derived from this
  const { encrypt } = require('../src/services/mailbox');
  const cfg = { type: 'email', user: 'owner@example.com', enc_pass: encrypt('app-password'), imapHost: 'imap.example.com', imapPort: 993, connectedAt: new Date().toISOString() };
  await db.query(`UPDATE users SET integrations = $2::jsonb WHERE id = $1`, [uid, JSON.stringify({ pipeline_email: cfg })]);
  await db.query(`INSERT INTO lead_business_settings (user_id, business_name) VALUES ($1, 'Test Plumbing')`, [uid]);
  await db.query(`CREATE TABLE proc_log (user_id text, message_id text, pid int, at timestamptz DEFAULT now())`);
});
test.after(async () => { if (db) await (db.pool || db.getPool()).end(); });

function runPoll(extraEnv = {}) {
  return new Promise(resolve => {
    execFile(process.execPath, [path.join(__dirname, 'fixtures', 'poll-once.js')], {
      env: { ...process.env, DATABASE_URL: URL, DATABASE_SSL: 'false', JWT_SECRET: 'test-jwt', ANTHROPIC_API_KEY: 'sk-test',
             TEST_USER_ID: uid, TEST_MESSAGE: JSON.stringify(MSG), PROCESS_ROLE: 'web', ...extraEnv },
      cwd: path.join(__dirname, '..'), timeout: 30000,
    }, (err, stdout, stderr) => resolve({ err, stdout, stderr }));
  });
}
const count = async () => (await db.queryOne('SELECT count(*)::int AS n FROM proc_log')).n;

test('the same email seen by 4 separate processes at once is processed exactly once', async t => {
  if (!db) return t.skip();
  const runs = await Promise.all([1, 2, 3, 4].map(() => runPoll()));
  runs.forEach(r => assert.ifError(r.err, r.stderr));
  assert.equal(await count(), 1, 'one process did the work (one lead, one reply)');
});

test('polling the same email again later does nothing (cursor failed to save, restart, etc.)', async t => {
  if (!db) return t.skip();
  const before = await count();
  const r = await runPoll();
  assert.ifError(r.err, r.stderr);
  assert.equal(await count(), before);
});

test('if processing fails, the claim is released so the next poll retries it', async t => {
  if (!db) return t.skip();
  await db.query('DELETE FROM email_inbound_claims'); await db.query('DELETE FROM proc_log');
  const failed = await runPoll({ TEST_FAIL: '1', TEST_WORK_MS: '10' });
  assert.ifError(failed.err, failed.stderr);
  assert.equal(await count(), 1);
  const retry = await runPoll({ TEST_WORK_MS: '10' });
  assert.ifError(retry.err, retry.stderr);
  assert.equal(await count(), 2, 'it was attempted again');
  const again = await runPoll({ TEST_WORK_MS: '10' });
  assert.ifError(again.err, again.stderr);
  assert.equal(await count(), 2, 'and once it succeeded it was not attempted a third time');
});
