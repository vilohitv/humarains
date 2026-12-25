'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { handleCustomerReschedule } = require('../src/services/customer-reschedule');

const bc = { timezone: 'Asia/Singapore', businessDays: [0, 1, 2, 3, 4, 5, 6], businessHoursStart: '09:00', businessHoursEnd: '17:00', noticePeriod: 24, bufferTime: 15 };
const date = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);

function run(answer, events = [], agentMode = 'autonomous') {
  const moves = [];
  const calendar = {
    getCalendarStatus: () => ({ connected: true }),
    getCalendarEventTimes: async () => ({ success: true, durationMinutes: 60 }),
    listCalendarEvents: async () => ({ success: true, events }),
    rescheduleCalendarEvent: async a => { moves.push(a); return { success: true }; },
  };
  const claude = { messages: { create: async () => ({ content: [{ text: JSON.stringify(answer) }] }) } };
  const lead = { id: 'l1', calendarEventId: 'e1', conversationHistory: [{ role: 'customer', body: 'x' }] };
  return handleCustomerReschedule({ claude, model: 'm', lead, businessContext: bc, agentMode, user: { id: 'u', integrations: {} }, calendar })
    .then(out => ({ out, moves }));
}
const move = time => ({ action: 'move', date, time });

test('a free slot moves the event and confirms', async () => {
  const { out, moves } = await run(move('14:00'));
  assert.equal(moves.length, 1);
  assert.equal(moves[0].timeZone, 'Asia/Singapore');
  assert.match(out.aiReply.body, /Done/);
});
test('a clash, or a time outside hours, goes to review and moves nothing', async () => {
  for (const [time, events] of [['14:00', [{ id: 'e2', start: `${date}T14:30:00+08:00`, end: `${date}T15:30:00+08:00` }]], ['20:00', []]]) {
    const { out, moves } = await run(move(time), events);
    assert.equal(moves.length, 0);
    assert.equal(out.needsHumanReview, true);
    assert.equal(out.aiReply, null);
  }
});
test('no time asks for one; cancellations go to review; other messages pass through', async () => {
  assert.match((await run({ action: 'ask' })).out.aiReply.body, /Which day and time/);
  assert.equal((await run({ action: 'other' })).out.needsHumanReview, true);
  assert.equal((await run({ action: 'none' })).out, null);
});
