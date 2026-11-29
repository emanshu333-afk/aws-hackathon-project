// Conflict engine, benefit profiles and portfolio optimizer (pure functions, synthetic profiles).
import { describe, it, expect, vi } from "vitest";
import { SCHEMES } from "../src/data/schemes.js";
import { BENEFIT_PROFILES } from "../src/data/benefit-profiles.js";
import { evaluateAll } from "../src/engine/insights.js";
import { conflictReport, enrolmentsOf, CONFIRMED_CONFLICT, POTENTIAL_CONFLICT } from "../src/engine/conflicts.js";
import { benefitOf, buildPortfolio, optimizeCombination, greedyCombination, totalsFor } from "../src/engine/portfolio.js";
import { buildPortfolioCompareService } from "../src/services/portfolio-compare.js";

const NOW = new Date("2026-11-28T06:00:00Z");
const APPROVED = SCHEMES.filter((s) => s.reviewStatus === "APPROVED").map((s) => ({ ...s, version: { id: s.id + "-v1", version: 1, ...s, assurance: { completeness: s.knownGaps?.length ? "PARTIAL" : "COMPLETE", knownGaps: s.knownGaps ?? [] } } }));
const S = Object.fromEntries(APPROVED.map((s) => [s.id, s]));
const dob = (age) => `${NOW.getUTCFullYear() - age}-01-15`;
const evals = (profile) => evaluateAll(APPROVED, profile, { now: NOW });

// Eligible-for-Ujjwala adult woman (SC household, no LPG yet).
const ujjwalaWoman = { dateOfBirth: dob(30), gender: "female", socialCategory: "sc", householdHasLpgConnection: false, documents: [] };
// Traditional artisan who would qualify for PM Vishwakarma.
const artisan = { dateOfBirth: dob(35), engagedInTraditionalTrade: true, hadPmegpLoanLast5Years: false, hadMudraOrSvanidhiLoanLast5Years: false, familyMemberRegisteredVishwakarma: false, isGovtEmployeeFamily: false };

describe("benefit profiles are traceable to official quotes", () => {
  it("every profile points at an existing cited benefit and every amount appears in that quote", () => {
    for (const [id, p] of Object.entries(BENEFIT_PROFILES)) {
      const scheme = SCHEMES.find((s) => s.id === id);
      expect(scheme, id).toBeDefined();
      const quote = scheme.benefits[p.basis]?.citation?.quote;
      expect(quote, `${id} basis`).toBeTruthy();
      const digits = quote.replace(/,/g, "");
      const amounts = [...(p.tiers ?? []).map((t) => t.monthlyInr), p.amountInr, p.upToInr].filter((v) => v !== undefined);
      for (const a of amounts) expect(digits, `${id} amount ${a}`).toContain(String(a));
      if (p.annualCostInr !== undefined) expect(scheme.benefits[p.costBasis].citation.quote.replace(/,/g, ""), `${id} cost`).toContain(String(p.annualCostInr));
    }
  });
  it("uses the individual's age to pick the official tier", () => {
    expect(benefitOf(S.ignoaps, { dateOfBirth: dob(70) }, { now: NOW })).toMatchObject({ monthlyInr: 200, annualInr: 2400, basis: "OFFICIAL_RATE_FOR_AGE" });
    expect(benefitOf(S.ignoaps, { dateOfBirth: dob(85) }, { now: NOW })).toMatchObject({ monthlyInr: 500, annualInr: 6000 });
    expect(benefitOf(S.ignoaps, {}, { now: NOW })).toMatchObject({ monthlyInr: 200, basis: "LOWEST_TIER_AGE_UNKNOWN" });
  });
  it("insurance cover, loans, overdrafts and in-kind benefits are never summable", () => {
    for (const id of ["pmsby", "pmjjby", "pmmy", "stand_up_india", "pmjdy", "pmuy", "pm_vishwakarma", "pmay_u", "apy"]) expect(benefitOf(S[id], {}, { now: NOW }).summable, id).toBe(false);
    expect(benefitOf(S.pmsby, {}, { now: NOW })).toMatchObject({ kind: "INSURANCE_COVER", annualCostInr: 20 });
  });
});

