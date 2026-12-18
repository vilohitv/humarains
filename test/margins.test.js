'use strict';
// Guards the pricing: every paid plan, and every extra pack, must keep a worst-case margin of at least 50%
// under the assumptions in scripts/margin.js. If you raise a limit or cut a price, this fails until the maths works again.
const test = require('node:test');
const assert = require('node:assert');
const { PLANS, PLAN_ORDER } = require('../src/config/plans');
const { planWorstCase, packMargin } = require('../scripts/margin');

for (const k of PLAN_ORDER.filter((x) => PLANS[x].price > 0)) {
  test(`margin: ${PLANS[k].name} keeps at least 50% when every included send is used`, () => {
    const w = planWorstCase(PLANS[k]);
    assert.ok(Number.isFinite(w.sends), `${k} must have a finite send volume`);
    assert.ok(w.margin >= 0.5, `${k} worst-case margin ${(w.margin * 100).toFixed(1)}% is below 50%`);
  });
}
test('margin: an extra pack keeps at least 50%', () => {
  assert.ok(packMargin().margin >= 0.5);
});
