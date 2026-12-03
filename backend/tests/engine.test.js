import { describe, it, expect } from "vitest";
import {
  evaluateScheme, evaluateNode, simulate, validateRuleTree, documentReadiness,
  ELIGIBLE, NOT_ELIGIBLE, NEEDS_INFO, PASS, FAIL, UNKNOWN,
} from "../src/engine/eligibility.js";
import { ageOn, dateTurning, profileSchema } from "../src/engine/fields.js";
import { evaluateAll, compatibilityOf, compatibilityReport, barrierReport, rankEligible } from "../src/engine/insights.js";
import { SCHEMES } from "../src/data/schemes.js";

const NOW = new Date("2026-11-28T06:00:00Z");
// Shape curated data like the DB store does (only APPROVED versions are usable).
const asStored = (s) => ({ ...s, version: s.reviewStatus === "APPROVED" ? { id: s.id + "-v1", ...s } : null });
const ALL = SCHEMES.map(asStored);
const APPROVED = ALL.filter((s) => s.version);
const S = Object.fromEntries(ALL.map((s) => [s.id, s]));
const ev = (id, profile) => evaluateScheme(S[id], S[id].version, profile, { now: NOW });
const dob = (age, monthsExtra = 0) => {
  const d = new Date(NOW);
  d.setUTCFullYear(d.getUTCFullYear() - age);
  d.setUTCMonth(d.getUTCMonth() - monthsExtra);
  return d.toISOString().slice(0, 10);
};

describe("curated scheme data integrity", () => {
  it("every rule tree is structurally valid", () => {
    for (const s of SCHEMES) expect(validateRuleTree(s.rules), s.id).toEqual([]);
  });
  it("every approved rule leaf carries an official citation", () => {
    const leaves = (n) => (n.all || n.any ? (n.all ?? n.any).flatMap(leaves) : n.not ? leaves(n.not) : [n]);
    for (const s of APPROVED)
      for (const l of leaves(s.rules)) {
        expect(l.citation?.quote, `${s.id}/${l.id}`).toBeTruthy();
        expect(new URL(l.citation.url).hostname).toMatch(/(\.|^)(gov|nic)\.in$/);
      }
  });
  it("only allowlisted official domains are used as sources", () => {
    for (const s of SCHEMES) expect(new URL(s.sourceUrl).hostname).toMatch(/(gov|nic)\.in$/);
  });
  it("schemes with unresolved evidence stay out of the engine", () => {
    expect(S.nfbs.version).toBeNull(); // age range/amount conflict unresolved
    expect(S.pmay_g.version).toBeNull(); // operational period unconfirmed
    // PMAY-U and PM SVANidhi conflicts were resolved with their current official guidelines.
    expect(S.pmay_u.version).not.toBeNull();
    expect(S.pm_svanidhi.version).not.toBeNull();
  });
});
it("keeps a published lending period separate from application availability",()=>{
  const s=SCHEMES.find(s=>s.id==="pm_svanidhi");
  const r=evaluateScheme(s,{...s,assurance:{applicationWindow:s.applicationWindow}},{});
  expect(r.application).toEqual({windowOpen:null,deadline:null,windowStatus:"UNKNOWN"});
  expect(s.applicationWindow.lendingPeriodUntil).toBe("2030-03-31");
});

describe("three-valued logic", () => {
  const facts = { a: true, b: false };
  const leaf = (id, field) => ({ id, field, op: "isTrue", label: id });
  it("AND / OR / NOT with unknowns", () => {
    expect(evaluateNode({ all: [leaf("1", "a"), leaf("2", "x")] }, facts).result).toBe(UNKNOWN);
    expect(evaluateNode({ all: [leaf("1", "b"), leaf("2", "x")] }, facts).result).toBe(FAIL);
    expect(evaluateNode({ any: [leaf("1", "a"), leaf("2", "x")] }, facts).result).toBe(PASS);
    expect(evaluateNode({ any: [leaf("1", "b"), leaf("2", "x")] }, facts).result).toBe(UNKNOWN);
    expect(evaluateNode({ not: leaf("1", "a") }, facts).result).toBe(FAIL);
    expect(evaluateNode({ not: leaf("1", "x") }, facts).result).toBe(UNKNOWN);
  });
  it("rejects malformed trees", () => {
    expect(validateRuleTree({ all: [] })).not.toEqual([]);
    expect(validateRuleTree({ id: "x", field: "nope", op: "eq", label: "l" })).not.toEqual([]);
    expect(validateRuleTree({ id: "x", field: "age", op: "between", value: 5, label: "l" })).not.toEqual([]);
  });
});

