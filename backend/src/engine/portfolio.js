// Benefit portfolio and compatible-combination optimizer. Pure and deterministic.
//
// What it does for ONE person (self or a household member):
//  - lists schemes held, applied for, recommended and still undecided, with the benefit TYPE of
//    each (cash vs cover vs loan vs in-kind) taken from data/benefit-profiles.js;
//  - recommends a combination of new schemes that respects documented conflicts and existing
//    enrolments (exact maximum-weight independent set by branch and bound);
//  - explains why each alternative was not selected;
//  - reports totals honestly: only cash amounts, kept separate by status (user-reported vs
//    potential), and as a RANGE where combinability is unknown or conditional.
//
// Nothing here is a promise. FairShare cannot verify money actually received (there is no
// government payment integration), so "user-reported" is the strongest status available.
import { deriveFacts } from "./fields.js";
import { classify } from "./insights.js";
import { NOT_ELIGIBLE, NEEDS_INFO } from "./eligibility.js";
import { conflictReport, HOLDING, PENDING, CONFIRMED_CONFLICT, CONDITIONAL_STATUS, UNKNOWN_STATUS } from "./conflicts.js";
import { BENEFIT_PROFILES, CASH_KINDS, KIND_NOTES } from "../data/benefit-profiles.js";
import { DOCUMENTS } from "../data/documents.js";

export const EXACT_LIMIT = 24;

/** Benefit description for one scheme and one person (age picks the tier). */
export function benefitOf(scheme, profile = {}, { now } = {}) {
  const p = BENEFIT_PROFILES[scheme.id];
  const benefit = p ? scheme.version?.benefits?.[p.basis] : null;
  const kind = p?.kind ?? "UNCLASSIFIED";
  const out = { kind, monetary: CASH_KINDS.has(kind), summable: CASH_KINDS.has(kind), note: KIND_NOTES[kind], text: benefit?.text ?? null, citation: benefit?.citation ?? null };
  if (!p) return out;
  if (kind === "RECURRING_CASH") {
    const age = deriveFacts(profile, now).age;
    const tier = age === undefined ? p.tiers[0] : (p.tiers.find((t) => age >= t.minAge && (t.maxAge === undefined || age <= t.maxAge)) ?? p.tiers[0]);
    Object.assign(out, {
      cadence: "MONTHLY",
      monthlyInr: tier.monthlyInr,
      annualInr: tier.monthlyInr * 12,
      basis: age === undefined && p.tiers.length > 1 ? "LOWEST_TIER_AGE_UNKNOWN" : "OFFICIAL_RATE_FOR_AGE",
      ...(p.scope ? { scope: p.scope, scopeNote: "Central assistance only; your State may add more. FairShare does not model State top-ups." } : {}),
    });
  } else if (kind === "ONE_TIME_CASH") Object.assign(out, { cadence: "ONE_TIME", amountInr: p.amountInr, ...(p.condition ? { condition: p.condition } : {}) });
  else if (p.upToInr) Object.assign(out, { upToInr: p.upToInr });
  if (p.annualCostInr !== undefined) {
    const cost = scheme.version?.benefits?.[p.costBasis];
    Object.assign(out, { annualCostInr: p.annualCostInr, costCitation: cost?.citation ?? null, costNote: "This is what you pay (premium), not a benefit." });
  }
  return out;
}

const cashValue = (b) => (b.kind === "RECURRING_CASH" ? b.annualInr : b.kind === "ONE_TIME_CASH" ? b.amountInr : 0) ?? 0;

/**
 * Exact maximum-weight independent set over a small conflict graph (branch and bound).
 * Items sorted by weight descending; the bound is current + sum of remaining weights.
 * Complexity is O(2^n) worst case, so it is used only for n <= EXACT_LIMIT; larger inputs use the
 * greedy heuristic and say so.
 */