describe("scheme conflict engine", () => {
  it("a household member's Ujjwala connection is a confirmed, cited conflict for another member", () => {
    const r = conflictReport(evals(ujjwalaWoman), { profile: ujjwalaWoman, enrolments: [], householdEnrolments: [{ schemeId: "pmuy", status: "ENROLLED", memberRef: "m1" }], now: NOW });
    const c = r.enrolmentConflicts.find((x) => x.schemeId === "pmuy");
    expect(c).toMatchObject({ status: CONFIRMED_CONFLICT, causedBy: { schemeId: "pmuy", holder: "HOUSEHOLD_MEMBER", memberRef: "m1" }, restriction: { ruleId: "pmuy-no-lpg" } });
    expect(c.restriction.citation.quote.length).toBeGreaterThan(10);
    expect(c.withdrawalAdvice).toMatch(/Do not leave/);
  });
  it("holding the scheme yourself is not a conflict with itself", () => {
    const enrolments = enrolmentsOf(ujjwalaWoman, [{ schemeId: "pmuy", status: "APPROVED" }]);
    const r = conflictReport(evals(ujjwalaWoman), { profile: ujjwalaWoman, enrolments, now: NOW });
    expect(r.enrolmentConflicts.filter((c) => c.schemeId === "pmuy")).toEqual([]);
  });
  it("a MUDRA loan makes PM Vishwakarma a POTENTIAL conflict that the repayment exception can clear", () => {
    const enrolments = [{ schemeId: "pmmy", status: "ENROLLED" }];
    const r = conflictReport(evals(artisan), { profile: artisan, enrolments, now: NOW });
    const c = r.enrolmentConflicts.find((x) => x.schemeId === "pm_vishwakarma");
    expect(c).toMatchObject({ status: POTENTIAL_CONFLICT, needsClarification: true, restriction: { ruleId: "vish-no-mudra" } });
    expect(c.questions.map((q) => q.field)).toContain("mudraOrSvanidhiLoanFullyRepaid");
    const repaid = { ...artisan, mudraOrSvanidhiLoanFullyRepaid: true };
    expect(conflictReport(evals(repaid), { profile: repaid, enrolments, now: NOW }).enrolmentConflicts.filter((x) => x.schemeId === "pm_vishwakarma")).toEqual([]);
  });
  it("PM Vishwakarma one-member-per-family applies to other members, not to the registered member", () => {
    const hh = [{ schemeId: "pm_vishwakarma", status: "ENROLLED", memberRef: "m2" }];
    const r = conflictReport(evals(artisan), { profile: artisan, householdEnrolments: hh, now: NOW });
    expect(r.enrolmentConflicts.find((x) => x.schemeId === "pm_vishwakarma")).toMatchObject({ status: CONFIRMED_CONFLICT, restriction: { ruleId: "vish-one-per-family" } });
    const own = conflictReport(evals(artisan), { profile: artisan, enrolments: [{ schemeId: "pm_vishwakarma", status: "ENROLLED" }], now: NOW });
    expect(own.enrolmentConflicts).toEqual([]);
  });
  it("reports contradictions between the profile and an enrolment instead of choosing one", () => {
    const enrolments = enrolmentsOf({ existingBenefits: ["pmuy_connection"] });
    const r = conflictReport(evals(ujjwalaWoman), { profile: ujjwalaWoman, enrolments, now: NOW });
    expect(r.contradictions).toEqual([expect.objectContaining({ field: "householdHasLpgConnection", profileValue: false, impliedValue: true, causedBy: "pmuy" })]);
  });
  it("similar benefits are UNKNOWN, never assumed to conflict", () => {
    const widow = { dateOfBirth: dob(70), gender: "female", state: "PB", isBpl: true, employmentStatus: "homemaker", ownsLandAboveLimit: false, annualFamilyIncome: 30000, ownsCommercialProperty: false, hasLargeUrbanHouse: false, isIncomeTaxPayer: false, registeredForVatOrProfessionalTax: false };
    const r = conflictReport(evals(widow), { profile: widow, now: NOW });
    const pair = r.pairwise.find((p) => p.schemes.includes("ignoaps") && p.schemes.includes("pb_old_age_pension"));
    expect(pair.status).toBe("UNKNOWN");
    expect(r.summary.confirmedConflicts).toBe(0);
  });
});

