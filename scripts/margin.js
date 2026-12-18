#!/usr/bin/env node
/**
 * scripts/margin.js — worst-case margin per plan, straight from src/config/plans.js.
 *
 * Worst case = the owner uses every AI reply and every WhatsApp message the plan includes, every month.
 * Margin = (price - AI cost - Stripe fee) / price. Hosting, support and your own time are not counted here.
 * Meta's WhatsApp message fees are billed to each owner's own WhatsApp Business account, so they are not a Humarains cost.
 *
 * Assumptions (override with env vars to match your real bill):
 *   AI_COST_PER_SEND   AI cost of one sent reply, all the calls behind it. ~0.02 on Claude Haiku 4.5 ($1 / $5 per 1M tokens),
 *                      about 0.002 on Claude Haiku 5.5 ($0.10 / $0.50). An estimate: check it against the Anthropic console.
 *   OVERHEAD_FACTOR    Multiplier for AI that is not counted per send (Agent chat, Autopilot, scoring, deal insights).
 *   STRIPE_PCT, STRIPE_FIXED   Card fees, 2.9% + $0.30 by default.
 */
'use strict';
const { PLANS, PLAN_ORDER, OVERAGE, isUnlimited } = require('../src/config/plans');

const A = {
  aiPerSend: parseFloat(process.env.AI_COST_PER_SEND || '0.02'),
  overhead:  parseFloat(process.env.OVERHEAD_FACTOR || '2'),
  stripePct: parseFloat(process.env.STRIPE_PCT || '0.029'),
  stripeFixed: parseFloat(process.env.STRIPE_FIXED || '0.30'),
};
const costPerSend = () => A.aiPerSend * A.overhead;
const stripeFee = (amount) => amount * A.stripePct + A.stripeFixed;

function planWorstCase(plan) {
  const sends = (isUnlimited(plan.leadSendsLimit) ? Infinity : plan.leadSendsLimit) + (isUnlimited(plan.whatsappLimit) ? Infinity : plan.whatsappLimit);
  const cost = sends * costPerSend() + stripeFee(plan.price);
  return { sends, cost, margin: Number.isFinite(cost) ? (plan.price - cost) / plan.price : -Infinity };
}
function packMargin() {
  const cost = OVERAGE.packSize * costPerSend() + stripeFee(OVERAGE.priceUsd);
  return { cost, margin: (OVERAGE.priceUsd - cost) / OVERAGE.priceUsd };
}

if (require.main === module) {
  console.log(`AI cost per send: $${A.aiPerSend} x overhead ${A.overhead} = $${costPerSend().toFixed(3)}; Stripe ${(A.stripePct * 100).toFixed(1)}% + $${A.stripeFixed}\n`);
  for (const k of PLAN_ORDER.filter((x) => PLANS[x].price > 0)) {
    const p = PLANS[k], w = planWorstCase(p);
    console.log(`${p.name.padEnd(8)} $${String(p.price).padEnd(4)} worst-case sends ${String(w.sends).padEnd(5)} cost $${w.cost.toFixed(2).padEnd(7)} margin ${(w.margin * 100).toFixed(0)}%`);
  }
  const pm = packMargin();
  console.log(`Pack     $${OVERAGE.priceUsd}   ${OVERAGE.packSize} sends             cost $${pm.cost.toFixed(2).padEnd(7)} margin ${(pm.margin * 100).toFixed(0)}%`);
}
module.exports = { planWorstCase, packMargin, costPerSend, assumptions: A };