export function optimizeCombination(items, conflicts) {
  const conflictSet = new Set(conflicts.map(([a, b]) => [a, b].sort().join("|")));
  const clash = (a, b) => conflictSet.has([a, b].sort().join("|"));
  const sorted = [...items].sort((x, y) => y.weight - x.weight || x.id.localeCompare(y.id));
  if (sorted.length > EXACT_LIMIT) return { ...greedyCombination(sorted, conflicts), method: "GREEDY_FALLBACK" };
  const suffix = new Array(sorted.length + 1).fill(0);
  for (let i = sorted.length - 1; i >= 0; i--) suffix[i] = suffix[i + 1] + sorted[i].weight;
  let best = { weight: -1, ids: [] };
  let nodes = 0;
  const chosen = [];
  (function search(i, weight) {
    nodes++;
    if (weight + suffix[i] <= best.weight) return;
    if (i === sorted.length) {
      best = { weight, ids: chosen.map((c) => c.id) };
      return;
    }
    const item = sorted[i];
    if (!chosen.some((c) => clash(c.id, item.id))) {
      chosen.push(item);
      search(i + 1, weight + item.weight);
      chosen.pop();
    }
    search(i + 1, weight);
  })(0, 0);
  return { chosen: best.ids, weight: Math.max(0, best.weight), method: "EXACT_BRANCH_AND_BOUND", nodesExplored: nodes };
}

/** Baseline: take items by descending weight, skipping anything that clashes with a pick. */
export function greedyCombination(items, conflicts) {
  const conflictSet = new Set(conflicts.map(([a, b]) => [a, b].sort().join("|")));
  const picked = [];
  for (const it of [...items].sort((x, y) => y.weight - x.weight || x.id.localeCompare(y.id)))
    if (!picked.some((p) => conflictSet.has([p.id, it.id].sort().join("|")))) picked.push(it);
  return { chosen: picked.map((p) => p.id), weight: picked.reduce((s, p) => s + p.weight, 0), method: "GREEDY" };
}

// Lexicographic weight: confirmed schemes first, then to-confirm, then summable cash value.
// 25 to-confirm schemes (2.5e9) can never outweigh one confirmed scheme (1e11); cash is capped at
// 1e6 per scheme so 25 schemes (2.5e7) never outweigh one to-confirm scheme (1e8).
const weightOf = (category, benefit) => (category === "ELIGIBLE_CONFIRMED" ? 1e11 : 1e8) + Math.min(1e6, benefit.summable ? cashValue(benefit) : 0);

/**
 * Totals for a group of schemes. Recurring cash and one-time cash are kept apart. Schemes whose
 * mutual combinability is UNKNOWN (same category) or CONDITIONAL form overlap groups reported as a
 * range [largest single, sum]. Non-cash benefits are listed, never added.
 */
export function totalsFor(entries, pairs) {
  const cash = entries.filter((e) => e.benefit.summable);
  const parent = new Map(cash.map((e) => [e.schemeId, e.schemeId]));
  const find = (x) => (parent.get(x) === x ? x : (parent.set(x, find(parent.get(x))), parent.get(x)));
  const reasons = [];
  for (const p of pairs) {
    const [a, b] = p.schemes;
    if (!parent.has(a) || !parent.has(b)) continue;
    const ea = cash.find((e) => e.schemeId === a), eb = cash.find((e) => e.schemeId === b);
    const sameCategory = ea.categories.some((c) => eb.categories.includes(c));
    if (p.status === CONDITIONAL_STATUS || (p.status === UNKNOWN_STATUS && sameCategory)) {
      parent.set(find(a), find(b));
      reasons.push({ schemes: [a, b], reason: p.status === CONDITIONAL_STATUS ? "Combining these is conditional under the official rules." : "Both are the same kind of benefit and no official rule says whether they can be received together." });
    }
  }
  const groups = new Map();
  for (const e of cash) {
    const root = find(e.schemeId);
    groups.set(root, [...(groups.get(root) ?? []), e]);
  }
  const range = (kind) => {
    let min = 0, max = 0;
    for (const g of groups.values()) {
      const vals = g.filter((e) => e.benefit.kind === kind).map((e) => cashValue(e.benefit));
      if (!vals.length) continue;
      min += Math.max(...vals);
      max += vals.reduce((s, v) => s + v, 0);
    }
    return { minInr: min, maxInr: max, certain: min === max };
  };
  return {
    recurringCashPerYear: range("RECURRING_CASH"),
    oneTimeCash: range("ONE_TIME_CASH"),
    includedSchemes: cash.map((e) => e.schemeId),
    overlapGroups: [...groups.values()].filter((g) => g.length > 1).map((g) => ({ schemes: g.map((e) => e.schemeId), reasons: [...new Set(reasons.filter((r) => r.schemes.every((id) => g.some((e) => e.schemeId === id))).map((r) => r.reason))] })),
    notAddedToTotals: entries.filter((e) => !e.benefit.summable).map((e) => ({ schemeId: e.schemeId, kind: e.benefit.kind, reason: e.benefit.note })),
  };
}

