/**
 * Humarains — email templates.
 *
 * One look for every system email: a light grey page, a white card, plenty of space, Hanken Grotesk where the mail app
 * supports web fonts (Apple Mail, iOS) and the system sans everywhere else. Black and white only, no emojis, no badges.
 *
 * Each template returns { subject, html }. The mailer adds the plain-text version (src/lib/html-to-text.js).
 * Preview text: every template sets a `preheader`, the line most inboxes show beside the subject. It always adds
 * something the subject does not say; test/email-templates.test.js enforces that.
 *
 * To look at them all in a browser: node scripts/email-preview.js, then open tmp/email-preview/index.html.
 */
'use strict';

const { dashboardUrl } = require('./deeplink');

const APP_NAME = 'Humarains';

const INK    = '#0A0A0A';
const PAGE   = '#F3F3F5';
const CARD   = '#FFFFFF';
const TEXT   = '#111113';
const MUTED  = '#5F5F66';
const FAINT  = '#8A8A92';
const BORDER = '#E9E9EC';
const SOFT   = '#F6F6F7';

const FONT = "'Hanken Grotesk',-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";

const esc = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const attrUrl = u => String(u).replace(/&(?!amp;)/g, '&amp;');
const clip = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);

// ── building blocks ────────────────────────────────────────────────────────────────────────────────────────────────

