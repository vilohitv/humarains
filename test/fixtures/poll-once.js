'use strict';
// Runs ONE inbox poll for one user in its own process, with IMAP and the AI replaced by stubs.
// Several of these started at once stand in for "web service + worker + dashboard check-now" all seeing the same mail.
// Whenever the stubbed pipeline is entered it records a row in proc_log, so the test can count how many times
// the same email was actually processed.
const path = require('path');
const root = path.join(__dirname, '..', '..');
const MSG = JSON.parse(process.env.TEST_MESSAGE);

const ingestion = require(path.join(root, 'src/services/leads/ingestion'));
ingestion.fetchNewMail = async () => ({ uidValidity: '1', startUid: 0, top: MSG.uid, baseline: false, messages: [MSG] });
ingestion.sweepIdleImap = () => {};
ingestion.closeAllImap = () => {};

const db = require(path.join(root, 'db'));
const batch = require(path.join(root, 'src/services/leads/poller-batch'));
batch.getSettings = async () => ({ businessName: 'Test Plumbing' });
batch.processInboxBatch = async (claude, user, msgs) => {
  await db.query(`INSERT INTO proc_log (user_id, message_id, pid) VALUES ($1, $2, $3)`, [user.id, msgs[0].messageId, process.pid]);
  await new Promise(r => setTimeout(r, Number(process.env.TEST_WORK_MS) || 400));   // the AI call + send take a while
  if (process.env.TEST_FAIL === '1') throw new Error('simulated AI/SMTP failure');
  msgs[0].leadId = 'lead_' + process.pid;
  return msgs;   // handled
};

const poller = require(path.join(root, 'src/services/leads/poller'));
(async () => {
  poller.start(db); poller.stop();            // sets the db handle; timers are cleared straight away
  const r = await poller.pollUserNow(process.env.TEST_USER_ID, { force: true });
  console.log(JSON.stringify({ reason: r.reason, processed: r.processed, skipped: r.skipped }));
  await (db.pool || db.getPool()).end();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
