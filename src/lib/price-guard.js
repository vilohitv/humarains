/**
 * lib/price-guard.js — the last line of defence against a wrong price reaching a customer.
 *
 * The AI is told to quote only from the owner's price list, and the quote engine does the maths. But a language model
 * can still slip: round a number, remember a price from an earlier turn, or make one up. A wrong price sent from the
 * owner's own address is the most expensive mistake this product can make, so before a reply goes out on its own,
 * every amount in it is checked against what is actually allowed:
 *
 *   • the owner's price list (services: prices, fees, surcharges, add-ons) and business-wide fees,
 *   • this lead's quote (total, range, line items) and sensible derivatives (deposit, percent surcharges, tax, a unit
 *     price times a quantity, an hourly rate times hours, a quote plus a stated fee),
 *   • amounts written in the owner's knowledge base and in an active offer,
 *   • numbers the customer wrote themselves (their budget, a competing quote).
 *
 * Anything else is "unverified". The caller then holds the reply for the owner instead of sending it.
 * Pure and deterministic: no AI, no I/O. Over-blocking costs the owner a click; under-blocking costs a customer's trust,
 * so when in doubt it blocks.
 */
'use strict';

const CODES = 'USD|SGD|AUD|CAD|NZD|EUR|GBP|MYR|INR|HKD|AED|ZAR|CHF|JPY|PHP|THB|IDR';
const NUM = String.raw`(\d{1,3}(?:[,\u202f]\d{3})+|\d+)(?:\.(\d{1,2}))?`;
const SYMBOL = String.raw`(?:(?:US|S|A|C|NZ|HK)?\$|€|£|¥|₹|\bRM|\bRs\.?)`;

// An amount with a currency marker before it ("$120", "S$1,250.50", "SGD 80") or after it ("120 dollars", "80 SGD").
const MARKED = new RegExp(
  String.raw`(?:${SYMBOL}|\b(?:${CODES})\b)\s?${NUM}(?:\s?(k)\b)?` +
  String.raw`|${NUM}\s?(?:${CODES}|dollars?|bucks)\b`, 'gi');
// A second figure in a range that has no currency marker of its own: "$150-200", "$150 to 200".
// (A marked second figure is found by MARKED itself.) Refuses "to 3pm", "to 2 technicians" and similar.
const RANGE_TAIL = new RegExp(String.raw`^\s*(?:-|–|—|to)\s*${NUM}(?!\s?(?:am|pm|a\.m|p\.m|:|st\b|nd\b|rd\b|th\b|%|hours?|hrs?|days?|weeks?|units?|mins?|minutes?|technicians?|people|bedrooms?|rooms?|sq))`, 'i');

function toNumber(intPart, decPart, k) {
  const n = Number(String(intPart).replace(/[,\u202f]/g, '') + (decPart ? '.' + decPart : ''));
  return k ? n * 1000 : n;
}

/** Every currency amount written in a piece of text. Returns [number]. */
function extractAmounts(text) {
  const s = String(text == null ? '' : text);
  const out = [];
  MARKED.lastIndex = 0;
  let m;
  while ((m = MARKED.exec(s))) {
    // groups: 1,2 = number after a marker (+3 = "k"); 4,5 = number before a code/word
    const val = m[1] != null ? toNumber(m[1], m[2], m[3]) : toNumber(m[4], m[5], false);
    if (Number.isFinite(val)) out.push(val);
    const tail = RANGE_TAIL.exec(s.slice(MARKED.lastIndex, MARKED.lastIndex + 40));
    if (tail) out.push(toNumber(tail[1], tail[2], false));
  }
  return out;
}

/** Every number in a piece of text, marked or not (used for what the customer wrote and for an active offer). */
function extractAllNumbers(text) {
  const out = [];
  const re = new RegExp(NUM, 'g');
  let m;
  const s = String(text == null ? '' : text);
  while ((m = re.exec(s))) out.push(toNumber(m[1], m[2], false));
  return out;
}

const SURCHARGES_PCT_OR_FLAT = ['afterHoursSurcharge', 'weekendSurcharge', 'holidaySurcharge'];
const FLAT_FEES = ['callOutFee', 'travelFee', 'emergencySurcharge', 'prioritySurcharge'];
const PRICES = ['basePrice', 'priceMax', 'pricePerUnit', 'minCharge'];
const PERCENTS = ['depositPercent', 'materialsMarkupPercent', 'taxRatePercent'];
const SERVICE_TEXT = ['description', 'quoteNotes', 'exclusions', 'infoNeeded', 'warranty', 'travelNote', 'materialsNote'];
const pos = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; };