describe("scheme evaluation", () => {
  it("fully eligible citizen", () => {
    const r = ev("pmsby", { dateOfBirth: dob(30), hasBankAccount: true, documents: ["bank_account_details"] });
    expect(r.status).toBe(ELIGIBLE);
    expect(r.documentReadiness.status).toBe("READY");
    expect(r.rules.every((l) => l.result === PASS && l.citation.quote)).toBe(true);
  });
  it("missing information never means ineligible", () => {
    const r = ev("pmsby", {});
    expect(r.status).toBe(NEEDS_INFO);
    expect(r.missingInformation.map((m) => m.field).sort()).toEqual(["dateOfBirth", "hasBankAccount"]);
  });
  it("age boundaries are inclusive and exact to the day", () => {
    expect(ev("pmjjby", { dateOfBirth: dob(18), hasBankAccount: true }).status).toBe(ELIGIBLE);
    expect(ev("pmjjby", { dateOfBirth: dob(50), hasBankAccount: true }).status).toBe(ELIGIBLE);
    expect(ev("pmjjby", { dateOfBirth: dob(51), hasBankAccount: true }).status).toBe(NOT_ELIGIBLE);
    // One day short of 18.
    const d = new Date(NOW);
    d.setUTCFullYear(d.getUTCFullYear() - 18);
    d.setUTCDate(d.getUTCDate() + 1);
    const r = ev("pmjjby", { dateOfBirth: d.toISOString().slice(0, 10), hasBankAccount: true });
    expect(r.status).toBe(NOT_ELIGIBLE);
    expect(r.becomesEligibleOn).toBe("2026-11-29"); // the 18th birthday
  });
  it("never promises a future unlock date while other conditions are unknown or failing", () => {
    const d = new Date(NOW);
    d.setUTCFullYear(d.getUTCFullYear() - 18);
    d.setUTCDate(d.getUTCDate() + 1);
    const r = ev("pmuy", { dateOfBirth: d.toISOString().slice(0, 10) }); // gender etc. unknown
    expect(r.becomesEligibleOn).toBeNull();
    const r2 = ev("pmjjby", { dateOfBirth: d.toISOString().slice(0, 10), hasBankAccount: false });
    expect(r2.becomesEligibleOn).toBeNull();
  });
  it("income boundary (strictly less than ₹8 lakh for PMMVY)", () => {
    const base = { gender: "female", isPregnantOrLactating: true, isRegularGovtOrPsuEmployee: false, receivesSimilarMaternityBenefit: false, isAnganwadiOrAshaWorker: false, childOrder: 1, socialCategory: "general", disabilityPercent: 0, rationCardType: "apl", existingBenefits: [] };
    expect(ev("pmmvy", { ...base, annualFamilyIncome: 799999 }).status).toBe(ELIGIBLE);
    expect(ev("pmmvy", { ...base, annualFamilyIncome: 800000 }).status).toBe(NOT_ELIGIBLE);
  });
  it("nested OR: second child only if a girl", () => {
    const base = { gender: "female", isPregnantOrLactating: true, isRegularGovtOrPsuEmployee: false, receivesSimilarMaternityBenefit: false, socialCategory: "sc" };
    expect(ev("pmmvy", { ...base, childOrder: 2, childIsGirl: true }).status).toBe(ELIGIBLE);
    expect(ev("pmmvy", { ...base, childOrder: 2, childIsGirl: false }).status).toBe(NOT_ELIGIBLE);
    expect(ev("pmmvy", { ...base, childOrder: 2 }).status).toBe(NEEDS_INFO);
  });
  it("exception clause: repaid MUDRA loan does not block PM Vishwakarma, PMEGP does", () => {
    const base = { dateOfBirth: dob(35), engagedInTraditionalTrade: true, hadPmegpLoanLast5Years: false, familyMemberRegisteredVishwakarma: false, isGovtEmployeeFamily: false };
    expect(ev("pm_vishwakarma", { ...base, hadMudraOrSvanidhiLoanLast5Years: true, mudraOrSvanidhiLoanFullyRepaid: true }).status).toBe(ELIGIBLE);
    expect(ev("pm_vishwakarma", { ...base, hadMudraOrSvanidhiLoanLast5Years: true, mudraOrSvanidhiLoanFullyRepaid: false }).status).toBe(NOT_ELIGIBLE);
    expect(ev("pm_vishwakarma", { ...base, hadPmegpLoanLast5Years: true, hadMudraOrSvanidhiLoanLast5Years: false }).status).toBe(NOT_ELIGIBLE);
  });
  it("gender/category-specific rules (Stand-Up India)", () => {
    const base = { dateOfBirth: dob(30), plansGreenfieldEnterprise: true };
    expect(ev("stand_up_india", { ...base, gender: "male", socialCategory: "general" }).status).toBe(NOT_ELIGIBLE);
    expect(ev("stand_up_india", { ...base, gender: "male", socialCategory: "st" }).status).toBe(ELIGIBLE);
    expect(ev("stand_up_india", { ...base, gender: "female", socialCategory: "general" }).status).toBe(ELIGIBLE);
  });
  it("completely ineligible citizen gets no eligible schemes", () => {
    const p = { dateOfBirth: dob(75), gender: "male", hasBankAccount: true, isBpl: false, maritalStatus: "married", socialCategory: "general", plansGreenfieldEnterprise: false, plansMicroEnterprise: false, engagedInTraditionalTrade: false, severeOrMultipleDisability: false, breadwinnerDied: false, isPregnantOrLactating: false, householdHasLpgConnection: true, state: "UP", areaType: "rural", occupation: "other", ownsPuccaHouse: true };
    const statuses = evaluateAll(APPROVED, p, { now: NOW }).map((e) => e.result.status);
    expect(statuses).not.toContain(ELIGIBLE);
    expect(statuses.every((s) => s === NOT_ELIGIBLE)).toBe(true);
  });
});

