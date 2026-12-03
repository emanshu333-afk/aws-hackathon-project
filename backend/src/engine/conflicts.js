// Scheme Conflict Engine. Pure and deterministic.
//
// Principle: two schemes never "conflict" because they look similar. A conflict is reported only
// when a reviewed, cited rule produces it:
//
//  1. Documented pairwise statements (scheme.version.compatibility, each with a citation):
//     CONFLICTING -> CONFIRMED_CONFLICT, CONDITIONAL -> CONDITIONAL, COMPATIBLE -> COMPATIBLE.
//     No statement -> UNKNOWN (never assumed compatible).
//
//  2. Enrolment-derived conflicts. Being enrolled in a scheme establishes facts (an Ujjwala
//     connection means the household has an LPG connection; a MUDRA loan is a MUDRA loan). The
//     candidate scheme's OWN cited rules are re-evaluated with those facts. If that turns the
//     result into NOT_ELIGIBLE, the failing rule (with its official quote) is the restriction.
//     - certainty CERTAIN         -> CONFIRMED_CONFLICT
//     - certainty TIME_DEPENDENT  -> POTENTIAL_CONFLICT (e.g. "in the last 5 years" depends on a
//                                    date we may not know)
//     Household scope: facts implied by other household members' enrolments are applied only
//     where the cited rule is household-level (LPG in the household, one member per family).
//
//  3. Contradictions: the profile says one thing and an enrolment implies the opposite
//     (e.g. "no LPG connection" while enrolled in Ujjwala). Reported for clarification; the
//     engine never silently picks one.
//
// The engine never recommends withdrawing from an existing scheme.
import { evaluateScheme, NOT_ELIGIBLE, ELIGIBLE, NEEDS_INFO } from "./eligibility.js";
import { compatibilityOf, dependencies, COMPATIBLE, CONFLICTING, CONDITIONAL } from "./insights.js";

export const CONFIRMED_CONFLICT = "CONFIRMED_CONFLICT";
export const POTENTIAL_CONFLICT = "POTENTIAL_CONFLICT";
export const COMPATIBLE_STATUS = "COMPATIBLE";
export const CONDITIONAL_STATUS = "CONDITIONAL";
export const UNKNOWN_STATUS = "UNKNOWN";

// What an enrolment structurally establishes. These are definitional (what the scheme IS), not
// policy claims; the policy restriction always comes from the other scheme's cited rule.
export const ENROLMENT_IMPLIES = {
  pmuy: { facts: { householdHasLpgConnection: true }, scope: "HOUSEHOLD", certainty: "CERTAIN", why: "An Ujjwala (PMUY) enrolment is an LPG connection for the household." },
  pmjdy: { facts: { hasBankAccount: true }, scope: "PERSON", certainty: "CERTAIN", why: "A Jan Dhan (PMJDY) enrolment is a bank account in the holder's name." },
  pmmy: { facts: { hadMudraOrSvanidhiLoanLast5Years: true }, scope: "PERSON", certainty: "TIME_DEPENDENT", why: "A MUDRA loan counts as a MUDRA loan in the last 5 years until 5 years have passed since it was taken." },
  pm_svanidhi: { facts: { hadMudraOrSvanidhiLoanLast5Years: true }, scope: "PERSON", certainty: "TIME_DEPENDENT", why: "A PM SVANidhi loan counts as such a loan in the last 5 years until 5 years have passed since it was taken." },
  pm_vishwakarma: { facts: { familyMemberRegisteredVishwakarma: true }, scope: "OTHER_MEMBERS", certainty: "CERTAIN", why: "A PM Vishwakarma registration means a family member is already registered." },
};

// existingBenefits profile values that are themselves scheme enrolments.
export const EXISTING_BENEFIT_SCHEME = { pmuy_connection: "pmuy", pmjdy_account: "pmjdy", pmsby: "pmsby", pmjjby: "pmjjby", apy: "apy" };

// Participation states that mean the person holds (or has claimed) the benefit.
export const HOLDING = new Set(["ENROLLED", "APPROVED"]);
export const PENDING = new Set(["SUBMITTED", "APPLIED"]);