// Everything one service lets the AI say: its prices, its fees (the ones that can be ADDED to a quote), its percentages.
function serviceFigures(sv) {
  const prices = [], fees = [], percents = [];
  if (!sv || typeof sv !== 'object') return { prices, fees, percents };
  for (const k of PRICES) { const n = pos(sv[k]); if (n) prices.push(n); }
  for (const k of FLAT_FEES) { const n = pos(sv[k]); if (n) { prices.push(n); fees.push(n); } }
  for (const k of SURCHARGES_PCT_OR_FLAT) {
    const n = pos(sv[k]); if (!n) continue;
    if (sv.surchargeType === 'flat') { prices.push(n); fees.push(n); } else percents.push(n);
  }
  for (const k of PERCENTS) { const n = pos(sv[k]); if (n) percents.push(n); }
  for (const a of Array.isArray(sv.addOns) ? sv.addOns : []) {
    const n = pos(a && a.price); if (n) { prices.push(n); fees.push(n); }
    if (a && a.note) prices.push(...extractAmounts(a.note));
  }
  for (const k of SERVICE_TEXT) if (sv[k]) prices.push(...extractAmounts(sv[k]));
  return { prices, fees, percents };
}

function collectAllowed({ quote, businessContext, customerText, extraText }) {
  const bc = businessContext || {};
  const services = Array.isArray(bc.services) ? bc.services : [];
  const base = [];

  // Every price on the owner's list (the AI may mention another service's price) and the business-wide fees
  for (const sv of services) base.push(...serviceFigures(sv).prices);
  const bizFees = [];
  for (const k of ['siteVisitFee', 'siteVisitAbove', 'cancellationFee', 'photoQuoteMaxValue']) { const n = pos(bc[k]); if (n) { base.push(n); if (k === 'siteVisitFee') bizFees.push(n); } }
  const bizPercents = [pos(bc.standardDepositPercent), pos(bc.maxDiscountPercent)].filter(Boolean);

  // Prices written in prose: knowledge base, policies, an active offer
  const prose = [];
  if (Array.isArray(bc.knowledge)) for (const e of bc.knowledge) prose.push(e && (e.content || e.answer || e.body || e.text || ''), e && (e.title || e.question || ''));
  for (const k of ['paymentTerms', 'cancellationPolicy', 'warrantyPolicy', 'quoteInfoNeeded']) if (bc[k]) prose.push(bc[k]);
  for (const t of prose) base.push(...extractAmounts(t));
  if (bc.activeOfferNote) base.push(...extractAllNumbers(bc.activeOfferNote));

  // This lead's quote, and the one service it matched
  const qFigs = [];
  let matched = null;
  if (quote && typeof quote === 'object') {
    for (const k of ['total', 'subtotal', 'siteVisitFee']) { const n = pos(quote[k]); if (n) base.push(n); }
    for (const k of ['total', 'subtotal']) { const n = pos(quote[k]); if (n) qFigs.push(n); }
    if (quote.range) for (const k of ['low', 'high']) { const n = pos(quote.range[k]); if (n) { base.push(n); qFigs.push(n); } }
    for (const li of quote.lineItems || []) { const n = pos(li && li.amount); if (n) base.push(n); }
    for (const a of quote.addOns || []) { const n = pos(a && a.price); if (n) base.push(n); }
    if (quote.notes) base.push(...extractAllNumbers(quote.notes));
    matched = services.find(sv => sv && sv.name && sv.name === quote.serviceMatched) || null;
  }

  // What the customer wrote (their budget, a competing quote). Tiny bare numbers ("2 taps") are not prices.
  for (const n of extractAllNumbers(customerText)) if (n >= 10) base.push(n);
  base.push(...extractAmounts(customerText), ...extractAmounts(extraText));

  // Derived amounts, deliberately narrow: only what can be computed from THIS quote and THIS service.
  const derived = [];
  const m = serviceFigures(matched);
  const pcts = [...m.percents, ...bizPercents].filter(p => p > 0 && p <= 100);
  for (const q of qFigs) for (const p of pcts) derived.push(q * p / 100, q * (1 + p / 100), q * (1 - p / 100));
  for (const q of qFigs) for (const f of [...m.fees, ...bizFees]) derived.push(q + f);
  if (matched) {
    if (pos(matched.pricePerUnit)) for (let k = 1; k <= 100; k++) derived.push(matched.pricePerUnit * k);
    if (matched.pricingType === 'hourly' && pos(matched.basePrice)) for (let k = 0.5; k <= 12; k += 0.5) derived.push(matched.basePrice * k);
  }
  return base.concat(derived).filter(n => Number.isFinite(n) && n >= 0);
}

function isAllowed(amount, allowed) {
  if (amount === 0) return true;
  return allowed.some(a => Math.abs(a - amount) <= 0.51 || Math.abs(a - amount) <= a * 0.002);
}

/**
 * @returns {{ ok: boolean, unverified: number[], mentioned: number[] }}
 */
function checkReplyPrices(replyText, ctx = {}) {
  const mentioned = extractAmounts(replyText);
  if (!mentioned.length) return { ok: true, unverified: [], mentioned };
  const allowed = collectAllowed(ctx);
  const unverified = [...new Set(mentioned.filter(n => !isAllowed(n, allowed)))];
  return { ok: unverified.length === 0, unverified, mentioned };
}

function describe(unverified, currency) {
  const list = unverified.map(n => `${currency ? currency + ' ' : ''}${Number.isInteger(n) ? n : n.toFixed(2)}`).join(', ');
  return `The drafted reply mentions ${list}, which is not in your price list or this quote. Please check it before it goes out.`;
}

module.exports = { checkReplyPrices, extractAmounts, extractAllNumbers, describe };