describe("documents and simulation", () => {
  it("keeps an empty or unknown checklist unknown while distinguishing missing and declared proof", () => {
    expect(documentReadiness([], []).status).toBe("UNKNOWN");
    expect(documentReadiness(undefined, []).requirementsKnown).toBe(false);
    const list = [{ docType: "aadhaar", required: true }];
    expect(documentReadiness(list, []).status).toBe("MISSING_DOCUMENTS");
    expect(documentReadiness(list, ["aadhaar"]).status).toBe("READY");
    expect(documentReadiness(list, null).status).toBe("UNKNOWN");
  });
  it("alternative documents satisfy a requirement", () => {
    const docs = S.pmuy.documents;
    expect(documentReadiness(docs, ["migrant_self_declaration", "aadhaar", "bank_account_details"]).status).toBe("READY");
    const r = documentReadiness(docs, ["aadhaar"]);
    expect(r.status).toBe("MISSING_DOCUMENTS");
    expect(r.missing.find((m) => m.docType === "ration_card").alternatives).toContain("family_composition_certificate");
  });
  it("simulation only allows legitimately correctable facts", () => {
    const p = { dateOfBirth: dob(30), hasBankAccount: false };
    const sim = simulate(S.pmsby, S.pmsby.version, p, { hasBankAccount: true }, { now: NOW });
    expect(sim.hypothetical).toBe(true);
    expect([sim.actualStatus, sim.hypotheticalStatus]).toEqual([NOT_ELIGIBLE, ELIGIBLE]);
    expect(() => simulate(S.pmsby, S.pmsby.version, p, { dateOfBirth: "2000-01-01" })).toThrow(/legitimately/);
    expect(() => simulate(S.pmmvy, S.pmmvy.version, p, { annualFamilyIncome: 1 })).toThrow();
  });
  it("profile schema rejects unknown fields and bad values", () => {
    expect(profileSchema.safeParse({ hackerField: 1 }).success).toBe(false);
    expect(profileSchema.safeParse({ dateOfBirth: "2999-01-01" }).success).toBe(false);
    expect(profileSchema.safeParse({ state: "XX" }).success).toBe(false);
    expect(profileSchema.safeParse({ annualFamilyIncome: -5 }).success).toBe(false);
    expect(profileSchema.safeParse({ state: "UP", annualFamilyIncome: 120000, gender: null }).success).toBe(true);
  });
  it("date helpers handle leap-day birthdays", () => {
    expect(dateTurning("2008-02-29", 18)).toBe("2026-03-01");
    expect(ageOn("2008-11-28", NOW)).toBe(18);
    expect(ageOn("2008-11-29", NOW)).toBe(17);
  });
});