// Deterministic PRNG so the oracle comparison is reproducible.
const rng = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

describe("compatible-combination optimizer", () => {
  const brute = (items, edges) => {
    const set = new Set(edges.map(([a, b]) => [a, b].sort().join("|")));
    let best = 0;
    for (let mask = 0; mask < 1 << items.length; mask++) {
      const pick = items.filter((_, i) => mask & (1 << i));
      if (pick.some((a, i) => pick.slice(i + 1).some((b) => set.has([a.id, b.id].sort().join("|"))))) continue;
      best = Math.max(best, pick.reduce((s, p) => s + p.weight, 0));
    }
    return best;
  };
  it("matches brute force on 400 seeded random conflict graphs and never loses to greedy", () => {
    const r = rng(42);
    let greedyWorse = 0;
    for (let t = 0; t < 400; t++) {
      const n = 2 + Math.floor(r() * 10);
      const items = Array.from({ length: n }, (_, i) => ({ id: "s" + i, weight: 1 + Math.floor(r() * 100) }));
      const edges = [];
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (r() < 0.3) edges.push(["s" + i, "s" + j]);
      const exact = optimizeCombination(items, edges);
      expect(exact.weight, `case ${t}`).toBe(brute(items, edges));
      const g = greedyCombination(items, edges);
      expect(g.weight).toBeLessThanOrEqual(exact.weight);
      if (g.weight < exact.weight) greedyWorse++;
    }
    expect(greedyWorse).toBeGreaterThan(0); // the exact search matters on real conflict structures
  });
  it("classic case: one high-value scheme conflicting with two that together are worth more", () => {
    const items = [{ id: "a", weight: 10 }, { id: "b", weight: 6 }, { id: "c", weight: 6 }];
    const edges = [["a", "b"], ["a", "c"]];
    expect(greedyCombination(items, edges).chosen).toEqual(["a"]);
    expect(optimizeCombination(items, edges).chosen.sort()).toEqual(["b", "c"]);
  });
});

