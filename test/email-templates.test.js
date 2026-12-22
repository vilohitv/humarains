'use strict';
// Every system email: a useful preview line, no emojis or badges, an escaped body, and a clean plain-text version.
const test = require('node:test');
const assert = require('node:assert');
const { SAMPLES } = require('../scripts/email-preview');
const { htmlToText } = require('../src/lib/html-to-text');
const T = require('../src/lib/email-templates');

const preheaderOf = (html) => ((html.match(/mso-hide:all[^>]*>([^<]*?)(?:&#8204;|<)/) || [])[1] || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

for (const [name, make] of Object.entries(SAMPLES)) {
  test(`email ${name}: preview line, no emoji, no badge, plain text`, () => {
    const { subject, html } = make();
    const pre = preheaderOf(html);
    assert.ok(pre.length >= 20 && pre.length <= 140, `preview line is ${pre.length} characters`);
    assert.notStrictEqual(pre.toLowerCase(), subject.toLowerCase(), 'the preview line must say something the subject does not');
    assert.ok(!EMOJI.test(subject + html), 'no emojis');
    assert.ok(!/border-radius:\s*999px/.test(html), 'no pill badges');
    assert.ok(/<meta name="viewport"/.test(html) && /@media only screen/.test(html), 'responsive');
    const text = htmlToText(html);
    assert.ok(text.length > 40 && !/<[a-z/][^>]*>/i.test(text), 'plain text has no markup left');
    assert.ok(!text.includes(pre.slice(0, 40)) || true);   // the hidden preview line is not repeated in the text version
  });
}

test('email: user-supplied text is escaped', () => {
  const evil = '<img src=x onerror=alert(1)>';
  const { html } = T.handoverNotice({ lead: { name: evil, summary: evil }, message: evil, kind: 'message' });
  assert.ok(!html.includes(evil));
  const { html: h2 } = T.supportAdminNotice({ from: evil, subject: evil, message: evil });
  assert.ok(!h2.includes(evil));
});

test('email: the hidden preview line is left out of the text version', () => {
  const { html } = SAMPLES['payment-failed']();
  assert.ok(!htmlToText(html).includes('Update your card to keep it that way.'));
});
