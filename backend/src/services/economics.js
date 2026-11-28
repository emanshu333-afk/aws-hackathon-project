// AI economics: privacy-conscious usage recording, cost aggregation and a transparent
// unit-economics model for the freemium plan.
//
// Recorded per event: feature, provider, model, outcome, plan, cached, retry, token counts,
// estimated cost (only when AI_MODEL_PRICING is configured) and latency. Never recorded: prompts,
// answers, messages or any profile data.
//
// unitEconomics() takes every assumption as an explicit input and echoes it back labelled as an
// assumption. Provider prices are never invented: if the AI cost per request is neither measured
// (pricing configured) nor supplied, the result is marked INCOMPLETE.
const DAY = 864e5;

/** Illustrative assumptions for demos. Each is a placeholder to be replaced with real data. */
export const ILLUSTRATIVE_ASSUMPTIONS = {
  priceInr: { value: null, note: "Defaults to PLAN_PLUS_PRICE_INR (an unvalidated hypothesis)" },
  paymentFeePct: { value: 2, note: "Assumed payment gateway fee per transaction (%). Replace with your provider's actual rate." },
  taxPct: { value: 18, note: "Assumed GST share of the customer price (%). Confirm with a tax adviser." },
  conversionRatePct: { value: 3, note: "Assumed share of active users who pay. Unvalidated." },
  aiRequestsPerFreeUserMonth: { value: 20, note: "Assumed AI explanations per free user per month (well below the free cap)." },
  aiRequestsPerPlusUserMonth: { value: 150, note: "Assumed AI explanations per paying user per month." },
  infraCostPerUserMonthInr: { value: 1, note: "Assumed hosting/database cost per active user per month (₹)." },
  fixedMonthlyCostInr: { value: 5000, note: "Assumed fixed monthly infrastructure cost (₹)." },
};

export function unitEconomics(input) {
  const a = {};
  for (const [k, d] of Object.entries(ILLUSTRATIVE_ASSUMPTIONS)) a[k] = input[k] ?? d.value;
  const missing = [];
  if (a.priceInr == null) missing.push("priceInr");
  const aiCost = input.aiCostPerRequestInr;
  if (aiCost == null) missing.push("aiCostPerRequestInr (configure AI_MODEL_PRICING and USD_INR_RATE, or pass it explicitly)");
  const assumptions = Object.fromEntries(Object.entries(a).map(([k, v]) => [k, { value: v, label: input[k] != null ? "PROVIDED" : "ILLUSTRATIVE_ASSUMPTION", note: ILLUSTRATIVE_ASSUMPTIONS[k].note }]));
  assumptions.aiCostPerRequestInr = { value: aiCost ?? null, label: input.aiCostSource ?? (aiCost != null ? "PROVIDED" : "MISSING") };
  if (missing.length) return { status: "INCOMPLETE", missing, assumptions };
  const net = a.priceInr * (1 - a.taxPct / (100 + a.taxPct)) * (1 - a.paymentFeePct / 100);
  const costPlus = a.aiRequestsPerPlusUserMonth * aiCost + a.infraCostPerUserMonthInr;
  const costFree = a.aiRequestsPerFreeUserMonth * aiCost + a.infraCostPerUserMonthInr;
  const margin = net - costPlus;
  // Per 100 active users: c paying, (100 - c) free. Break-even conversion c solves
  // c*margin = (100 - c)*costFree  =>  c = 100*costFree / (margin + costFree).
  const breakEvenPct = margin + costFree > 0 ? (100 * costFree) / (margin + costFree) : null;
  const perUserContribution = (a.conversionRatePct / 100) * margin - (1 - a.conversionRatePct / 100) * costFree;
  const round = (x) => (x == null ? null : Math.round(x * 100) / 100);
  return {
    status: "COMPLETE",
    assumptions,
    perPayingUserMonth: { netRevenueInr: round(net), costInr: round(costPlus), contributionInr: round(margin) },
    perFreeUserMonthCostInr: round(costFree),
    breakEvenConversionPct: round(breakEvenPct),
    contributionPerActiveUserMonthInr: round(perUserContribution),
    activeUsersToCoverFixedCost: perUserContribution > 0 ? Math.ceil(a.fixedMonthlyCostInr / perUserContribution) : null,
    verdict: breakEvenPct == null ? "NOT_VIABLE_AT_THESE_ASSUMPTIONS" : a.conversionRatePct >= breakEvenPct ? "COVERS_VARIABLE_COSTS_AT_ASSUMED_CONVERSION" : "DOES_NOT_COVER_COSTS_AT_ASSUMED_CONVERSION",
    caveat: "Model output from assumptions. It is not a forecast and has not been validated with real users.",
  };
}