describe("benefit portfolio", () => {
  const widow = { dateOfBirth: dob(70), gender: "female", maritalStatus: "widowed", state: "PB", isBpl: true, employmentStatus: "homemaker", ownsLandAboveLimit: false, annualFamilyIncome: 30000, ownsCommercialProperty: false, hasLargeUrbanHouse: false, isIncomeTaxPayer: false, registeredForVatOrProfessionalTax: false, hasBankAccount: true, documents: ["aadhaar"] };
  it("reports overlapping same-category cash as a range, never a single inflated total", () => {
    const p = buildPortfolio(evals(widow), { profile: widow, now: NOW });
    // Central NSAP pensions (₹200 + ₹300/month) and the Punjab pension (₹1,500/month) have no
    // official statement about combining them: largest single ₹18,000, sum ₹24,000.
    const t = p.totals.potentialToConfirm;
    expect(t.includedSchemes.sort()).toEqual(["ignoaps", "ignwps", "pb_old_age_pension"]);
    expect(t.recurringCashPerYear).toEqual({ minInr: 18000, maxInr: 24000, certain: false });
    expect(t.overlapGroups[0].schemes.sort()).toEqual(["ignoaps", "ignwps", "pb_old_age_pension"]);
    expect(p.totals.potentialConfirmed.notAddedToTotals.map((x) => x.schemeId)).toContain("pmsby");
  });
  it("never adds insurance cover, loans or user-reported and potential amounts together", () => {
    const person = { ...widow, existingBenefits: ["pmsby"] };
    const enrolments = enrolmentsOf(person, [{ schemeId: "ignoaps", status: "APPROVED" }]);
    const p = buildPortfolio(evals(person), { profile: person, enrolments, now: NOW });
    expect(p.totals.userReported.includedSchemes).toEqual(["ignoaps"]);
    expect(p.totals.userReported.recurringCashPerYear).toMatchObject({ minInr: 2400, maxInr: 2400 });
    expect(p.totals.userReported.notAddedToTotals.map((x) => x.schemeId)).toContain("pmsby");
    expect(p.totals.potentialConfirmed.includedSchemes).not.toContain("ignoaps");
    expect(p.entries.find((e) => e.schemeId === "ignoaps").benefitStatus).toBe("USER_REPORTED_APPROVED");
    expect(p.entries.find((e) => e.schemeId === "pmsby").benefitStatus).toBe("USER_REPORTED_HELD");
  });
  it("excludes a scheme blocked by a household enrolment and explains why", () => {
    const p = buildPortfolio(evals(ujjwalaWoman), { profile: ujjwalaWoman, householdEnrolments: [{ schemeId: "pmuy", status: "ENROLLED", memberRef: "m1" }], now: NOW });
    expect(p.recommendation.selected).not.toContain("pmuy");
    expect(p.recommendation.excluded.find((e) => e.schemeId === "pmuy")).toMatchObject({ reason: "CONFLICTS_WITH_EXISTING_ENROLMENT" });
    expect(p.entries.find((e) => e.schemeId === "pmuy").benefitStatus).toBe("BLOCKED_BY_EXISTING_ENROLMENT");
  });
  it("unknown application windows produce a 'check window' action, never an implied open window", () => {
    const p = buildPortfolio(evals(widow), { profile: widow, now: NOW });
    const e = p.entries.find((x) => x.schemeId === "pb_old_age_pension");
    expect(e.application.windowOpen).toBeNull();
    expect(e.nextActions.map((a) => a.type)).toContain("CHECK_WINDOW");
  });
  it("does not present an age unlock decades away as a current opportunity", () => {
    const young = { dateOfBirth: dob(31), isBpl: true, documents: [] };
    const p = buildPortfolio(evals(young), { profile: young, now: NOW });
    expect(p.entries.map((e) => e.schemeId)).not.toContain("ignoaps"); // turns 60 in ~29 years
    const nearly = { dateOfBirth: `${NOW.getUTCFullYear() - 59}-06-01`, isBpl: true, documents: [] }; // 59 now, turns 60 on 1 June next year
    const e = buildPortfolio(evals(nearly), { profile: nearly, now: NOW }).entries.find((x) => x.schemeId === "ignoaps");
    expect(e.eligibility).toBe("COMING_SOON");
    expect(e.nextActions).toEqual([expect.objectContaining({ type: "WAIT" })]);
  });
  it("flags same-kind cash benefits split across status groups instead of letting them look additive", () => {
    const p = buildPortfolio(evals(widow), { profile: widow, now: NOW });
    const t = p.totals;
    // Whatever the grouping, any unknown-combinability pension pair across groups must be listed.
    const groupOf = (id) => (t.potentialConfirmed.includedSchemes.includes(id) ? "c" : t.potentialToConfirm.includedSchemes.includes(id) ? "t" : null);
    const split = [["ignoaps", "ignwps"], ["ignoaps", "pb_old_age_pension"], ["ignwps", "pb_old_age_pension"]].filter(([a, b]) => groupOf(a) && groupOf(b) && groupOf(a) !== groupOf(b));
    for (const [a, b] of split) expect(t.crossGroupOverlaps.some((o) => o.schemes.includes(a) && o.schemes.includes(b))).toBe(true);
    expect(Array.isArray(t.crossGroupOverlaps)).toBe(true);
  });
  it("totalsFor treats CONDITIONAL pairs as a range", () => {
    const mk = (id, annualInr) => ({ schemeId: id, categories: ["x"], benefit: { kind: "RECURRING_CASH", summable: true, annualInr } });
    const t = totalsFor([mk("a", 1000), mk("b", 500)], [{ schemes: ["a", "b"], status: "CONDITIONAL" }]);
    expect(t.recurringCashPerYear).toEqual({ minInr: 1000, maxInr: 1500, certain: false });
  });

  it("computes drop-vs-switch trade-offs when an enrolled scheme blocks another candidate", () => {
    const p = buildPortfolio(evals(artisan), { profile: artisan, enrolments: [{ schemeId: "pmmy", status: "ENROLLED" }], now: NOW });
    const opt = p.recommendation.switchOptions.find((o) => o.dropScheme.schemeId === "pmmy" && o.unlockScheme.schemeId === "pm_vishwakarma");
    expect(opt).toBeDefined();
    expect(opt.verdict).toBe("TRADE_OFF");
    expect(opt.netAnnualCashDeltaInr).toBeNull();
    expect(opt.caution).toMatch(/Do not withdraw/i);
    expect(p.conflicts.switchTradeoffs).toEqual(p.recommendation.switchOptions);
  });
});

