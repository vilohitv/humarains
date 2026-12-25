'use strict';
// Checks the Singapore rules in scripts/finance.js against worked examples (CPF Board 2026 ceilings, IRAS exemption schemes).
const test = require('node:test');
const assert = require('node:assert');
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.005, `${a} != ${b}`);
const { cpfEmployerAnnual, sdlMonthly, corporateTaxSgd, scenario } = require('../scripts/finance');

test('CPF: employer 17% of ordinary wages up to the S$8,000 ceiling', () => {
  near(cpfEmployerAnnual(5000, 12), 0.17 * 5000 * 12);
  near(cpfEmployerAnnual(9000, 12), 0.17 * 8000 * 12);   // pay above the ceiling attracts no extra CPF
});
test('CPF: the S$102,000 annual ceiling caps bonus wages', () => {
  // S$8,000 a month: ordinary 96,000, so only S$6,000 of the S$8,000 bonus is CPF-able
  near(cpfEmployerAnnual(8000, 13), 0.17 * 102000);
  near(cpfEmployerAnnual(4000, 13), 0.17 * 52000);       // under the ceiling the whole bonus counts
});
test('SDL: 0.25% of pay, minimum S$2 and maximum S$11.25', () => {
  near(sdlMonthly(3000), 7.5);
  near(sdlMonthly(500), 2);
  near(sdlMonthly(20000), 11.25);
});
test('corporate tax: partial exemption and start-up exemption', () => {
  near(corporateTaxSgd(100000, false), (100000 - 52500) * 0.17);   // 75% of 10k + 50% of 90k exempt
  near(corporateTaxSgd(100000, true), 25000 * 0.17);               // 75% of 100k exempt
  near(corporateTaxSgd(-5000, false), 0);
  near(corporateTaxSgd(1000000, false), (1000000 - 102500) * 0.17); // exemptions stop mattering at scale
});
test('model: no tax in a loss-making month, and net = pre-tax - tax', () => {
  const small = scenario(100), big = scenario(2000);
  assert.strictEqual(small.taxUsd, 0);
  assert.ok(small.preTax < 0);
  assert.ok(Math.abs(big.net - (big.preTax - big.taxUsd)) < 1e-6);
});
