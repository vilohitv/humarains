'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { requireDb, freshDb, addUser } = require('./helpers');
const claims = require('../src/services/leads/email-claims');

let db, uid;
test.before(async t => { if (!requireDb(t)) return; db = await freshDb(); uid = await addUser(db); });
test.after(async () => { if (db) await (db.pool || db.getPool()).end(); });

test('when 25 processes see the same email at once, exactly one claims it', async t => {
  if (!db) return t.skip();
  const results = await Promise.all(Array.from({ length: 25 }, () => claims.claim(db, uid, '<race@example.com>')));
  assert.equal(results.filter(r => r === 'claimed').length, 1);
  assert.equal(results.filter(r => r === 'busy').length, 24);
});

test('a finished email is reported done and is never claimed again', async t => {
  if (!db) return t.skip();
  assert.equal(await claims.claim(db, uid, '<done@example.com>'), 'claimed');
  await claims.markDone(db, uid, '<done@example.com>', 'lead1');
  assert.equal(await claims.claim(db, uid, '<done@example.com>'), 'done');
  assert.equal(await claims.claim(db, uid, '<done@example.com>'), 'done');
});

test('a failed email is released and can be retried', async t => {
  if (!db) return t.skip();
  assert.equal(await claims.claim(db, uid, '<retry@example.com>'), 'claimed');
  assert.equal(await claims.claim(db, uid, '<retry@example.com>'), 'busy');
  await claims.release(db, uid, '<retry@example.com>');
  assert.equal(await claims.claim(db, uid, '<retry@example.com>'), 'claimed');
});

test('release never undoes a message that is already done', async t => {
  if (!db) return t.skip();
  await claims.claim(db, uid, '<keep@example.com>');
  await claims.markDone(db, uid, '<keep@example.com>');
  await claims.release(db, uid, '<keep@example.com>');
  assert.equal(await claims.claim(db, uid, '<keep@example.com>'), 'done');
});

test('a claim left by a crashed process is taken over after the stale window', async t => {
  if (!db) return t.skip();
  assert.equal(await claims.claim(db, uid, '<crash@example.com>'), 'claimed');
  await db.query(`UPDATE email_inbound_claims SET claimed_at = now() - interval '11 minutes' WHERE message_key = $1`, ['<crash@example.com>']);
  assert.equal(await claims.claim(db, uid, '<crash@example.com>'), 'claimed');
});

test('the same message id for two different businesses does not collide', async t => {
  if (!db) return t.skip();
  const other = await addUser(db);
  assert.equal(await claims.claim(db, uid, '<shared@example.com>'), 'claimed');
  assert.equal(await claims.claim(db, other, '<shared@example.com>'), 'claimed');
});

test('db.init() is idempotent: running the additive schema twice is harmless', async t => {
  if (!db) return t.skip();
  await require('../db/ensure').ensure(db.pool || db.getPool(), { log: { log() {} } });
  await require('../db/ensure').ensure(db.pool || db.getPool(), { log: { log() {} } });
});