describe("Gemini multi-scheme comparison (portfolio-compare)", () => {
  const mkCitizen = (profile, applications = []) => ({
    planningContext: async () => ({ schemes: APPROVED, profile, applications, memberEnrolments: [] }),
  });

  it("recommends GO_FOR_ONE when one scheme is ineligible, and keeps PII out of Gemini prompts", async () => {
    const piiProfile = {
      ...ujjwalaWoman,
      name: "Meera Devi",
      email: "meera@example.test",
      annualFamilyIncome: 45000,
      hasBankAccount: true,
      isBpl: true,
      state: "PB",
    };
    let sentPrompt = "";
    const ai = {
      enabled: () => true,
      generate: vi.fn(async ({ prompt }) => {
        sentPrompt = prompt;
        return {
          output: {
            headline: "Go for Pradhan Mantri Ujjwala Yojana (PMUY)",
            summary: "Ujjwala passes your rules [1] while Old Age Pension requires higher age.",
            bullets: ["Ujjwala matches your household status [1]."],
            reasonsByScheme: [
              { schemeId: "pmuy", stance: "RECOMMENDED", reason: "Meets verified criteria [1]." },
              { schemeId: "ignoaps", stance: "AVOID_OR_WAIT", reason: "Age rule not met." },
            ],
            citations: [1],
          },
          model: "gemini-4-hydrogen",
        };
      }),
    };
    const svc = buildPortfolioCompareService({ ai, citizen: mkCitizen(piiProfile) });
    const res = await svc.compare("u1", { schemeIds: ["pmuy", "ignoaps"], now: NOW });
    expect(res.verdict).toBe("GO_FOR_ONE");
    expect(res.recommendedSchemeIds).toEqual(["pmuy"]);
    expect(res.mode).toBe("ai");
    expect(res.model).toBe("gemini-4-hydrogen");
    expect(sentPrompt).not.toContain("Meera");
    expect(sentPrompt).not.toContain("meera@example.test");
    expect(sentPrompt).not.toContain(piiProfile.dateOfBirth);
    expect(sentPrompt).not.toContain("45000");
  });

  it("recommends GO_FOR_ALL when schemes are compatible and GO_FOR_NEITHER when none qualify", async () => {
    const compatProfile = { dateOfBirth: dob(35), hasBankAccount: true };
    const noAi = { enabled: () => false };
    const svc = buildPortfolioCompareService({ ai: noAi, citizen: mkCitizen(compatProfile) });
    const both = await svc.compare("u1", { schemeIds: ["pmsby", "pmjjby"], now: NOW });
    expect(both.verdict).toBe("GO_FOR_ALL");
    expect(both.recommendedSchemeIds).toEqual(expect.arrayContaining(["pmsby", "pmjjby"]));

    const youngNoQualify = { dateOfBirth: dob(15), gender: "male", isBpl: false };
    const neither = await buildPortfolioCompareService({ ai: noAi, citizen: mkCitizen(youngNoQualify) }).compare("u2", {
      schemeIds: ["ignoaps", "ignwps"],
      now: NOW,
    });
    expect(neither.verdict).toBe("GO_FOR_NEITHER");
    expect(neither.recommendedSchemeIds).toEqual([]);
  });

  it("rejects fabricated AI numbers and falls back to cited deterministic comparison", async () => {
    const compatProfile = { dateOfBirth: dob(35), hasBankAccount: true };
    const badAi = {
      enabled: () => true,
      generate: vi.fn(async () => ({
        output: {
          headline: "Guaranteed Rs. 999999 payout",
          summary: "Both give 999999 cash [1].",
          bullets: ["Claim 999999 [1]."],
          reasonsByScheme: [],
          citations: [1],
        },
        model: "gemini-4-hydrogen",
      })),
    };
    const res = await buildPortfolioCompareService({ ai: badAi, citizen: mkCitizen(compatProfile) }).compare("u1", {
      schemeIds: ["pmsby", "pmjjby"],
      now: NOW,
    });
    expect(res.mode).toBe("verified_template_after_rejection");
    expect(res.headline).not.toContain("999999");
    expect(res.citations.length).toBeGreaterThan(0);
  });
});
