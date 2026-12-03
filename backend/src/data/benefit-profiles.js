// Structural description of WHAT KIND of benefit each scheme gives, so the portfolio never adds up
// things that are not money a citizen receives (insurance cover, loan limits, overdrafts, future
// pensions, in-kind items).
//
// Every amount here is copied from an already-cited benefit of the same scheme (`basis` = index into
// scheme.benefits). tests/portfolio.test.js asserts each amount appears in that benefit's verbatim
// official quote, so this file cannot introduce a number the source does not state.
//
// kind:
//   RECURRING_CASH   periodic cash transfer (monthly amounts; annualised for display only)
//   ONE_TIME_CASH    single or instalment cash amount
//   INSURANCE_COVER  paid only if an insured event happens — never counted as received money
//   FUTURE_PENSION   payable from a future age, depends on contributions
//   LOAN             repayable credit — never counted as a benefit amount
//   FINANCIAL_ACCESS account/overdraft access — not money received
//   IN_KIND          goods or services (LPG connection, toolkit voucher)
//   SUBSIDY          conditional subsidy "up to" an amount — not summable
export const BENEFIT_PROFILES = {
  pmsby: { kind: "INSURANCE_COVER", basis: 0, costBasis: 1, annualCostInr: 20 },
  pmjjby: { kind: "INSURANCE_COVER", basis: 0, costBasis: 1, annualCostInr: 436 },
  apy: { kind: "FUTURE_PENSION", basis: 0 },
  pmjdy: { kind: "FINANCIAL_ACCESS", basis: 2 },
  pmuy: { kind: "IN_KIND", basis: 0 },
  stand_up_india: { kind: "LOAN", basis: 0 },
  pmmy: { kind: "LOAN", basis: 0 },
  pm_svanidhi: { kind: "LOAN", basis: 0 },
  ignoaps: { kind: "RECURRING_CASH", basis: 0, tiers: [{ minAge: 60, maxAge: 79, monthlyInr: 200 }, { minAge: 80, monthlyInr: 500 }], scope: "CENTRAL_ASSISTANCE_STATES_MAY_ADD" },
  ignwps: { kind: "RECURRING_CASH", basis: 0, tiers: [{ minAge: 0, maxAge: 79, monthlyInr: 300 }, { minAge: 80, monthlyInr: 500 }], scope: "CENTRAL_ASSISTANCE_STATES_MAY_ADD" },
  igndps: { kind: "RECURRING_CASH", basis: 0, tiers: [{ minAge: 0, maxAge: 79, monthlyInr: 300 }, { minAge: 80, monthlyInr: 500 }], scope: "CENTRAL_ASSISTANCE_STATES_MAY_ADD" },
  pm_vishwakarma: { kind: "IN_KIND", basis: 1, upToInr: 15000 },
  pmmvy: { kind: "ONE_TIME_CASH", basis: 0, amountInr: 5000, condition: "First child (₹6000 applies only if the second child is a girl)" },
  pmay_u: { kind: "SUBSIDY", basis: 0 },
  pb_old_age_pension: { kind: "RECURRING_CASH", basis: 0, tiers: [{ minAge: 0, monthlyInr: 1500 }] },
  pb_widow_assistance: { kind: "RECURRING_CASH", basis: 0, tiers: [{ minAge: 0, monthlyInr: 1500 }] },
  pb_dependent_children: { kind: "RECURRING_CASH", basis: 0, tiers: [{ minAge: 0, monthlyInr: 1500 }] },
  pb_disabled_assistance: { kind: "RECURRING_CASH", basis: 0, tiers: [{ minAge: 0, monthlyInr: 1500 }] },
  pb_acid_attack_assistance: { kind: "RECURRING_CASH", basis: 0, tiers: [{ minAge: 0, monthlyInr: 8000 }] },
  nfbs: { kind: "ONE_TIME_CASH", basis: 0, amountInr: 20000 },
};

export const CASH_KINDS = new Set(["RECURRING_CASH", "ONE_TIME_CASH"]);

export const KIND_NOTES = {
  RECURRING_CASH: "Regular cash assistance. Annual figure = monthly amount × 12, for comparison only.",
  ONE_TIME_CASH: "One-time (or instalment) cash amount.",
  INSURANCE_COVER: "Insurance cover is paid only if the insured event happens. It is not money you receive and is never added to totals.",
  FUTURE_PENSION: "Pension payable from a future age and dependent on your contributions. Not added to current totals.",
  LOAN: "A loan must be repaid. Loan limits are never added to benefit totals.",
  FINANCIAL_ACCESS: "Account and credit access. Not money you receive.",
  IN_KIND: "Goods, services or vouchers rather than cash. Not added to cash totals.",
  SUBSIDY: "A conditional subsidy 'up to' an amount. The actual amount depends on your case, so it is not added to totals.",
  UNCLASSIFIED: "Benefit type not classified. Not added to totals.",
};