function participationOf(enrolment) {
  if (!enrolment) return "NOT_TRACKED";
  if (HOLDING.has(enrolment.status)) return "ENROLLED";
  if (PENDING.has(enrolment.status)) return "APPLIED";
  return enrolment.status; // PLANNING | DOCUMENTS_READY | REJECTED | WITHDRAWN
}

function nextActionsFor(entry, scheme, result) {
  const a = [];
  if (entry.participation === "ENROLLED") {
    a.push({ type: "KEEP_RECORDS", text: "Keep your enrolment documents safe. Renewal or life-certificate rules are not stated in the official sources FairShare holds — confirm them with the office." });
    return a;
  }
  if (entry.participation === "APPLIED") return [{ type: "TRACK", text: "Your application is pending with the government office. Update its status here when you hear back." }];
  if (entry.eligibility === "COMING_SOON") return [{ type: "WAIT", date: result.becomesEligibleOn, text: `You become eligible on ${result.becomesEligibleOn} (age condition). Nothing to do before then.` }];
  if (entry.blockedBy.length) return [{ type: "CLARIFY", text: "An existing enrolment appears to block this scheme. See the conflict explanation before applying." }];
  if (result.status === NEEDS_INFO) for (const q of result.missingInformation) a.push({ type: "ANSWER", field: q.field, text: q.question });
  for (const m of result.documentReadiness.missing) a.push({ type: "GET_DOCUMENT", docType: m.docType, text: `Get your ${DOCUMENTS[m.docType]?.name ?? m.docType}` + (m.alternatives.length ? ` (or ${m.alternatives.map((x) => DOCUMENTS[x]?.name ?? x).join(" / ")})` : "") });
  if (entry.eligibility === "ELIGIBLE_TO_CONFIRM") a.push({ type: "CONFIRM_CONDITIONS", text: "Some official conditions are not modelled. Confirm them with the office before applying.", knownGaps: result.assurance.knownGaps });
  if (result.application.windowStatus === "UNKNOWN" && result.status !== NOT_ELIGIBLE) a.push({ type: "CHECK_WINDOW", text: "FairShare has no verified statement that applications are open. Check with the office or official website before applying.", url: scheme.applicationUrl ?? scheme.sourceUrl });
  if (result.application.windowStatus === "CLOSED") a.push({ type: "WAIT", text: "Applications are closed according to the official source." });
  if (result.documentReadiness.status === "UNKNOWN") a.push({ type: "CHECK_DOCUMENTS", text: "Confirm the document checklist with the official office or lender.", url: scheme.applicationUrl ?? scheme.sourceUrl });
  if (entry.eligibility === "ELIGIBLE_CONFIRMED" && result.documentReadiness.status === "READY" && result.application.windowStatus === "OPEN") a.push({ type: "APPLY", text: "Your listed documents are available. Check the official application process.", url: scheme.applicationUrl ?? scheme.sourceUrl });
  return a;
}

/**
 * @param evaluations evaluateAll(...) for this person
 * @param ctx { profile, enrolments, householdEnrolments, now }
 */
