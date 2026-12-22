'use strict';
// A whole WhatsApp chat, turn by turn, with a scripted AI and a fake WhatsApp API.
const test = require('node:test');
const assert = require('node:assert');
const h = require('./helpers');

test('a long WhatsApp conversation stays one thread, keeps its context and resumes after the owner answers', async t => {
  if (!h.requireDb(t)) return;
  process.env.ANTHROPIC_API_KEY = 'test';
  const sent = [], prompts = [];
  let current = '';
  const realFetch = global.fetch;
  global.fetch = async (u, o) => {
    const b = o && o.body ? JSON.parse(o.body) : {};
    if (b.type === 'text') sent.push(b.text.body);
    return { ok: true, status: 200, json: async () => ({ messages: [{ id: 'wamid.' + sent.length + Math.random() }] }), text: async () => '' };
  };
  const sdk = require.resolve('@anthropic-ai/sdk');
  require.cache[sdk] = { id: sdk, filename: sdk, loaded: true, exports: class {
    constructor() {
      this.messages = { create: async p => {
        const text = p.messages.map(m => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('');
        const isReply = /ONLY the reply body/.test(text);
        if (isReply) prompts.push(text);
        const out = !isReply ? JSON.stringify({ isLead: true, needed: false, sufficient: true, intent: 'inquiry', specificQuestions: [] })
          : /asbestos/i.test(current) ? 'NEEDS_REVIEW' : 'Thanks, noted. What else can you tell me?';
        return { content: [{ type: 'text', text: out }] };
      } };
    }
  } };
  t.after(() => { global.fetch = realFetch; delete require.cache[sdk]; });

  const db = await h.freshDb();
  const uid = await h.addUser(db);
  await db.query(`UPDATE users SET plan='growth', integrations=$1 WHERE id=$2`,
    [JSON.stringify({ whatsapp: { phoneNumberId: 'P1', accessToken: 't' } }), uid]);
  const { processWhatsAppBatch } = require('../src/services/whatsapp-inbound');
  let n = 0;
  const say = async body => {
    current = body;
    const before = sent.length, progress = {};
    await processWhatsAppBatch(db, { phoneNumberId: 'P1', fromPhone: '6591234567', fromName: 'Sam', body, messageId: 'm' + (++n), timestamp: new Date().toISOString(), images: [] },
      { progress, saveProgress: async x => Object.assign(progress, x) });
    return sent.length - before;
  };
  const leads = () => db.queryAll('SELECT * FROM leads');

  const script = ['Hi', 'My kitchen tap is leaking', 'I am in Riverside', 'It started yesterday', 'How soon can you come?',
    'Friday works', '10am please', 'The address is 12 Lake Road', 'Is parking a problem?', 'No dog at home', 'Yes', 'ok', 'Great thanks'];
  for (const line of script) assert.strictEqual(await say(line), 1, `no reply to "${line}"`);
  assert.strictEqual((await leads()).length, 1, 'the chat was split into several leads');
  assert.match(prompts.at(-1), /Riverside/, 'the reply prompt forgot an early detail');

  assert.strictEqual(await say('Do you remove asbestos?'), 0);
  assert.strictEqual(await say('hello?'), 0, 'the AI talked over a chat waiting for the owner');
  assert.strictEqual((await leads())[0].needs_human_review, true);

  // The owner answers from the Review page.
  const { runLeadAction } = require('../src/routes/leads');
  const id = (await leads())[0].id;
  const user = await db.queryOne('SELECT * FROM users WHERE id=$1', [uid]);
  const answer = await runLeadAction('humanReply', { db, user, leadId: id, body: { body: 'No, we do not handle asbestos.' } });
  assert.ok(answer.body.success, 'owner reply failed: ' + JSON.stringify(answer));
  assert.strictEqual((await leads())[0].needs_human_review, false);

  assert.strictEqual(await say('No problem, see you Friday'), 1, 'the AI did not resume after the owner replied');
  assert.match(prompts.at(-1), /do not handle asbestos/, 'the AI does not know what the owner said');
  assert.strictEqual((await leads()).length, 1);
});
test.after(async () => { try { const db = require('../db'); await (db.pool || db.getPool()).end(); } catch (_) {} });
// Modules loaded here start timers that would keep this file open. A failed test has already set process.exitCode.
test.after(() => { setTimeout(() => process.exit(), 500).unref(); });