describe("compatibility, barriers and ranking", () => {
  it("cited combinations are COMPATIBLE/CONDITIONAL; uncited ones are UNKNOWN, never assumed", () => {
    expect(compatibilityOf(S.pmjdy, S.pmsby).status).toBe("COMPATIBLE");
    expect(compatibilityOf(S.pmsby, S.pmjdy).citations[0].quote).toMatch(/PMJDY accounts are eligible/);
    expect(compatibilityOf(S.pm_vishwakarma, S.pmmy).status).toBe("CONDITIONAL");
    expect(compatibilityOf(S.pmsby, S.pmjjby).status).toBe("UNKNOWN");
  });
  it("compatibility report lists dependencies (PMJDY account enables insurance schemes)", () => {
    const p = { dateOfBirth: dob(30), hasBankAccount: false };
    const evs = evaluateAll(APPROVED, p, { now: NOW });
    const rep = compatibilityReport(evs, ["pmjdy", "pmsby", "pmjjby"]);
    expect(rep.dependencies.map((d) => `${d.from}->${d.to}`)).toEqual(expect.arrayContaining(["pmjdy->pmsby", "pmjdy->pmjjby"]));
    expect(rep.pairs.find((x) => x.schemes.includes("pmsby") && x.schemes.includes("pmjjby")).status).toBe("UNKNOWN");
  });
  it("finds a shared blocker and simulates the unlock", () => {
    const p = { dateOfBirth: dob(30), hasBankAccount: false, documents: [] };
    const rep = barrierReport(APPROVED, p, { now: NOW });
    const bank = rep.sharedBlockers.find((b) => b.field === "hasBankAccount");
    expect(bank.affects.map((a) => a.schemeId)).toEqual(expect.arrayContaining(["pmsby", "pmjjby"]));
    expect(bank.hypothetical.wouldBecomeEligible).toEqual(expect.arrayContaining(["pmsby", "pmjjby"]));
    expect(bank.resolution.docType).toBe("bank_account_details");
    expect(bank.resolution.viaScheme.id).toBe("pmjdy");
    expect(rep.actionPlan[0].priority).toBe(1);
  });
  it("never suggests changing non-correctable facts", () => {
    const p = { dateOfBirth: dob(55), hasBankAccount: true, gender: "male", socialCategory: "general", plansGreenfieldEnterprise: true };
    const rep = barrierReport(APPROVED, p, { now: NOW });
    const fields = rep.actionPlan.filter((b) => b.field).map((b) => b.field);
    for (const f of ["dateOfBirth", "age", "gender", "socialCategory", "annualFamilyIncome"]) expect(fields).not.toContain(f);
  });
  it("ranking labels relevance as not a probability", () => {
    const evs = evaluateAll(APPROVED, { dateOfBirth: dob(30), hasBankAccount: true, documents: ["bank_account_details"] }, { now: NOW }).filter((e) => e.result.status === ELIGIBLE);
    const ranked = rankEligible(evs, { now: NOW });
    expect(ranked.length).toBeGreaterThan(1);
    expect(ranked[0].relevance.note).toMatch(/not a chance of approval/);
  });
});