export function buildPortfolio(evaluations, ctx = {}) {
  const { profile = {}, enrolments = [], now } = ctx;
  const report = conflictReport(evaluations, ctx);
  const enrolmentById = new Map(enrolments.map((e) => [e.schemeId, e]));
  const blocking = new Map();
  for (const c of report.enrolmentConflicts) blocking.set(c.schemeId, [...(blocking.get(c.schemeId) ?? []), c]);

  const entries = [];
  // Same horizon as the dashboard: an age unlock decades away is not a current opportunity.
  const horizon = new Date((now ?? new Date()).getTime() + 365 * 864e5).toISOString().slice(0, 10);
  for (const { scheme, result } of evaluations) {
    const enrolment = enrolmentById.get(scheme.id);
    const participation = participationOf(enrolment);
    const eligibility = classify(scheme, result);
    if (participation === "NOT_TRACKED" && (eligibility === "NOT_ELIGIBLE" || (eligibility === "COMING_SOON" && result.becomesEligibleOn > horizon))) continue;
    const benefit = benefitOf(scheme, profile, { now });
    const blockedBy = (blocking.get(scheme.id) ?? []).map((c) => ({ status: c.status, causedBy: c.causedBy, restriction: c.restriction, explanation: c.explanation }));
    const benefitStatus =
      participation === "ENROLLED" ? (enrolment.source === "SELF_DECLARED" ? "USER_REPORTED_HELD" : "USER_REPORTED_APPROVED")
      : participation === "APPLIED" ? "APPLIED_PENDING"
      : blockedBy.some((b) => b.status === CONFIRMED_CONFLICT) ? "BLOCKED_BY_EXISTING_ENROLMENT"
      : eligibility === "ELIGIBLE_CONFIRMED" ? "POTENTIAL"
      : eligibility === "ELIGIBLE_TO_CONFIRM" ? "POTENTIAL_TO_CONFIRM"
      : "NOT_YET_DETERMINED";
    const entry = {
      schemeId: scheme.id, name: scheme.name, categories: scheme.categories, participation, eligibility, benefitStatus, benefit, blockedBy,
      missingRequirements: { questions: result.missingInformation, documents: result.documentReadiness.missing },
      application: result.application,
      evidence: { sourceUrl: scheme.sourceUrl, lastVerifiedAt: scheme.lastVerifiedAt ?? null, ruleVersion: scheme.version.version ?? null },
    };
    entry.nextActions = nextActionsFor(entry, scheme, result);
    entries.push(entry);
  }

  const ORDER = ["ENROLLED", "APPLIED"];
  const ELIG_ORDER = ["ELIGIBLE_CONFIRMED", "ELIGIBLE_TO_CONFIRM", "WINDOW_CLOSED", "STALE_REVIEW", "COMING_SOON", "NEEDS_INFO", "NOT_ELIGIBLE"];
  const rank = (e) => (ORDER.includes(e.participation) ? ORDER.indexOf(e.participation) : 2 + ELIG_ORDER.indexOf(e.eligibility));
  entries.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));

  // Optimisation: held/pending schemes are fixed; candidates are eligible, not blocked by a confirmed conflict.
  const fixed = entries.filter((e) => ["ENROLLED", "APPLIED"].includes(e.participation));
  const fixedIds = new Set(fixed.map((e) => e.schemeId));
  const candidates = entries.filter((e) => !fixedIds.has(e.schemeId) && ["ELIGIBLE_CONFIRMED", "ELIGIBLE_TO_CONFIRM"].includes(e.eligibility) && !["REJECTED", "WITHDRAWN"].includes(e.participation));
  const confirmedPairs = report.pairwise.filter((p) => p.status === CONFIRMED_CONFLICT);
  const excluded = [];
  const open = [];
  for (const c of candidates) {
    const enrolBlock = c.blockedBy.filter((b) => b.status === CONFIRMED_CONFLICT);
    const pairBlock = confirmedPairs.filter((p) => p.schemes.includes(c.schemeId) && p.schemes.some((id) => id !== c.schemeId && fixedIds.has(id)));
    if (enrolBlock.length || pairBlock.length)
      excluded.push({ schemeId: c.schemeId, reason: "CONFLICTS_WITH_EXISTING_ENROLMENT", details: [...enrolBlock.map((b) => ({ causedBy: b.causedBy.schemeId, restriction: b.restriction })), ...pairBlock.map((p) => ({ causedBy: p.schemes.find((id) => id !== c.schemeId), citations: p.citations, reason: p.reason }))] });
    else open.push(c);
  }
  const items = open.map((e) => ({ id: e.schemeId, weight: weightOf(e.eligibility, e.benefit) }));
  const edges = confirmedPairs.map((p) => p.schemes).filter(([a, b]) => open.some((e) => e.schemeId === a) && open.some((e) => e.schemeId === b));
  const result = optimizeCombination(items, edges);
  const chosen = new Set(result.chosen);
  for (const e of open)
    if (!chosen.has(e.schemeId)) {
      const rivals = edges.filter((pair) => pair.includes(e.schemeId)).map((pair) => pair.find((id) => id !== e.schemeId)).filter((id) => chosen.has(id));
      excluded.push({ schemeId: e.schemeId, reason: "MUTUALLY_EXCLUSIVE_WITH_SELECTED", conflictsWith: rivals, details: confirmedPairs.filter((p) => p.schemes.includes(e.schemeId) && p.schemes.some((id) => rivals.includes(id))).map((p) => ({ citations: p.citations, reason: p.reason })), explanation: `Not selected because official rules say it cannot be combined with ${rivals.join(", ")}, which gives more confirmed or cash benefit.` });
    }

  const recommended = entries.filter((e) => chosen.has(e.schemeId));

  // Switch / drop trade-off analysis (hypothetical, deterministic, never mixes cash with non-cash).
  const entryById = new Map(entries.map((e) => [e.schemeId, e]));
  const switchOptions = [];
  for (const h of fixed) {
    const blockedCandidates = candidates.filter((c) => {
      const selfBlock = c.blockedBy.some((b) => b.causedBy?.holder === "SELF" && b.causedBy?.schemeId === h.schemeId);
      const pairBlock = confirmedPairs.some((p) => p.schemes.includes(h.schemeId) && p.schemes.includes(c.schemeId));
      return selfBlock || pairBlock;
    });
    if (!blockedCandidates.length) continue;
    const hCash = h.benefit.summable ? cashValue(h.benefit) : null;
    for (const c of blockedCandidates) {
      const cCash = c.benefit.summable ? cashValue(c.benefit) : null;
      const bothCash = hCash !== null && cCash !== null;
      const netAnnualCashDeltaInr = bothCash ? cCash - hCash : null;
      const verdict = bothCash
        ? (netAnnualCashDeltaInr > 0 ? "GAIN" : netAnnualCashDeltaInr < 0 ? "LOWER_CASH" : "EQUAL_CASH")
        : "TRADE_OFF";
      const conflictRef =
        c.blockedBy.find((b) => b.causedBy?.holder === "SELF" && b.causedBy?.schemeId === h.schemeId) ??
        confirmedPairs.find((p) => p.schemes.includes(h.schemeId) && p.schemes.includes(c.schemeId));
      switchOptions.push({
        type: "DROP_CURRENT_FOR_CANDIDATE",
        dropScheme: {
          schemeId: h.schemeId,
          name: h.name,
          participation: h.participation,
          benefitKind: h.benefit.kind,
          annualCashInr: hCash,
          benefitText: h.benefit.text,
        },
        unlockScheme: {
          schemeId: c.schemeId,
          name: c.name,
          eligibility: c.eligibility,
          benefitKind: c.benefit.kind,
          annualCashInr: cCash,
          benefitText: c.benefit.text,
        },
        netAnnualCashDeltaInr,
        verdict,
        reason: conflictRef?.explanation ?? conflictRef?.reason ?? "Official rules restrict holding both schemes together.",
        citation: conflictRef?.restriction?.citation ?? conflictRef?.citations?.[0] ?? null,
        caution: "Hypothetical comparison only. Do not withdraw from an existing scheme before the implementing government office confirms eligibility and impact.",
      });
    }
  }
  for (const ex of excluded.filter((x) => x.reason === "MUTUALLY_EXCLUSIVE_WITH_SELECTED")) {
    const exEntry = entryById.get(ex.schemeId);
    const rivalEntries = (ex.conflictsWith ?? []).map((id) => entryById.get(id)).filter(Boolean);
    if (!exEntry || !rivalEntries.length) continue;
    const exCash = exEntry.benefit.summable ? cashValue(exEntry.benefit) : null;
    const allCash = exCash !== null && rivalEntries.every((r) => r.benefit.summable);
    const rivalsCash = allCash ? rivalEntries.reduce((s, r) => s + cashValue(r.benefit), 0) : null;
    switchOptions.push({
      type: "SELECTED_OVER_EXCLUDED",
      dropScheme: {
        schemeId: exEntry.schemeId,
        name: exEntry.name,
        participation: exEntry.participation,
        benefitKind: exEntry.benefit.kind,
        annualCashInr: exCash,
        benefitText: exEntry.benefit.text,
      },
      unlockScheme: {
        schemeId: rivalEntries.map((r) => r.schemeId).join("+"),
        name: rivalEntries.map((r) => r.name).join(" + "),
        eligibility: rivalEntries[0].eligibility,
        benefitKind: rivalEntries.length === 1 ? rivalEntries[0].benefit.kind : "COMBINATION",
        annualCashInr: rivalsCash,
        benefitText: rivalEntries.map((r) => r.benefit.text).filter(Boolean).join(" | "),
      },
      netAnnualCashDeltaInr: allCash ? rivalsCash - exCash : null,
      verdict: allCash ? (rivalsCash > exCash ? "GAIN" : rivalsCash < exCash ? "LOWER_CASH" : "EQUAL_CASH") : "GAIN",
      reason: ex.explanation ?? "Selected combination gives more confirmed or annual cash benefit under documented conflict rules.",
      citation: ex.details?.[0]?.citations?.[0] ?? null,
      caution: "Estimated from official rules. Confirm final amounts and eligibility with the implementing office.",
    });
  }

  const pairsAmong = (list) => report.pairwise.filter((p) => p.schemes.every((id) => list.some((e) => e.schemeId === id)));
  const held = entries.filter((e) => e.participation === "ENROLLED");
  const applied = entries.filter((e) => e.participation === "APPLIED");
  const confirmedRec = recommended.filter((e) => e.eligibility === "ELIGIBLE_CONFIRMED");
  const toConfirmRec = recommended.filter((e) => e.eligibility === "ELIGIBLE_TO_CONFIRM");
  return {
    entries,
    recommendation: {
      selected: [...chosen],
      excluded,
      switchOptions,
      method: result.method,
      ...(result.nodesExplored !== undefined ? { nodesExplored: result.nodesExplored } : {}),
      objective: "Maximise confirmed-eligible schemes, then schemes needing confirmation, then annual cash value — subject to documented conflicts and existing enrolments.",
      conditionalPairs: pairsAmong([...recommended, ...fixed]).filter((p) => p.status === CONDITIONAL_STATUS),
      unknownPairs: pairsAmong([...recommended, ...fixed]).filter((p) => p.status === UNKNOWN_STATUS).length,
    },
    totals: {
      userReported: totalsFor(held, pairsAmong(held)),
      pendingApplications: totalsFor(applied, pairsAmong(applied)),
      potentialConfirmed: totalsFor(confirmedRec, pairsAmong(confirmedRec)),
      potentialToConfirm: totalsFor(toConfirmRec, pairsAmong(toConfirmRec)),
      // Same-kind cash benefits in DIFFERENT groups whose combinability is unknown/conditional:
      // each group's figure is honest alone, but readers must not add the groups together.
      crossGroupOverlaps: report.pairwise
        .filter((p) => [CONDITIONAL_STATUS, UNKNOWN_STATUS].includes(p.status))
        .map((p) => p.schemes.map((id) => entries.find((e) => e.schemeId === id)))
        .filter(([a, b]) => a && b && a.benefit.summable && b.benefit.summable && a.categories.some((c) => b.categories.includes(c)))
        .filter(([a, b]) => { const g = (e) => (held.includes(e) ? "reported" : applied.includes(e) ? "pending" : confirmedRec.includes(e) ? "confirmed" : toConfirmRec.includes(e) ? "toConfirm" : null); return g(a) && g(b) && g(a) !== g(b); })
        .map(([a, b]) => ({ schemes: [a.schemeId, b.schemeId], reason: "Same kind of benefit in different groups; no official rule says whether both can be received." })),
      note: "Groups are never added together. Amounts are official rates for planning only — not a promise of payment. Receipt of money cannot be verified by FairShare.",
    },
    conflicts: { enrolmentConflicts: report.enrolmentConflicts, contradictions: report.contradictions, summary: report.summary, switchTradeoffs: switchOptions },
    prerequisites: report.prerequisites,
    disclaimer: "Estimated from official rules. Final approval and amounts are decided by the implementing government office.",
  };
}