/**
 * Normalise enrolments for one person: tracked applications plus self-declared existing benefits.
 * @returns {Array<{schemeId, status, source}>}
 */
export function enrolmentsOf(profile = {}, applications = []) {
  const out = new Map();
  for (const a of applications) out.set(a.schemeId, { schemeId: a.schemeId, status: a.status === "APPROVED" ? "ENROLLED" : a.status, source: "TRACKED_APPLICATION", submittedAt: a.submittedAt ?? null });
  for (const b of profile.existingBenefits ?? []) {
    const id = EXISTING_BENEFIT_SCHEME[b];
    if (id && !out.has(id)) out.set(id, { schemeId: id, status: "ENROLLED", source: "SELF_DECLARED" });
  }
  return [...out.values()];
}

/** Facts implied for a person by their own holdings and by other household members' holdings. */
export function impliedFacts(ownEnrolments, householdEnrolments = []) {
  const facts = [];
  for (const e of ownEnrolments) {
    const imp = ENROLMENT_IMPLIES[e.schemeId];
    if (!imp || !HOLDING.has(e.status) || imp.scope === "OTHER_MEMBERS") continue;
    for (const [field, value] of Object.entries(imp.facts)) facts.push({ field, value, causedBy: e.schemeId, holder: "SELF", certainty: imp.certainty, why: imp.why });
  }
  for (const e of householdEnrolments) {
    const imp = ENROLMENT_IMPLIES[e.schemeId];
    if (!imp || !HOLDING.has(e.status) || imp.scope === "PERSON") continue;
    for (const [field, value] of Object.entries(imp.facts)) facts.push({ field, value, causedBy: e.schemeId, holder: "HOUSEHOLD_MEMBER", memberRef: e.memberRef ?? null, certainty: imp.certainty, why: imp.why });
  }
  return facts;
}

/** Profile statements that contradict what an enrolment establishes. */
export function contradictions(profile, implied) {
  return implied
    .filter((f) => profile[f.field] !== undefined && profile[f.field] !== null && profile[f.field] !== f.value)
    .map((f) => ({
      field: f.field,
      profileValue: profile[f.field],
      impliedValue: f.value,
      causedBy: f.causedBy,
      holder: f.holder,
      message: `Your profile says "${f.field}" is ${JSON.stringify(profile[f.field])}, but ${f.why} Please check and correct whichever is wrong.`,
    }));
}

/**
 * Enrolment-derived conflicts for every candidate scheme the person does not already hold.
 * The implied facts override the profile for this check only (profile is never modified).
 */
export function enrolmentConflicts(schemes, profile, ownEnrolments, householdEnrolments = [], opts) {
  const implied = impliedFacts(ownEnrolments, householdEnrolments);
  if (!implied.length) return [];
  const held = new Set(ownEnrolments.filter((e) => HOLDING.has(e.status) || PENDING.has(e.status)).map((e) => e.schemeId));
  const overlay = { ...profile };
  for (const f of implied) overlay[f.field] = f.value;
  const out = [];
  for (const scheme of schemes) {
    if (!scheme.version || held.has(scheme.id)) continue;
    const base = evaluateScheme(scheme, scheme.version, profile, opts);
    const withHoldings = evaluateScheme(scheme, scheme.version, overlay, opts);
    if (base.status === NOT_ELIGIBLE) continue;
    // Hard block: the holdings make the scheme NOT_ELIGIBLE. Soft block: an ELIGIBLE result now
    // depends on an unanswered exception (e.g. "unless the loan is fully repaid").
    const hard = withHoldings.status === NOT_ELIGIBLE;
    const soft = !hard && base.status === ELIGIBLE && withHoldings.status === NEEDS_INFO;
    if (!hard && !soft) continue;
    const leaves = hard ? withHoldings.failed : withHoldings.rules.filter((l) => l.result === "FAIL" && !l.negated);
    for (const leaf of leaves) {
      const causes = implied.filter((f) => f.field === leaf.field);
      if (!causes.length || !leaf.citation?.quote) continue;
      for (const cause of causes) {
        // Your own holding of this scheme is not a conflict; another member's holding can be.
        if (cause.causedBy === scheme.id && cause.holder === "SELF") continue;
        out.push({
          schemeId: scheme.id,
          schemeName: scheme.name,
          status: hard && cause.certainty === "CERTAIN" ? CONFIRMED_CONFLICT : POTENTIAL_CONFLICT,
          ...(soft ? { questions: withHoldings.missingInformation } : {}),
          causedBy: { schemeId: cause.causedBy, holder: cause.holder, ...(cause.memberRef ? { memberRef: cause.memberRef } : {}) },
          restriction: { ruleId: leaf.id, label: leaf.label, citation: leaf.citation },
          explanation: `${cause.why} ${scheme.name} requires: "${leaf.label}".`,
          certainty: cause.certainty,
          needsClarification: soft || cause.certainty !== "CERTAIN",
          clarification: soft ? "An exception in the official rule may still allow this. Answer the listed questions to resolve it." : cause.certainty === "TIME_DEPENDENT" ? "This depends on when the earlier loan was taken and whether it is fully repaid. Update your profile with those facts to resolve it." : null,
          withdrawalAdvice: "Do not leave or cancel an existing scheme because of this result. Ask the implementing office first; withdrawing may not restore eligibility and can lose benefits you already have.",
        });
      }
    }
  }
  return out;
}

