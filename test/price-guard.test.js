'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { checkReplyPrices, extractAmounts } = require('../src/lib/price-guard');

const bc = {
  currency: 'SGD', quoteMode: 'firm', standardDepositPercent: 30, siteVisitFee: 40, cancellationFee: 50,
  services: [
    { name: 'Leaking tap repair', pricingType: 'fixed', basePrice: 120, minCharge: 90, callOutFee: 30, travelFee: 15, emergencySurcharge: 60, depositPercent: 20,
      addOns: [{ name: 'New mixer tap', price: 85 }] },
    { name: 'Aircon servicing', pricingType: 'per_unit', basePrice: 0, pricePerUnit: 45, unitLabel: 'unit' },
    { name: 'Handyman', pricingType: 'hourly', basePrice: 70 },
  ],
  knowledge: [{ title: 'Warranty', content: 'All repairs carry a 90 day warranty. Replacement parts from $12.' }],
};
const quote = { total: 150, subtotal: 150, serviceMatched: 'Leaking tap repair', range: { low: 130, high: 170 }, lineItems: [{ label: 'Leaking tap repair', amount: 120 }, { label: 'Call-out fee', amount: 30 }] };
const check = (text, extra = {}) => checkReplyPrices(text, { quote, businessContext: bc, customerText: '', ...extra });

test('extracts amounts in every common format and ignores numbers that are not money', () => {
  assert.deepEqual(extractAmounts('That is $120 or S$1,250.50 or SGD 80 or 95 dollars or 60 SGD or €30'), [120, 1250.5, 80, 95, 60, 30]);
  assert.deepEqual(extractAmounts('We can come at 3pm on the 14th, 2 bedrooms, unit 405, call 91234567'), []);
  assert.deepEqual(extractAmounts('Between $150-200, or $150 to 200, or $150 to $200'), [150, 200, 150, 200, 150, 200]);
  assert.deepEqual(extractAmounts('It is $120 and 2 technicians will come, from $80 to 3pm'), [120, 80], 'a following number is not a price unless it is a range');
  assert.deepEqual(extractAmounts('About $1.2k'), [1200]);
  assert.deepEqual(extractAmounts('FORM 20 and ARM 5 are not prices'), []);
});

test('a reply that only uses prices from the list and the quote passes', () => {
  assert.ok(check('The repair is $120 plus a $30 call-out fee, so $150 in total. A new mixer tap is $85.').ok);
  assert.ok(check('Estimated between $130 and $170 depending on the parts.').ok);
  assert.ok(check('We charge $90 minimum and $40 for a site visit. Parts start from $12.').ok);
  assert.ok(check('No charge for the quote, and nothing to pay today ($0).').ok);
});

test('derived amounts are allowed: deposit, quote plus a stated fee, unit price times quantity, hourly times hours', () => {
  assert.ok(check('A 30% deposit is $45 to lock in the slot.').ok, '30% of 150');
  assert.ok(check('With the $15 travel fee that comes to $165.').ok, 'quote + travel');
  assert.ok(check('Emergency visits add $60, so $210 tonight.').ok, 'quote + emergency');
  const perUnit = { quote: { total: 90, serviceMatched: 'Aircon servicing', lineItems: [{ amount: 90 }] } };
  assert.ok(check('Servicing 4 units is $180.', perUnit).ok, '4 x 45');
  const hourly = { quote: { total: 70, serviceMatched: 'Handyman', lineItems: [{ amount: 70 }] } };
  assert.ok(check('Three hours of handyman work is $210.', hourly).ok, '3 x 70');
});

test('multiples are only allowed for the service the quote is about', () => {
  assert.equal(check('Servicing 6 aircon units is $270.').ok, false, 'quote is for a tap repair, so 6 x 45 is not vouched for');
});

test('an invented price is caught', () => {
  const r = check('Sure, I can do it for $99 all in.');
  assert.equal(r.ok, false);
  assert.deepEqual(r.unverified, [99]);
});

test('a price that is almost right is still caught (a wrong digit is the classic slip)', () => {
  assert.equal(check('The repair is $125.').ok, false);
  assert.equal(check('That is $1,500 in total.').ok, false);
  assert.equal(check('The repair is $210.').ok, true, 'this one is real: $150 quote + $60 emergency fee');
  assert.equal(check('That will be $12 for the visit.').ok, true, '$12 is the listed parts price');
  assert.equal(check('That will be $13 for the visit.').ok, false);
});

test('one bad amount among good ones is enough to hold the reply', () => {
  const r = check('The repair is $120, call-out $30, and a $75 admin fee.');
  assert.equal(r.ok, false);
  assert.deepEqual(r.unverified, [75]);
});

test('a number the customer wrote may be repeated back', () => {
  assert.ok(check('Our price is $150. I understand your budget is $400.', { customerText: 'My budget is 400 for this' }).ok);
  assert.equal(check('Our price is $150. I can match the $300 quote.', { customerText: 'someone quoted me 250' }).ok, false);
});

test('with no price list at all, any price the AI states is held', () => {
  const r = checkReplyPrices('It will cost $80.', { quote: null, businessContext: { services: [] }, customerText: '' });
  assert.equal(r.ok, false);
});

test('replies with no amounts pass untouched, even with weird or missing context', () => {
  assert.ok(checkReplyPrices('Thanks! What time suits you on Friday?', {}).ok);
  assert.ok(checkReplyPrices('', {}).ok);
  assert.ok(checkReplyPrices(null, { quote: undefined, businessContext: undefined }).ok);
});

test('an active offer from the owner lets its numbers through', () => {
  const ctx = { businessContext: { ...bc, activeOfferNote: 'The owner offered this customer 10% off, so the total is $135 until 20 Dec.' } };
  assert.ok(check('Good news, with 10% off the total is $135.', ctx).ok);
});

test('how dense is the allowed set? an invented price should almost never slip through by luck', () => {
  // Try every whole-dollar amount from $1 to $999 that is NOT on the list or derivable, and count how many are wrongly allowed.
  let allowed = 0;
  for (let n = 1; n <= 999; n++) if (check(`That is $${n}.`).ok) allowed++;
  assert.ok(allowed <= 90, `too permissive: ${allowed} of 999 arbitrary amounts pass`);
});

test('a percentage surcharge is a percentage, not a price: "$25" is not whitelisted by a 25% surcharge', () => {
  const ctx = { businessContext: { services: [{ name: 'Pest control', basePrice: 200, afterHoursSurcharge: 25, surchargeType: 'percent' }] },
                quote: { total: 200, serviceMatched: 'Pest control', lineItems: [{ amount: 200 }] } };
  assert.equal(checkReplyPrices('Call-out is $25.', ctx).ok, false);
  assert.equal(checkReplyPrices('After hours adds 25%, so $250.', ctx).ok, true);
});
