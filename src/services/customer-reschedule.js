/**
 * services/customer-reschedule.js — a customer moves their own booking by replying on email or WhatsApp.
 *
 * Moves the event only when the customer gives an exact day and time that is inside opening hours, respects the
 * notice period and is free on Google Calendar. No time given: ask for one. Anything else: Human Review, no reply.
 */
'use strict';

const hours = require('../lib/business-hours');
const { rescheduleLead, formatWhen } = require('./reschedule');

const mins = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
/** "YYYY-MM-DDTHH:MM" wall clock of an instant in a zone. */
const local = (tz, d) => new Intl.DateTimeFormat('sv-SE', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d).replace(' ', 'T');
/** Wall clock as minutes on a neutral scale, so two of them can be compared. */
const scale = s => Date.parse(s + ':00Z') / 60000;

async function readRequest(claude, model, lead, tz) {
  const turns = (lead.conversationHistory || []).slice(-8).map(t => `[${t.role === 'agent' ? 'Business' : 'Customer'}] ${String(t.body || '').slice(0, 400)}`).join('\n');
  const res = await claude.messages.create({ model, max_tokens: 150, messages: [{ role: 'user', content:
`This customer already has a booking. Business time now: ${local(tz, new Date())} (${tz}).
${turns}

What does the LAST customer message do about the booking time?
"none": nothing (a question, thanks, confirming the existing time).
"move": asks to move it AND states or clearly accepts one exact day and clock time.
"ask": asks to move it but has not given an exact day and time.
"other": cancels, is ambiguous, offers several times, names another time zone, or mixes the change with another request.
Return only JSON: {"action":"none|move|ask|other","date":"YYYY-MM-DD or null","time":"HH:MM or null"}` }] });
  return JSON.parse(res.content.map(b => b.text || '').join('').replace(/```json|```/g, '').trim());
}

/** Why this slot cannot be booked, or null when it can. */
async function slotProblem({ date, time, duration, tz, bc, eventId, userIntg, onTokenRefresh, calendar }) {
  const start = scale(`${date}T${time}`), end = start + duration;
  if (start < scale(local(tz, new Date())) + (Number(bc.noticePeriod) || 0) * 60) return 'it is inside your notice period or in the past';
  const day = hours.normalizeSchedule(bc)[new Date(`${date}T12:00:00Z`).getUTCDay()];
  if (!day.open || mins(time) < mins(day.start) || mins(time) + duration > mins(day.end)) return 'it is outside your opening hours';

  const list = await calendar.listCalendarEvents({ userIntg, onTokenRefresh, maxResults: 250, timeMin: new Date((start - 2 * 1440) * 60000).toISOString() });
  if (!list.success) return 'your calendar could not be checked';
  const buffer = Number(bc.bufferTime) || 0;
  let last = 0;
  for (const ev of list.events) {
    const a = ev.allDay ? scale(`${ev.start}T00:00`) : scale(local(tz, new Date(ev.start)));
    const b = ev.allDay ? scale(`${ev.end}T00:00`) : scale(local(tz, new Date(ev.end)));
    last = Math.max(last, a);
    if (ev.id !== eventId && ev.status !== 'cancelled' && start < b + buffer && end + buffer > a) return 'that time clashes with another calendar entry';
  }
  // A full page that stops before the requested slot means we have not seen that day.
  if (list.events.length >= 250 && last < end) return 'your calendar could not be checked that far ahead';
  return null;
}

/** Returns the fields to put on the lead, or null to let the normal reply flow handle the message. */
async function handleCustomerReschedule({ claude, model, lead, businessContext: bc, agentMode, user, db, calendar }) {
  const review = why => ({ aiReply: null, pendingApproval: false, needsHumanReview: true, humanReviewReason: why, status: 'new', updatedAt: new Date().toISOString() });
  const tz = hours.validTimezone(bc && bc.timezone) || 'UTC';
  let want;
  try { want = await readRequest(claude, model, lead, tz); }
  catch (e) { console.error('[Reschedule] could not read the request:', e.message); return review('This customer has a booking and their message could not be checked for a time change.'); }
  if (want.action === 'none') return null;

  const reply = body => {
    const subject = `Re: ${String(lead.subject || 'your booking').replace(/^(re:\s*)+/i, '')}`;
    return {
      aiReply: { subject, body, generatedAt: new Date().toISOString() },
      conversationHistory: [...lead.conversationHistory, { role: 'agent', body, subject, sentAt: null, pending: true }],
      needsHumanReview: false, humanReviewReason: null, pendingApproval: false,
      status: lead.status === 'closed' ? 'closed' : 'processing', updatedAt: new Date().toISOString(),
    };
  };
  if (want.action === 'other' || agentMode !== 'autonomous') return review('The customer wants to change or cancel their booking. Please handle it.');
  if (want.action === 'ask' || !/^\d{4}-\d{2}-\d{2}$/.test(want.date || '') || !/^\d{2}:\d{2}$/.test(want.time || ''))
    return reply('Sure, we can move your booking. Which day and time would suit you?');

  const cal = calendar || require('./google-calendar');
  const userIntg = typeof user.integrations === 'string' ? JSON.parse(user.integrations || '{}') : (user.integrations || {});
  const onTokenRefresh = calendar ? undefined : require('../routes/leads').makeCalendarTokenRefreshFn(db, user.id);
  const asked = formatWhen(want.date, want.time);

  const current = await cal.getCalendarEventTimes({ eventId: lead.calendarEventId, userIntg, onTokenRefresh });
  if (!current.success) return review(`The customer asked to move to ${asked}, but the booking could not be read: ${current.error}`);
  const duration = current.durationMinutes || Number(bc.defaultAppointmentDuration) || 60;
  const problem = await slotProblem({ date: want.date, time: want.time, duration, tz, bc, eventId: lead.calendarEventId, userIntg, onTokenRefresh, calendar: cal });
  if (problem) return review(`The customer asked to move to ${asked}, but ${problem}. The booking has not changed.`);

  const out = await rescheduleLead({ lead, when: { date: want.date, time: want.time, durationMinutes: duration, timeZone: tz },
    businessContext: bc, userIntg, onTokenRefresh, db, userId: user.id, calendar: cal });
  if (!out.ok) return review(`The customer asked to move to ${asked}, but it failed: ${out.error}`);
  return { ...reply(`Done. Your booking is now on ${asked}.`), ...(out.eventLink ? { calendarEventLink: out.eventLink } : {}) };
}

module.exports = { handleCustomerReschedule };
