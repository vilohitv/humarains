'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { PLANS, PLAN_ORDER, OVERAGE, canBuyOverage, isUnlimited } = require('../src/config/plans');

const num = (v) => (isUnlimited(v) ? Infinity : v);

test('plans: price ladder and yearly price (two months free)', () => {
  assert.deepStrictEqual(PLAN_ORDER.map((k) => PLANS[k].price), [0, 99, 249, 449]);
  for (const k of ['starter', 'growth', 'business']) assert.strictEqual(PLANS[k].annualPrice, PLANS[k].price * 10, k);
});

test('plans: no plan drops something a cheaper plan has', () => {
  for (let i = 1; i < PLAN_ORDER.length; i++) {
    const lo = PLANS[PLAN_ORDER[i - 1]], hi = PLANS[PLAN_ORDER[i]];
    for (const f of ['leadSendsLimit', 'whatsappLimit', 'workflowsLimit', 'autopilotDailyCap', 'campaignMax']) {
      assert.ok(num(hi[f]) >= num(lo[f]), `${hi.key}.${f} < ${lo.key}.${f}`);
    }
    for (const f of ['whatsapp', 'calendar', 'autonomousMode', 'autoFollowUp', 'workflowAdvancedSteps', 'dealInsights', 'leadScoring']) {
      assert.ok(!lo[f] || hi[f], `${hi.key} lost ${f}`);
    }
  }
});

test('plans: Starter replies automatically and books; follow-ups start on Growth', () => {
  assert.ok(PLANS.starter.autonomousMode && PLANS.starter.calendar);
  assert.ok(!PLANS.starter.autoFollowUp && PLANS.growth.autoFollowUp);
});

test('overage: every paid plan can buy packs; Free cannot; pack is 100 sends for $29', () => {
  assert.deepStrictEqual([OVERAGE.packSize, OVERAGE.priceUsd], [100, 29]);
  assert.ok(canBuyOverage('starter') && canBuyOverage('growth') && canBuyOverage('business') && canBuyOverage('enterprise'));
  assert.ok(!canBuyOverage('free'));
});