export function makeEconomicsService(db, config) {
  async function record(event) {
    await db.aiUsageEvent.create({
      data: {
        userId: event.actorId ?? null,
        feature: String(event.feature ?? "unspecified").slice(0, 30),
        provider: String(event.provider ?? "unknown").slice(0, 20),
        model: String(event.model ?? "unknown").slice(0, 60),
        outcome: String(event.outcome ?? "UNKNOWN").slice(0, 40),
        planId: event.planId ?? null,
        cached: Boolean(event.cached),
        retry: Boolean(event.retry),
        inputTokens: event.inputTokens ?? 0,
        outputTokens: event.outputTokens ?? 0,
        estimatedCostMicroUsd: event.estimatedCostUsd == null ? null : Math.round(event.estimatedCostUsd * 1e6),
        latencyMs: event.latencyMs ?? 0,
      },
    });
  }

  async function report({ days = 30, now = new Date() } = {}) {
    const since = new Date(now.getTime() - days * DAY);
    const where = { createdAt: { gte: since } };
    const [byOutcome, byFeature, byPlan, totals, users, subs] = await Promise.all([
      db.aiUsageEvent.groupBy({ by: ["provider", "outcome"], where, _count: { _all: true } }),
      db.aiUsageEvent.groupBy({ by: ["feature", "provider", "model"], where, _count: { _all: true }, _sum: { inputTokens: true, outputTokens: true, estimatedCostMicroUsd: true } }),
      db.aiUsageEvent.groupBy({ by: ["planId", "provider"], where, _count: { _all: true } }),
      db.aiUsageEvent.aggregate({ where: { ...where, provider: { not: "local" } }, _count: { _all: true }, _sum: { inputTokens: true, outputTokens: true, estimatedCostMicroUsd: true }, _avg: { latencyMs: true } }),
      db.aiUsageEvent.findMany({ where: { ...where, provider: { not: "local" }, userId: { not: null } }, distinct: ["userId"], select: { userId: true } }),
      db.subscription.count({ where: { status: { in: ["ACTIVE", "CANCELED"] }, currentPeriodEnd: { gt: now } } }),
    ]);
    const count = (provider, outcome) => byOutcome.filter((r) => (!provider || r.provider === provider) && (!outcome || r.outcome === outcome)).reduce((s, r) => s + r._count._all, 0);
    const providerCalls = totals._count._all - count(null, "CACHE_HIT");
    const costUsd = totals._sum.estimatedCostMicroUsd == null ? null : totals._sum.estimatedCostMicroUsd / 1e6;
    const paidProviderRequests = count("gemini", "SUCCESS");
    const costPerRequestUsd = costUsd != null && paidProviderRequests ? costUsd / paidProviderRequests : null;
    return {
      window: { days, since: since.toISOString() },
      providerRequests: { total: providerCalls, successful: count("gemini", "SUCCESS"), failed: providerCalls - count("gemini", "SUCCESS"), rateLimited: count(null, "QUOTA_EXHAUSTED"), budgetExhausted: count(null, "BUDGET_EXHAUSTED"), retries: await db.aiUsageEvent.count({ where: { ...where, retry: true } }) },
      cacheHits: count(null, "CACHE_HIT"),
      deterministicAnswers: count("local", null),
      planLimitedAnswers: count("local", "PLAN_LIMIT_FALLBACK"),
      tokens: { input: totals._sum.inputTokens ?? 0, output: totals._sum.outputTokens ?? 0 },
      estimatedCost: { usd: costUsd, inr: costUsd != null && config.USD_INR_RATE ? costUsd * config.USD_INR_RATE : null, perSuccessfulRequestUsd: costPerRequestUsd, pricingConfigured: Object.keys(config.AI_MODEL_PRICING ?? {}).length > 0, note: costUsd == null ? "No model prices configured (AI_MODEL_PRICING); token counts are still recorded." : "Estimate from configured prices, not an invoice." },
      perUser: { distinctUsersWithProviderCalls: users.length, avgCostUsd: costUsd != null && users.length ? costUsd / users.length : null },
      byFeature: byFeature.map((r) => ({ feature: r.feature, provider: r.provider, model: r.model, events: r._count._all, inputTokens: r._sum.inputTokens ?? 0, outputTokens: r._sum.outputTokens ?? 0, estimatedCostUsd: r._sum.estimatedCostMicroUsd == null ? null : r._sum.estimatedCostMicroUsd / 1e6 })),
      byPlan: byPlan.map((r) => ({ planId: r.planId ?? "unknown", provider: r.provider, events: r._count._all })),
      avgProviderLatencyMs: Math.round(totals._avg.latencyMs ?? 0),
      activeSubscriptions: subs,
      measuredAiCostPerRequestInr: costPerRequestUsd != null && config.USD_INR_RATE ? costPerRequestUsd * config.USD_INR_RATE : null,
    };
  }

  /** Shared provider budget: one conditional upsert, so concurrent instances cannot overshoot. */
  async function takeProviderBudget(key, limit) {
    if (limit <= 0) return false;
    const rows = await db.$queryRaw`
      INSERT INTO "ProviderBudget" ("key", "used") VALUES (${key}, 1)
      ON CONFLICT ("key") DO UPDATE SET "used" = "ProviderBudget"."used" + 1
      WHERE "ProviderBudget"."used" < ${limit}
      RETURNING "used"`;
    return rows.length > 0;
  }

  return { record, report, takeProviderBudget };
}
