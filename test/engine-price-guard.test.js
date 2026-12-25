'use strict';
// Runs the REAL lead pipeline (processLead / processReply) against a scripted fake AI, to prove the price guard is
// actually wired in: an invented price is held for the owner, a correct one goes out.
const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../src/services/leads/engine');

const businessContext = {
  businessName: 'Test Plumbing', ownerName: 'Sam', currency: 'SGD', quoteMode: 'firm', standardDepositPercent: 30,
  services: [{ name: 'Leaking tap repair', pricingType: 'fixed', basePrice: 120, callOutFee: 30 }],
};

// A fake Claude: every JSON-returning step gets a permissive "all good" object, the reply step gets the scripted text.
function fakeClaude(replyText) {
  return { messages: { create: async params => {
    const prompt = JSON.stringify(params.messages || '') + JSON.stringify(params.system || '');
    const isReply = /ONLY the reply body/.test(prompt);
    const text = isReply ? replyText : JSON.stringify({
      isLead: true, confidence: 0.95, reason: 'Wants a tap fixed', senderType: 'customer', urgencyLevel: 'medium', serviceMatch: 'Leaking tap repair',
      intent: 'inquiry', serviceType: 'Leaking tap repair', urgency: 'medium', quantity: null, summary: 'Leaking tap', customerName: 'Pat', preferredContact: 'email',
      needsHumanReview: false, sufficient: true, questions: [], missingInfo: [], stage: 'quote_given', notes: '', dealSignals: [],
    });
    return { content: [{ type: 'text', text }], usage: { input_tokens: 1, output_tokens: 1 } };
  } } };
}

const raw = () => engine.normalizeLead({ source: 'email', fromEmail: 'pat@example.com', fromName: 'Pat', subject: 'Leaking tap',
  body: 'Hi, my kitchen tap is leaking. How much to fix it? I can do tomorrow morning.', businessId: 'u1' });

test('a reply that quotes the price from the list goes out', async () => {
  const lead = await engine.processLead(fakeClaude('Hi Pat, the repair is $120 plus a $30 call-out fee, so $150 in total. Does tomorrow morning suit you?'), 'm', raw(), businessContext);
  assert.ok(!lead.needsHumanReview, lead.humanReviewReason || '');
  assert.match(lead.aiReply.body, /\$150/);
  assert.equal(lead.status, 'processing');
});

test('a reply with an invented price is held for the owner, and the draft is kept', async () => {
  const lead = await engine.processLead(fakeClaude('Hi Pat, I can fix that for $85 all in. Does tomorrow morning suit you?'), 'm', raw(), businessContext);
  assert.equal(lead.needsHumanReview, true);
  assert.match(lead.humanReviewReason, /85/);
  assert.equal(lead.status, 'new');
  assert.match(lead.aiReply.body, /\$85/, 'the owner can still see and fix the draft');
});

test('the same holds for a follow-up message from the customer (processReply)', async () => {
  const first = await engine.processLead(fakeClaude('Hi Pat, that is $150 in total. Does tomorrow morning suit you?'), 'm', raw(), businessContext);
  first.status = 'replied'; first.conversationHistory = first.conversationHistory.map(t => t.pending ? { ...t, pending: false, sentAt: new Date().toISOString() } : t);

  const ok = await engine.processReply(fakeClaude('Great, 9am it is. As quoted, $150 in total.'), 'm', first, 'Yes 9am is fine', null, businessContext);
  assert.equal(ok.needsHumanReview, false, ok.humanReviewReason || '');
  assert.match(ok.aiReply.body, /9am/);

  const bad = await engine.processReply(fakeClaude('Great, 9am it is. Since it is urgent that will be $240.'), 'm', first, 'Yes 9am is fine', null, businessContext);
  assert.equal(bad.needsHumanReview, true);
  assert.match(bad.humanReviewReason, /240/);
  assert.match(bad.aiReply.body, /\$240/, 'draft kept for the owner');
  assert.notEqual(bad.status, 'closed');
});
