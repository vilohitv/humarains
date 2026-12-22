#!/usr/bin/env node
/**
 * scripts/finance.js — company-level profit model for a Singapore company, with employees and taxes.
 *
 *   node scripts/finance.js                 prints the P&L at several customer counts and the 50% net-margin budget
 *   node scripts/finance.js --customers=2500   one scenario in full
 *   FX_SGD_PER_USD=1.35 TARGET_NET=0.4 node scripts/finance.js      override a few knobs from the shell
 *
 * Net margin here = (revenue - AI - card fees - hosting - marketing - payroll and employer costs - corporate tax) / revenue.
 * Prices are in USD; Singapore salaries, CPF and tax are in SGD and converted at FX_SGD_PER_USD.
 *
 * Singapore rules used (checked December 2026, confirm with IRAS and CPF Board or an accountant before relying on them):
 *   - Corporate income tax 17% flat. Start-up exemption (first 3 years): 75% of the first S$100k and 50% of the next S$100k
 *     of chargeable income exempt. Otherwise partial exemption: 75% of the first S$10k and 50% of the next S$190k exempt.
 *   - Employer CPF 17% for Singapore citizens and PRs aged 55 or under, on ordinary wages up to S$8,000 a month (2026 ceiling),
 *     and the S$102,000 a year ceiling on all CPF wages.
 *   - Skills Development Levy 0.25% of monthly pay, minimum S$2 and maximum S$11.25 per employee.
 *   - Not modelled: foreign-hire levies and Employment Pass costs, the one-off YA2026 CIT rebate, GST registration costs,
 *     VAT or sales tax on sales abroad, R&D deductions, grants, interest, and equity compensation.
 * The staffing plan and the cost-per-customer figures are ASSUMPTIONS, not facts about your business. Change them in A below.
 */
'use strict';
const { PLANS, PLAN_ORDER, isUnlimited } = require('../src/config/plans');
const margin = require('./margin');

const num = (k, d) => (process.env[k] !== undefined ? parseFloat(process.env[k]) : d);

const A = {
  fx: num('FX_SGD_PER_USD', 1.30),           // SGD per USD: an assumption, set it to today's rate
  targetNet: num('TARGET_NET', 0.50),        // net margin you want after tax
  mix: { starter: 0.25, growth: 0.55, business: 0.20 },   // share of paying customers: a guess until you have real sign-ups
  yearlyShare: num('YEARLY_SHARE', 0.25),    // share of customers on yearly billing (10 months' price paid once a year)
  utilization: num('UTILIZATION', 0.30),     // typical share of included sends actually used (margin.js assumes 100% as worst case)
  hostingBase: num('HOSTING_BASE_USD', 1500),        // per month: servers, database, monitoring, email, tools
  hostingPerCustomer: num('HOSTING_PER_CUSTOMER_USD', 3),
  marketingPct: num('MARKETING_PCT', 0.10),  // paid acquisition and content as a share of revenue
  employmentExtraPct: num('EMPLOYMENT_EXTRA_PCT', 0.10),  // insurance, equipment, hiring, office on top of pay and CPF
  months13: 13,                              // 12 months plus one month bonus (Additional Wage)
  startupExemption: process.env.STARTUP_EXEMPTION === '1',  // true only in the first three years of assessment
  sgCustomerShare: num('SG_CUSTOMER_SHARE', 0),  // share of revenue from Singapore customers
  pricesIncludeGst: process.env.PRICES_INCLUDE_GST === '1', // if true, Singapore customers' prices have 9% GST inside them
  gstRate: 0.09,
  // Headcount by customer count, monthly gross pay in SGD (ordinary wage). Edit to match your real hiring plan.
  roles: [
    { name: 'Founder',          sgd: 8000,  count: () => 1 },
    { name: 'Engineers',        sgd: 10000, count: (n) => 2 + Math.floor(n / 1000) },
    { name: 'Support',          sgd: 4500,  count: (n) => (n < 50 ? 0 : Math.ceil(n / 300)) },
    { name: 'Sales and onboarding', sgd: 6000, count: (n) => (n < 200 ? 0 : Math.ceil(n / 500)) },
    { name: 'Operations and finance', sgd: 6000, count: (n) => (n < 500 ? 0 : Math.ceil(n / 1500)) },
  ],
};

// ---- Singapore rules -------------------------------------------------------------------------------------------------
const CPF_EMPLOYER = 0.17, CPF_OW_CEILING = 8000, CPF_ANNUAL_CEILING = 102000;
const SDL_RATE = 0.0025, SDL_MIN = 2, SDL_MAX = 11.25;

function cpfEmployerAnnual(monthlyPay, months = 13) {
  const ow = Math.min(monthlyPay, CPF_OW_CEILING);
  const aw = Math.min(monthlyPay * (months - 12), Math.max(0, CPF_ANNUAL_CEILING - ow * 12));
  return CPF_EMPLOYER * (ow * 12 + aw);
}
function sdlMonthly(monthlyPay) { return Math.min(SDL_MAX, Math.max(SDL_MIN, SDL_RATE * monthlyPay)); }

function corporateTaxSgd(chargeableIncome, startup = false) {
  if (chargeableIncome <= 0) return 0;
  const tiers = startup ? [[100000, 0.75], [100000, 0.50]] : [[10000, 0.75], [190000, 0.50]];
  let left = chargeableIncome, exempt = 0;
  for (const [size, pct] of tiers) { const part = Math.min(left, size); exempt += part * pct; left -= part; }
  return (chargeableIncome - exempt) * 0.17;
}