/** Shared wrapper: hidden preview line, wordmark, white card, quiet footer. */
function wrap({ preheader = '', body = '', appUrl = 'https://humarains.com' } = {}) {
  // The hidden preview line, padded with invisible characters so the first words of the email body never leak into it.
  const filler = '&#8204;&nbsp;'.repeat(90);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="color-scheme" content="light only">
  <meta name="supported-color-schemes" content="light">
  <title>${APP_NAME}</title>
  <style>
    @font-face { font-family:'Hanken Grotesk'; font-style:normal; font-weight:100 900; src:url('${appUrl}/fonts/hanken-grotesk-latin-wght-normal.woff2') format('woff2'); }
    body { margin:0; padding:0; -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }
    table { border-collapse:collapse; }
    a { color:inherit; }
    @media only screen and (max-width:620px) {
      .outer { padding:20px 12px 0 !important; }
      .card-pad { padding:32px 22px 30px !important; }
      .stat-cell { display:block !important; width:100% !important; box-sizing:border-box !important; border-left:0 !important; border-top:1px solid ${BORDER} !important; }
      .stat-first { border-top:0 !important; }
      h1 { font-size:24px !important; }
      .btn-table { width:100% !important; }
      .btn-cell { display:block !important; width:100% !important; }
      .btn-cell a { display:block !important; box-sizing:border-box !important; width:100% !important; text-align:center !important; }
    }
  </style>
  <!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
</head>
<body style="margin:0;padding:0;background:${PAGE};font-family:${FONT};color:${TEXT};-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${PAGE};">${esc(preheader)}${filler}</div>
  <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" bgcolor="${PAGE}" style="background:${PAGE};min-width:100%;">
    <tr>
      <td class="outer" align="center" style="padding:40px 16px 0;">
        <table cellpadding="0" cellspacing="0" border="0" role="presentation" width="560" style="width:100%;max-width:560px;">
          <tr><td style="padding:0 4px 20px;text-align:left;">
            <a href="${attrUrl(appUrl)}" style="text-decoration:none;font-size:19px;font-weight:700;letter-spacing:-0.02em;font-family:${FONT};color:${INK};">${APP_NAME}</a>
          </td></tr>
          <tr><td bgcolor="${CARD}" style="background:${CARD};border:1px solid ${BORDER};border-radius:16px;">
            <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation"><tr>
              <td class="card-pad" style="padding:40px 40px 36px;font-family:${FONT};">
                ${body}
              </td>
            </tr></table>
          </td></tr>
          <tr><td style="padding:28px 8px 48px;text-align:left;font-family:${FONT};">
            <p style="margin:0 0 6px;font-size:12px;line-height:1.6;color:${FAINT};">
              <a href="${attrUrl(appUrl)}/console.html" style="color:${FAINT};text-decoration:underline;">Dashboard</a>
              &nbsp;&middot;&nbsp;
              <a href="${attrUrl(appUrl)}/privacy.html" style="color:${FAINT};text-decoration:underline;">Privacy</a>
              &nbsp;&middot;&nbsp;
              <a href="${attrUrl(appUrl)}/terms.html" style="color:${FAINT};text-decoration:underline;">Terms</a>
            </p>
            <p style="margin:0;font-size:12px;line-height:1.6;color:${FAINT};">You are getting this because you have a ${APP_NAME} account. &copy; ${new Date().getFullYear()} ${APP_NAME}.</p>
          </td></tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

const heading = text => `<h1 style="margin:0 0 14px;font-size:27px;font-weight:600;color:${TEXT};letter-spacing:-0.025em;line-height:1.22;font-family:${FONT};">${text}</h1>`;
const intro   = text => `<p style="margin:0 0 28px;font-size:16px;color:${MUTED};line-height:1.65;">${text}</p>`;
const fine    = text => `<p style="margin:0;font-size:12.5px;color:${FAINT};line-height:1.7;">${text}</p>`;

/** Primary button: solid black, white text. Table-based so it also works in Outlook. */
function ctaButton({ href, label }) {
  return `
  <table class="btn-table" cellpadding="0" cellspacing="0" border="0" role="presentation" style="margin:32px 0;">
    <tr>
      <td class="btn-cell" align="left" bgcolor="${INK}" style="border-radius:10px;background-color:${INK};">
        <a href="${attrUrl(href)}" style="display:inline-block;color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:600;padding:15px 30px;border-radius:10px;line-height:1;font-family:${FONT};">${label}</a>
      </td>
    </tr>
  </table>`;
}

/** A quieter second link under the main button. */
function textLink({ href, label }) {
  return `<p style="margin:-16px 0 28px;font-size:14px;line-height:1.6;"><a href="${attrUrl(href)}" style="color:${TEXT};font-weight:600;text-decoration:underline;">${label}</a></p>`;
}

const divider = `<table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="margin:28px 0;"><tr><td style="border-top:1px solid ${BORDER};font-size:0;line-height:0;">&nbsp;</td></tr></table>`;

/** Soft grey note box. */
function callout({ html }) {
  return `<table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="margin:0 0 20px;"><tr>
    <td bgcolor="${SOFT}" style="background:${SOFT};border-radius:12px;padding:16px 18px;font-size:14px;color:${TEXT};line-height:1.65;">${html}</td>
  </tr></table>`;
}

/** Label and value rows (lead details). Rows with no value are skipped. */
function detailRows(rows) {
  const body = rows.filter(([, v]) => v).map(([k, v], i, all) => {
    const last = i === all.length - 1;
    const b = last ? '' : `border-bottom:1px solid ${BORDER};`;
    return `<tr><td valign="top" style="padding:12px 16px 12px 0;${b}font-size:13px;color:${FAINT};width:92px;">${esc(k)}</td><td valign="top" style="padding:12px 0;${b}font-size:14.5px;color:${TEXT};line-height:1.6;">${v}</td></tr>`;
  }).join('');
  return body ? `<table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-top:1px solid ${BORDER};border-bottom:1px solid ${BORDER};">${body}</table>` : '';
}

/** A message the customer or owner wrote, set apart from the rest. */
const quote = text => `<table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="margin:0 0 8px;"><tr>
    <td bgcolor="${SOFT}" style="background:${SOFT};border-radius:12px;padding:18px 20px;font-size:15px;color:${TEXT};line-height:1.7;white-space:pre-wrap;">${esc(text)}</td>
  </tr></table>`;

// ── templates ──────────────────────────────────────────────────────────────────────────────────────────────────────

function passwordReset({ name = 'there', resetUrl, appUrl = 'https://humarains.com' }) {
  const body = `
    ${heading('Reset your password')}
    ${intro(`Hi ${esc(name)}, we got a request to reset the password for your ${APP_NAME} account. Choose a new one with the button below. The link works for <strong style="color:${TEXT};">1&nbsp;hour</strong>.`)}
    ${ctaButton({ href: resetUrl, label: 'Choose a new password' })}
    ${divider}
    <p style="margin:0 0 8px;font-size:13px;color:${MUTED};line-height:1.6;">If the button does not work, paste this link into your browser:</p>
    <p style="margin:0 0 24px;font-size:12.5px;line-height:1.6;"><a href="${attrUrl(resetUrl)}" style="color:${TEXT};text-decoration:underline;word-break:break-all;">${esc(resetUrl)}</a></p>
    ${fine('If you did not ask for this, you can ignore this email. Your password stays the same.')}
  `;
  return {
    subject: `Reset your ${APP_NAME} password`,
    html: wrap({ preheader: 'Choose a new password. The link works for 1 hour.', body, appUrl }),
  };
}

/**
 * Morning briefing, sent once a day by services/agent/proactive.js when there is something worth saying.
 * data: { newLeads, replied, won, wonValue, waiting, opportunities: [{title,count,estValue,rationale}], recovered, agentDid }
 */
function dailyBriefing({ name = 'there', business = '', data = {}, currency = 'USD', appUrl = 'https://humarains.com', link = null, secondaryLink = null }) {
  const sym = currency === 'USD' ? '$' : (currency ? currency + ' ' : '');
  const money = n => sym + Math.round(n).toLocaleString('en-US');
  const opps = Array.isArray(data.opportunities) ? data.opportunities.slice(0, 4) : [];
  const potential = opps.reduce((s, o) => s + (o.estValue || 0), 0);

  // One clean strip with three figures, divided by thin lines.
  const stat = (n, label, first) => `<td class="stat-cell ${first ? 'stat-first' : ''}" width="33%" valign="top" style="width:33%;padding:20px 12px;text-align:center;${first ? '' : `border-left:1px solid ${BORDER};`}">
      <div style="font-size:28px;font-weight:600;color:${TEXT};line-height:1.1;letter-spacing:-0.02em;">${esc(n)}</div>
      <div style="font-size:12px;color:${FAINT};margin-top:6px;line-height:1.3;">${esc(label)}</div>
    </td>`;
  const wonLabel = data.won ? 'won' : 'jobs won';
  const wonValue = data.won ? (data.wonValue ? money(data.wonValue) : data.won + ' won') : '0';

  const oppRows = opps.map((o, i) => `
    <tr><td style="padding:16px 0;${i < opps.length - 1 ? `border-bottom:1px solid ${BORDER};` : ''}">
      <div style="font-size:15px;font-weight:600;color:${TEXT};line-height:1.45;">${esc(o.title)}</div>
      <div style="font-size:13px;color:${FAINT};margin-top:2px;line-height:1.5;">${o.count} ${o.count === 1 ? 'person' : 'people'}${o.estValue ? ' &middot; about ' + esc(money(o.estValue)) : ''}</div>
      <div style="font-size:14px;color:${MUTED};margin-top:8px;line-height:1.65;">${esc(o.rationale)}</div>
    </td></tr>`).join('');

  const recovered = data.recovered && data.recovered.count
    ? callout({ html: `<b>${data.recovered.count} ${data.recovered.count === 1 ? 'job' : 'jobs'}${data.recovered.value ? ' worth about ' + esc(money(data.recovered.value)) : ''} won after a follow-up</b> from your Agent in the last ${data.recovered.days || 30} days.` })
    : '';
  const did = data.agentDid && data.agentDid.total ? data.agentDid : null;
  const didParts = did ? [
    did.reengage && plural(did.reengage, 'follow-up', 'follow-ups'), did.discount && plural(did.discount, 'discount offer', 'discount offers'),
    did.missed_call && plural(did.missed_call, 'missed call texted back', 'missed calls texted back'),
    did.review && plural(did.review, 'review request', 'review requests'), did.winback && plural(did.winback, 'win-back check-in', 'win-back check-ins')].filter(Boolean) : [];
  const agentDid = did
    ? callout({ html: `<b>Your Agent acted on its own:</b> ${esc(didParts.join(', '))}.${did.held ? ' ' + esc(plural(did.held, 'action was', 'actions were')) + ' held back by your limits or rules.' : ''}` })
    : '';
  const waiting = data.waiting
    ? callout({ html: `<b>${data.waiting} ${data.waiting === 1 ? 'item needs' : 'items need'} you:</b> drafted replies or leads the Agent handed over for a personal answer.` })
    : '';
  const oppBlock = opps.length ? `
    <h2 style="margin:32px 0 6px;font-size:18px;font-weight:600;color:${TEXT};letter-spacing:-0.015em;line-height:1.3;">Ready for your OK${potential ? ': about ' + esc(money(potential)) + ' in play' : ''}</h2>
    <p style="margin:0 0 4px;font-size:14px;color:${MUTED};line-height:1.65;">I found these on my own and wrote the follow-ups. Nothing is sent until you approve.</p>
    <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation">${oppRows}</table>` : '';

  const body = `
    ${heading('Good morning, ' + esc(name))}
    ${intro('Here is what your Agent saw in the last 24 hours' + (business ? ' at ' + esc(business) : '') + '.')}
    <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="margin:0 0 28px;border:1px solid ${BORDER};border-radius:12px;"><tr>
      ${stat(data.newLeads || 0, 'new leads', true)}${stat(data.replied || 0, 'replies sent')}${stat(wonValue, wonLabel)}
    </tr></table>
    ${recovered}${agentDid}${waiting}
    ${oppBlock}
    ${ctaButton(link || { href: dashboardUrl(appUrl, opps.length ? { ask: 'opportunities' } : { view: 'leads' }), label: opps.length ? 'Review and approve' : 'Open my leads' })}
    ${secondaryLink ? textLink(secondaryLink) : ''}
    ${fine('Do not want this email? Open the Agent and say &ldquo;turn off my morning briefing&rdquo;.')}
  `;
  const bits = [];
  if (data.newLeads) bits.push(`${data.newLeads} new lead${data.newLeads === 1 ? '' : 's'}`);
  if (opps.length) bits.push(`${opps.length} follow-up${opps.length === 1 ? '' : 's'} ready`);
  if (data.waiting) bits.push(`${data.waiting} need${data.waiting === 1 ? 's' : ''} you`);
  // The subject already lists the counts, so the preview says what happened instead.
  const pre = opps.length
    ? (potential ? `Your Agent found about ${money(potential)} in follow-ups and wrote them for you.` : 'Your Agent found follow-ups and wrote them for you.') + ' Nothing sends until you approve.'
    : data.replied ? `Your Agent replied to ${plural(data.replied, 'customer', 'customers')} overnight${data.won ? ' and won ' + plural(data.won, 'job', 'jobs') : ''}.`
    : 'A quick look at what your Agent did while you were away.';
  return {
    subject: `Your morning briefing${bits.length ? ': ' + bits.join(', ') : ''}`,
    html: wrap({ preheader: pre, body, appUrl }),
  };
}

/** Owner alert: customers are waiting on the owner. Short, one action, no lead text. */
function ownerAlert({ name = 'there', business = '', counts = {}, oldestHours = 0, names = [], appUrl = 'https://humarains.com', link = null }) {
  const stuck = counts.stuckApprovals || 0, needs = counts.needsYou || 0, un = counts.unanswered || 0;
  const total = stuck + needs + un;
  const wait = oldestHours >= 24 ? Math.round(oldestHours / 24) + ' day' + (Math.round(oldestHours / 24) === 1 ? '' : 's') : oldestHours + ' hour' + (oldestHours === 1 ? '' : 's');

  const row = (n, text, last) => `<tr><td style="padding:16px 0;${last ? '' : `border-bottom:1px solid ${BORDER};`}">
      <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation"><tr>
        <td width="52" valign="middle" style="width:52px;"><div style="font-size:26px;font-weight:600;color:${TEXT};line-height:1;letter-spacing:-0.02em;">${n}</div></td>
        <td valign="middle" style="font-size:15px;color:${TEXT};line-height:1.55;">${text}</td>
      </tr></table></td></tr>`;
  const items = [];
  if (needs) items.push([needs, `${needs === 1 ? 'conversation needs' : 'conversations need'} a personal answer from you`]);
  if (stuck) items.push([stuck, `drafted ${stuck === 1 ? 'reply is' : 'replies are'} waiting for your OK`]);
  if (un)    items.push([un, `${un === 1 ? 'message has' : 'messages have'} not been answered yet`]);
  const rows = items.map(([n, t], i) => row(n, t, i === items.length - 1)).join('');
  const who = names.length
    ? `<p style="margin:18px 0 0;font-size:14px;color:${MUTED};line-height:1.65;">Including ${names.map(esc).join(', ')}${total > names.length ? ' and ' + (total - names.length) + ' more' : ''}.</p>`
    : '';

  const body = `
    ${heading((total === 1 ? 'A customer is' : total + ' customers are') + ' waiting, ' + esc(name))}
    ${intro(`The longest wait so far is about ${esc(wait)}. Customers who hear back quickly are far more likely to book${business ? ' at ' + esc(business) : ''}.`)}
    <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-top:1px solid ${BORDER};border-bottom:1px solid ${BORDER};">${rows}</table>
    ${who}
    ${ctaButton(link || { href: dashboardUrl(appUrl, { view: needs ? 'humanreview' : stuck ? 'consent' : 'leads' }), label: needs ? 'Open Human Review' : stuck ? 'Review the drafts' : 'Open my leads' })}
    ${fine('At most two of these a day, never at night. Open the Agent and say &ldquo;turn off urgent alerts&rdquo; to stop them.')}
  `;
  const shown = names.slice(0, 2), rest = total - shown.length;
  const pre = shown.length
    ? `${shown.join(' and ')}${shown.length === 2 && rest > 0 ? ' and ' + rest + ' more' : (rest > 0 ? ' and ' + rest + ' more' : '')} would like an answer. One tap opens the right page.`
    : 'One tap opens the right page. Customers who hear back fast are far more likely to book.';
  return {
    subject: total === 1 ? `A customer has been waiting ${wait} for a reply` : `${total} customers are waiting on you`,
    html: wrap({ preheader: pre, body, appUrl }),
  };
}

function paymentFailed({ name = 'there', appUrl = 'https://humarains.com' }) {
  const body = `
    ${heading('Your payment did not go through')}
    ${intro(`Hi ${esc(name)}, we could not charge your card for ${APP_NAME}. It is usually an expired card or a bank block, and takes about a minute to fix.`)}
    ${callout({ html: 'Your account is <strong>still active</strong> and your AI keeps replying to customers while we retry the payment. Update your card soon so nothing is interrupted.' })}
    ${ctaButton({ href: `${appUrl}/console.html?billing=fix`, label: 'Update payment method' })}
    ${fine('If you already updated your card, you can ignore this email.')}
  `;
  return { subject: `Action needed: your ${APP_NAME} payment did not go through`, html: wrap({ preheader: 'Your account is still active. Update your card to keep it that way.', body, appUrl }) };
}

/** A connected inbox has been failing for a while: without this the product goes quiet and nobody knows. */
function channelDown({ name = 'there', channel = 'email', hint = '', appUrl = 'https://humarains.com' }) {
  const label = channel === 'whatsapp' ? 'WhatsApp' : 'email inbox';
  const body = `
    ${heading(`Your ${esc(label)} stopped connecting`)}
    ${intro(`Hi ${esc(name)}, ${APP_NAME} has not been able to reach your ${esc(label)} for a while. Until it is reconnected, <strong style="color:${TEXT};">new enquiries are not being read or answered</strong>.`)}
    ${hint ? callout({ html: esc(hint) }) : ''}
    ${ctaButton({ href: dashboardUrl(appUrl, { view: channel === 'whatsapp' ? 'whatsapp' : 'email' }), label: 'Reconnect now' })}
    ${fine('It takes about a minute. Messages that arrived while it was disconnected are picked up again after you reconnect, as long as they came in after the account was first connected. We will remind you once a day until it is fixed.')}
  `;
  return { subject: `Action needed: your ${label} is not connected`, html: wrap({ preheader: 'New enquiries are not being answered until you reconnect. It takes about a minute.', body, appUrl }) };
}

function subscriptionEnded({ name = 'there', appUrl = 'https://humarains.com' }) {
  const body = `
    ${heading('Your plan has ended')}
    ${intro(`Hi ${esc(name)}, your ${APP_NAME} subscription has ended and your account is now on the free plan (10 AI replies a month).`)}
    ${callout({ html: 'Your leads, conversations and business settings are all still here. If you come back, everything picks up where you left off.' })}
    ${ctaButton({ href: dashboardUrl(appUrl, { view: 'payment' }), label: 'Restart my plan' })}
    ${fine('If something was missing or not working, reply to this email and tell us. We read every reply.')}
  `;
  return { subject: `Your ${APP_NAME} plan has ended, your data is safe`, html: wrap({ preheader: 'Your leads and settings are kept if you decide to come back.', body, appUrl }) };
}

/** First-week setup reminder. `gaps` lists plain-language things still missing; only real gaps are listed. */
function setupNudge({ name = 'there', gaps = [], second = false, appUrl = 'https://humarains.com', link = null }) {
  const rows = gaps.map((g, i) => `<tr><td style="padding:14px 0;${i === gaps.length - 1 ? '' : `border-bottom:1px solid ${BORDER};`}font-size:15px;color:${TEXT};line-height:1.6;">${esc(g)}</td></tr>`).join('');
  const body = `
    ${heading(second ? 'Your AI is still waiting to start' : 'Two minutes to get your AI working')}
    ${intro(`Hi ${esc(name)}, ${APP_NAME} only starts winning you customers once it can see your enquiries. ${gaps.length === 1 ? 'One thing is' : 'A few things are'} still missing:`)}
    <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-top:1px solid ${BORDER};border-bottom:1px solid ${BORDER};">${rows}</table>
    ${ctaButton(link || { href: dashboardUrl(appUrl), label: 'Finish setup' })}
    ${fine(second ? 'This is the last reminder we will send about setup.' : 'Stuck on something? Reply to this email.')}
  `;
  const first = gaps[0] ? `Still missing: ${clip(gaps[0], 70)}${gaps.length > 1 ? ` and ${gaps.length - 1} more` : ''}.` : 'A couple of quick steps and your AI starts replying to customers.';
  return { subject: second ? `Your ${APP_NAME} AI is not running yet` : `Finish setting up ${APP_NAME}`, html: wrap({ preheader: first, body, appUrl }) };
}

/** Sent by the workflow step "Alert me". lead: { name, contact, service, summary }; note: the owner's own text. */
function leadAlert({ subject = 'A lead needs your attention', note = '', lead = {}, link = null, appUrl = 'https://humarains.com' }) {
  const body = `
    ${heading(esc(subject))}
    ${intro(esc(note || 'One of your automations flagged this lead for you.'))}
    ${detailRows([['Customer', esc(lead.name || '')], ['Contact', esc(lead.contact || '')], ['Service', esc(lead.service || '')], ['Summary', esc(lead.summary || '')]])}
    ${ctaButton(link || { href: dashboardUrl(appUrl, { view: 'leads' }), label: 'Open my leads' })}
    ${fine('You are getting this because an automation has an &ldquo;Alert me&rdquo; step. Edit it in Workflows.')}
  `;
  const who = [lead.name, lead.service].filter(Boolean).join(', ');
  return { subject, html: wrap({ preheader: clip(who ? `${who}: ${lead.summary || note || 'flagged for you'}` : (note || lead.summary || 'An automation flagged a lead for you.'), 110), body, appUrl }) };
}

/**
 * Handover: the AI hands a conversation to a person on the team, with the lead's phone number and email so they can take
 * it from here. Also used (kind 'message') when the customer writes again after the handover.
 * lead: { name, phone, email, channel, service, urgency, summary, quote }; history: [{ who: 'Customer' | 'Us', text }]
 */
function handoverNotice({ kind = 'handover', toName = '', lead = {}, reason = '', history = [], message = '', copyNote = '', link = null, appUrl = 'https://humarains.com' }) {
  const digits = String(lead.phone || '').replace(/[^\d+]/g, '');
  const waDigits = digits.replace(/^\+/, '');
  const phoneHtml = lead.phone
    ? `<a href="tel:${esc(digits)}" style="color:${TEXT};font-weight:600;text-decoration:none;">${esc(lead.phone)}</a>`
      + (lead.channel === 'whatsapp' && waDigits ? ` &nbsp;<a href="https://wa.me/${esc(waDigits)}" style="color:${MUTED};font-size:13px;">Open in WhatsApp</a>` : '')
    : '';
  const emailHtml = lead.email ? `<a href="mailto:${esc(lead.email)}" style="color:${TEXT};font-weight:600;text-decoration:none;">${esc(lead.email)}</a>` : '';
  const isMsg = kind === 'message';
  const who = lead.name || 'a customer';
  const title = isMsg ? `${esc(who)} replied` : `${esc(who)} is ready for you`;
  const lede = isMsg
    ? `${esc(who)} wrote again on the conversation handed to you. The AI is no longer replying, so this one is yours.`
    : `${toName ? 'Hi ' + esc(toName) + ', t' : 'T'}he AI has taken this conversation as far as it should and is handing it to you. They are close to booking, so please contact them yourself now.`;
  const hist = (history || []).slice(-6).map(h => `<tr><td style="padding:6px 0;font-size:14px;line-height:1.65;color:${TEXT};"><strong style="color:${FAINT};font-weight:600;">${esc(h.who)}</strong>&nbsp; ${esc(h.text)}</td></tr>`).join('');
  const body = `
    ${heading(title)}
    ${intro(lede)}
    ${detailRows([['Phone', phoneHtml], ['Email', emailHtml], ['Customer', esc(lead.name || '')], ['Channel', esc(lead.channel === 'whatsapp' ? 'WhatsApp' : 'Email')],
      ['Service', esc(lead.service || '')], ['Urgency', esc(lead.urgency || '')], ['Quote', esc(lead.quote || '')], ['Summary', esc(lead.summary || '')], ['Why now', esc(reason || '')]])}
    ${isMsg && message ? `<p style="margin:28px 0 10px;font-size:13px;color:${FAINT};">Their message</p>${quote(message)}` : ''}
    ${!isMsg && hist ? `<p style="margin:28px 0 8px;font-size:13px;color:${FAINT};">Latest in the conversation</p><table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation">${hist}</table>` : ''}
    ${ctaButton(link || { href: dashboardUrl(appUrl, { view: 'leads' }), label: 'Open the full conversation' })}
    ${fine(esc(copyNote || 'Reply to the customer yourself from here on. The AI will not send them any more messages unless the owner gives the conversation back to it.'))}
  `;
  const subject = isMsg ? `${who} replied: pick this up` : `Handover: ${who} is ready to book`;
  const pre = isMsg ? clip(message || `${who} wrote again.`, 110)
    : `Contact them now${lead.phone ? ': ' + lead.phone : lead.email ? ': ' + lead.email : ''}.${lead.service ? ' ' + clip(lead.service, 50) + '.' : ''}`;
  return { subject, html: wrap({ preheader: pre, body, appUrl }) };
}

/** Support: supportReply is the admin answering an owner; supportAdminNotice is an owner writing to the admin. */
function supportReply({ name = 'there', subject = '', message = '', appUrl = 'https://humarains.com' }) {
  const body = `
    ${heading('We replied to your message')}
    ${intro(`Hi ${esc(name)}, here is our answer about &ldquo;${esc(subject)}&rdquo;.`)}
    ${quote(message)}
    ${ctaButton({ href: dashboardUrl(appUrl, { view: 'support' }), label: 'Open the conversation' })}
    ${fine('Reply from the Support page in your dashboard and we will see it there. Replies to this email are not read.')}
  `;
  return { subject: `Re: ${String(subject).slice(0, 120)}`, html: wrap({ preheader: clip(message, 110) || 'We replied to your message.', body, appUrl }) };
}

function supportAdminNotice({ from = 'A user', email = '', subject = '', message = '', isNew = true, appUrl = 'https://humarains.com' }) {
  const body = `
    ${heading(isNew ? 'New support message' : 'New reply on a support message')}
    ${intro(`${esc(from)}${email ? ' (' + esc(email) + ')' : ''} wrote about &ldquo;${esc(subject)}&rdquo;.`)}
    ${quote(message)}
    <p style="margin:24px 0 0;font-size:14px;color:${TEXT};line-height:1.7;">Answer it from the Support tab in the admin panel.</p>
  `;
  return { subject: `${isNew ? 'Support' : 'Support reply'}: ${String(subject).slice(0, 120)}`, html: wrap({ preheader: clip(message, 110) || 'Answer it from the Support tab in the admin panel.', body, appUrl }) };
}

module.exports = { channelDown, leadAlert, handoverNotice, passwordReset, dailyBriefing, ownerAlert, paymentFailed, subscriptionEnded, setupNudge, supportReply, supportAdminNotice };
