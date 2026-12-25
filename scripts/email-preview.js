#!/usr/bin/env node
/**
 * Writes every system email to tmp/email-preview/ with sample data, plus an index page and the plain-text versions,
 * so you can look at them in a browser and read the inbox preview line. Usage: node scripts/email-preview.js
 */
'use strict';
const fs = require('fs'), path = require('path');
const T = require('../src/lib/email-templates');
const { htmlToText } = require('../src/lib/html-to-text');

const link = (label, view) => ({ href: 'https://humarains.com/console.html?view=' + view, label });
const SAMPLES = {
  'password-reset':     () => T.passwordReset({ name: 'Maya', resetUrl: 'https://humarains.com/login.html?reset=3f9a1c0d8b7e4a56&email=maya%40harborplumbing.com' }),
  'morning-briefing':   () => T.dailyBriefing({ name: 'Maya', business: 'Harbor Plumbing', data: { newLeads: 6, replied: 5, won: 2, wonValue: 1840, waiting: 2,
    opportunities: [{ title: 'Quotes that went quiet', count: 4, estValue: 2600, rationale: 'Sent a quote in the last two weeks and never replied. A short check-in usually wins about one in five.' },
                    { title: 'Past customers due a service', count: 3, estValue: 900, rationale: 'Annual boiler service was last done about 11 months ago.' }],
    recovered: { count: 2, value: 1200, days: 30 }, agentDid: { total: 3, reengage: 2, missed_call: 1 } } }),
  'morning-briefing-quiet': () => T.dailyBriefing({ name: 'Maya', business: 'Harbor Plumbing', data: { newLeads: 2, replied: 2, won: 0 } }),
  'customers-waiting':  () => T.ownerAlert({ name: 'Maya', business: 'Harbor Plumbing', counts: { needsYou: 1, stuckApprovals: 2, unanswered: 1 }, oldestHours: 7, names: ['Daniel Okafor', 'Priya Nair'] }),
  'payment-failed':     () => T.paymentFailed({ name: 'Maya' }),
  'channel-down':       () => T.channelDown({ name: 'Maya', channel: 'email', hint: 'The mail server rejected the saved password. Reconnect and enter it again.' }),
  'subscription-ended': () => T.subscriptionEnded({ name: 'Maya' }),
  'setup-nudge':        () => T.setupNudge({ name: 'Maya', gaps: ['Connect your email inbox or WhatsApp number', 'Add your services and prices in Business Settings', 'Connect Google Calendar so jobs can be booked'] }),
  'lead-alert':         () => T.leadAlert({ subject: 'Urgent job: burst pipe', note: 'Marked urgent by your workflow.', lead: { name: 'Daniel Okafor', contact: '+65 9123 4567', service: 'Emergency plumbing', summary: 'Burst pipe under the kitchen sink, water on the floor, wants someone today.' } }),
  'handover':           () => T.handoverNotice({ toName: 'Maya', lead: { name: 'Priya Nair', phone: '+65 8123 9876', email: 'priya@example.com', channel: 'whatsapp', service: 'Water heater replacement', urgency: 'This week', quote: '$1,450 to $1,800', summary: 'Wants the old unit removed and a 30 litre replacement fitted.' },
    reason: 'Asked to book a visit and wants to speak to a person first.', history: [{ who: 'Customer', text: 'Can you come Thursday morning?' }, { who: 'Us', text: 'Thursday at 9:00 works. Shall I book it in?' }, { who: 'Customer', text: 'Yes please, but call me first.' }] }),
  'handover-reply':     () => T.handoverNotice({ kind: 'message', lead: { name: 'Priya Nair', phone: '+65 8123 9876', channel: 'whatsapp' }, message: 'Thursday is fine. Please bring the quote with you and call when you are ten minutes away.' }),
  'support-reply':      () => T.supportReply({ name: 'Maya', subject: 'WhatsApp stopped sending', message: 'Thanks for flagging this. The connection token had expired. I reconnected it from our side, so messages are sending again. If it happens again, reply here and I will look straight away.' }),
  'support-admin':      () => T.supportAdminNotice({ from: 'Maya Tan', email: 'maya@harborplumbing.com', subject: 'WhatsApp stopped sending', message: 'Since this morning my customers are not getting any replies on WhatsApp. Email still works.' }),
};
function main() {
  const out = path.join(__dirname, '..', 'tmp', 'email-preview');
  fs.mkdirSync(out, { recursive: true });
  const rows = [];
  for (const [name, make] of Object.entries(SAMPLES)) {
    const { subject, html } = make();
    fs.writeFileSync(path.join(out, name + '.html'), html);
    fs.writeFileSync(path.join(out, name + '.txt'), htmlToText(html));
    const pre = (html.match(/mso-hide:all[^>]*>([^<]*?)(?:&#8204;|<)/) || [])[1] || '';
    rows.push({ name, subject, pre: pre.replace(/&amp;/g, '&') });
  }
  fs.writeFileSync(path.join(out, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Email previews</title><body style="font:15px/1.5 system-ui;max-width:860px;margin:40px auto;padding:0 20px">
  <h1>Email previews</h1>${rows.map(r => `<p><a href="${r.name}.html"><b>${r.subject}</b></a><br><span style="color:#666">${r.pre}</span></p>`).join('')}`);
  console.log(rows.map(r => `${r.name.padEnd(24)} ${r.subject}\n${' '.repeat(25)}preview: ${r.pre}`).join('\n'));
}
if (require.main === module) main();
module.exports = { SAMPLES };