// ---- model -----------------------------------------------------------------------------------------------------------
function revenuePerCustomerMonthly() {
  const paid = PLAN_ORDER.filter((k) => PLANS[k].price > 0);
  const avgPrice = paid.reduce((s, k) => s + (A.mix[k] || 0) * PLANS[k].price, 0);
  const yearlyFactor = 1 - A.yearlyShare + A.yearlyShare * (10 / 12);   // yearly plans pay 10 months for 12
  const gst = A.pricesIncludeGst ? 1 - A.sgCustomerShare * (A.gstRate / (1 + A.gstRate)) : 1;
  return avgPrice * yearlyFactor * gst;
}
function aiCostPerCustomerMonthly() {
  const paid = PLAN_ORDER.filter((k) => PLANS[k].price > 0);
  const sends = paid.reduce((s, k) => s + (A.mix[k] || 0) * margin.planWorstCase(PLANS[k]).sends, 0);
  return sends * A.utilization * margin.costPerSend();
}
function payroll(n) {
  let usd = 0, heads = 0; const lines = [];
  for (const r of A.roles) {
    const c = r.count(n); if (!c) continue;
    const annualSgd = r.sgd * A.months13 + cpfEmployerAnnual(r.sgd, A.months13) + sdlMonthly(r.sgd) * A.months13;
    const loaded = annualSgd * (1 + A.employmentExtraPct);
    usd += (c * loaded / 12) / A.fx; heads += c; lines.push({ role: r.name, count: c, loadedSgdPerYear: Math.round(loaded) });
  }
  return { usd, heads, lines };
}
function scenario(n) {
  const rev = n * revenuePerCustomerMonthly();
  const ai = n * aiCostPerCustomerMonthly();
  const charges = n * ((1 - A.yearlyShare) + A.yearlyShare / 12);           // card charges per month
  const card = rev * margin.assumptions.stripePct + charges * margin.assumptions.stripeFixed;
  const hosting = A.hostingBase + n * A.hostingPerCustomer;
  const marketing = rev * A.marketingPct;
  const pay = payroll(n);
  const preTax = rev - ai - card - hosting - marketing - pay.usd;
  const taxUsd = corporateTaxSgd(preTax * 12 * A.fx, A.startupExemption) / 12 / A.fx;
  const net = preTax - taxUsd;
  return { n, rev, ai, card, hosting, marketing, payroll: pay.usd, heads: pay.heads, lines: pay.lines, preTax, taxUsd, net, netMargin: rev ? net / rev : 0 };
}
/** What can be spent on everything except AI and card fees (payroll, hosting, marketing) for the target net margin, at ~17% tax. */
function fixedBudget(n, target = A.targetNet) {
  const rev = n * revenuePerCustomerMonthly();
  const variable = n * aiCostPerCustomerMonthly() + rev * margin.assumptions.stripePct + n * ((1 - A.yearlyShare) + A.yearlyShare / 12) * margin.assumptions.stripeFixed;
  return { rev, budget: rev - variable - target * rev / (1 - 0.17) };   // net = (rev - costs) * (1 - 17%) at scale
}

const $ = (v) => '$' + Math.round(v).toLocaleString('en-US');
const pct = (v) => (v * 100).toFixed(0) + '%';
if (require.main === module) {
  const arg = (process.argv.find((a) => a.startsWith('--customers=')) || '').split('=')[1];
  console.log(`Revenue per customer ${$(revenuePerCustomerMonthly())}/month (mix ${JSON.stringify(A.mix)}, ${pct(A.yearlyShare)} yearly billing); AI per customer ${$(aiCostPerCustomerMonthly())}/month at ${pct(A.utilization)} utilisation; 1 USD = ${A.fx} SGD\n`);
  const counts = arg ? [parseInt(arg, 10)] : [100, 500, 1000, 2000, 3500, 4500];
  console.log('customers    MRR  staff   payroll  marketing  other   pre-tax    tax       net   net margin');
  for (const n of counts) {
    const s = scenario(n);
    console.log(`${String(n).padStart(9)} ${$(s.rev).padStart(8)} ${String(s.heads).padStart(5)} ${$(s.payroll).padStart(9)} ${$(s.marketing).padStart(9)} ${$(s.ai + s.card + s.hosting).padStart(7)} ${$(s.preTax).padStart(9)} ${$(s.taxUsd).padStart(8)} ${$(s.net).padStart(9)} ${pct(s.netMargin).padStart(9)}`);
  }
  if (arg) { const s = scenario(parseInt(arg, 10)); console.log('\nTeam:'); s.lines.forEach((l) => console.log(`  ${l.count} x ${l.role}, about S$${l.loadedSgdPerYear.toLocaleString('en-US')} a year each with CPF, levy and extras`)); }
  console.log(`\nFor a ${pct(A.targetNet)} net margin after 17% tax, payroll + hosting + marketing together can be at most:`);
  for (const n of [1000, 2000, 3500, 4500]) { const b = fixedBudget(n); const s = scenario(n); console.log(`  ${String(n).padStart(5)} customers: ${$(b.budget)}/month (${pct(b.budget / b.rev)} of revenue); the model spends ${$(s.payroll + s.hosting + s.marketing)}`); }
}
module.exports = { A, cpfEmployerAnnual, sdlMonthly, corporateTaxSgd, scenario, fixedBudget, revenuePerCustomerMonthly, aiCostPerCustomerMonthly };