const PAIR_STATUS = { [CONFLICTING]: CONFIRMED_CONFLICT, [CONDITIONAL]: CONDITIONAL_STATUS, [COMPATIBLE]: COMPATIBLE_STATUS };

/** Documented pairwise compatibility among a set of schemes. */
export function pairwise(schemes) {
  const pairs = [];
  for (let i = 0; i < schemes.length; i++)
    for (let j = i + 1; j < schemes.length; j++) {
      const c = compatibilityOf(schemes[i], schemes[j]);
      pairs.push({ schemes: c.schemes, status: PAIR_STATUS[c.status] ?? UNKNOWN_STATUS, reason: c.reason, citations: c.citations, documented: c.citations.length > 0 });
    }
  return pairs;
}

/**
 * Full conflict report for one person.
 * @param evaluations output of evaluateAll for this person
 * @param ctx { profile, enrolments, householdEnrolments, now }
 */
export function conflictReport(evaluations, { profile = {}, enrolments = [], householdEnrolments = [], now } = {}) {
  const schemes = evaluations.map((e) => e.scheme);
  const byId = new Map(schemes.map((s) => [s.id, s]));
  const implied = impliedFacts(enrolments, householdEnrolments);
  const relevantIds = new Set([
    ...enrolments.filter((e) => HOLDING.has(e.status) || PENDING.has(e.status)).map((e) => e.schemeId),
    ...evaluations.filter((e) => e.result.status !== NOT_ELIGIBLE).map((e) => e.scheme.id),
  ]);
  const relevant = [...relevantIds].map((id) => byId.get(id)).filter(Boolean);
  const pairs = pairwise(relevant);
  const fromEnrolments = enrolmentConflicts(schemes, profile, enrolments, householdEnrolments, { now });
  return {
    enrolments,
    enrolmentConflicts: fromEnrolments,
    pairwise: pairs,
    prerequisites: dependencies(evaluations),
    contradictions: contradictions(profile, implied),
    summary: {
      confirmedConflicts: fromEnrolments.filter((c) => c.status === CONFIRMED_CONFLICT).length + pairs.filter((p) => p.status === CONFIRMED_CONFLICT).length,
      potentialConflicts: fromEnrolments.filter((c) => c.status === POTENTIAL_CONFLICT).length,
      conditionalPairs: pairs.filter((p) => p.status === CONDITIONAL_STATUS).length,
      documentedCompatiblePairs: pairs.filter((p) => p.status === COMPATIBLE_STATUS).length,
      unknownPairs: pairs.filter((p) => p.status === UNKNOWN_STATUS).length,
    },
    note: "Conflicts come only from reviewed official rules. UNKNOWN means no official statement was found — not that the combination is allowed or forbidden. FairShare never advises leaving an existing scheme.",
  };
}
