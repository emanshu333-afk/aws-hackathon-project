// Pure, deterministic insights built on top of the eligibility engine:
//  - benefit compatibility / conflicts (only from reviewed, cited rules; absence of a conflict
//    is reported as UNKNOWN, never as COMPATIBLE)
//  - welfare barrier resolution (shared blockers, resolution plans, counterfactual unlocks)
//  - dashboard ranking (relevance — explicitly NOT a probability of approval)
import { evaluateScheme, simulate, ELIGIBLE, NEEDS_INFO, NOT_ELIGIBLE } from "./eligibility.js";
import { DOCUMENTS } from "../data/documents.js";
import { FIELDS } from "./fields.js";

export const COMPATIBLE = "COMPATIBLE", CONFLICTING = "CONFLICTING", CONDITIONAL = "CONDITIONAL", UNKNOWN_COMBO = "UNKNOWN";

/** Evaluate every approved scheme for a profile. */
export function evaluateAll(schemes, profile, opts) {
  return schemes.filter((s) => s.version).map((s) => ({ scheme: s, result: evaluateScheme(s, s.version, profile, opts) }));
}

/** Pairwise compatibility from reviewed rule versions (either direction). */
export function compatibilityOf(a, b) {
  const entries = [
    ...(a.version?.compatibility ?? []).filter((c) => c.with === b.id).map((c) => ({ ...c, declaredBy: a.id })),
    ...(b.version?.compatibility ?? []).filter((c) => c.with === a.id).map((c) => ({ ...c, declaredBy: b.id })),
  ];
  if (!entries.length)
    return { schemes: [a.id, b.id], status: UNKNOWN_COMBO, reason: "No reviewed official rule states whether these benefits can be combined. Confirm with the implementing office.", citations: [] };
  const rank = { [CONFLICTING]: 3, [CONDITIONAL]: 2, [COMPATIBLE]: 1 };
  const worst = entries.reduce((w, e) => (rank[e.type] > rank[w.type] ? e : w));
  return { schemes: [a.id, b.id], status: worst.type, reason: worst.note, citations: entries.map((e) => e.citation).filter(Boolean) };
}

/** Dependencies: scheme A provides a fact that clears a correctable blocker of scheme B. */
export function dependencies(evaluations) {
  const deps = [];
  for (const { scheme: a, result: ra } of evaluations) {
    const provides = a.version?.unlocksFields ?? SCHEME_UNLOCKS[a.id];
    if (!provides || ra.status === NOT_ELIGIBLE) continue;
    for (const { scheme: b, result: rb } of evaluations) {
      if (a.id === b.id) continue;
      const cleared = rb.correctableBlockers.filter((l) => l.field in provides && provides[l.field] === expectedValue(l));
      if (cleared.length) deps.push({ from: a.id, to: b.id, type: "ENABLES", reason: `${a.name} provides "${cleared.map((l) => l.label).join(", ")}", which ${b.name} requires.` });
    }
  }
  return deps;
}
// Facts a scheme provides to its beneficiary (kept in code because they are structural, not policy).
const SCHEME_UNLOCKS = { pmjdy: { hasBankAccount: true } };
const expectedValue = (leaf) => (leaf.op === "isTrue" ? true : leaf.op === "isFalse" ? false : leaf.op === "eq" ? leaf.value : undefined);

/** Compatibility report for a set of schemes + a recommended verified combination. */
export function compatibilityReport(evaluations, selectedIds) {
  const pool = evaluations.filter((e) => (selectedIds ? selectedIds.includes(e.scheme.id) : e.result.status === ELIGIBLE && e.result.application.windowOpen !== false));
  const pairs = [];
  for (let i = 0; i < pool.length; i++)
    for (let j = i + 1; j < pool.length; j++) pairs.push(compatibilityOf(pool[i].scheme, pool[j].scheme));
  // Greedy: keep highest-value schemes, drop ones with a CONFLICTING pair.
  const ordered = pool.filter(e => e.result.application.windowOpen !== false).sort((x, y) => (y.scheme.benefitValueInr ?? 0) - (x.scheme.benefitValueInr ?? 0));
  const chosen = [];
  const excluded = [];
  for (const e of ordered) {
    const conflict = chosen.find((c) => compatibilityOf(c.scheme, e.scheme).status === CONFLICTING);
    if (conflict) excluded.push({ schemeId: e.scheme.id, conflictsWith: conflict.scheme.id });
    else chosen.push(e);
  }
  const chosenIds = chosen.map((c) => c.scheme.id);
  const needsConfirmation = pairs.filter((p) => p.status !== COMPATIBLE && p.status !== CONFLICTING && p.schemes.every((id) => chosenIds.includes(id)));
  return {
    pairs,
    dependencies: dependencies(evaluations).filter((d) => !selectedIds || selectedIds.includes(d.to) || selectedIds.includes(d.from)),
    recommendedCombination: {
      schemes: chosenIds,
      excluded,
      verifiedCompatiblePairs: pairs.filter((p) => p.status === COMPATIBLE && p.schemes.every((id) => chosenIds.includes(id))).length,
      pairsNeedingConfirmation: needsConfirmation,
      note: "Only combinations backed by reviewed official rules are marked COMPATIBLE. UNKNOWN means no official statement was found — not that the combination is allowed.",
    },
  };
}

// ---------------------------------------------------------------------------
// Barrier resolution
// ---------------------------------------------------------------------------
function resolutionForField(field, value, schemesById) {
  // A document whose acquisition legitimately establishes this fact.
  for (const [docType, d] of Object.entries(DOCUMENTS)) {
    const r = d.resolvesFields?.[field];
    if (r === value || (Array.isArray(r) && Array.isArray(value) && value.every((v) => r.includes(v))) || (Array.isArray(r) && r.includes(value)))
      return { kind: "DOCUMENT", docType, ...docGuide(docType, schemesById) };
  }
  return null;
}
function docGuide(docType, schemesById) {
  const d = DOCUMENTS[docType];
  if (!d) return { title: `Obtain: ${docType}`, steps: [], officialLinks: [], guidanceType: "unknown", citation: null };
  const viaScheme = d.relatedScheme && schemesById[d.relatedScheme];
  return {
    title: `Get your ${d.name}`,
    issuer: d.issuer,
    steps: d.howToGet,
    officialLinks: d.officialLinks,
    guidanceType: d.guidanceType,
    citation: d.citation ?? null,
    viaScheme: viaScheme ? { id: viaScheme.id, name: viaScheme.name } : null,
  };
}

/**
 * Find legitimate, correctable barriers across all schemes and how resolving each would change
 * outcomes. Hypothetical results are labelled; non-correctable facts are never suggested.
 */
export function barrierReport(schemes, profile, opts) {
  const evaluations = evaluateAll(schemes, profile, opts);
  const byId = Object.fromEntries(schemes.map((s) => [s.id, s]));
  const blockers = new Map();
  const add = (key, base, schemeId, kind) => {
    if (!blockers.has(key)) blockers.set(key, { key, ...base, affects: [] });
    const b = blockers.get(key);
    if (!b.affects.some((a) => a.schemeId === schemeId)) b.affects.push({ schemeId, schemeName: byId[schemeId].name, blocks: kind });
  };
  for (const { scheme, result } of evaluations) {
    for (const leaf of result.correctableBlockers) {
      const value = expectedValue(leaf) ?? (leaf.op === "includes" ? [leaf.value] : undefined);
      if (value === undefined) continue;
      const key = `field:${leaf.field}=${JSON.stringify(value)}`;
      add(key, { type: "ELIGIBILITY_REQUIREMENT", field: leaf.field, requiredValue: value, label: leaf.label, citation: leaf.citation, resolution: resolutionForField(leaf.field, value, byId) }, scheme.id, "ELIGIBILITY");
    }
    // Missing documents only matter where the citizen is (or may be) eligible.
    if (result.status !== NOT_ELIGIBLE && result.documentReadiness.status === "MISSING_DOCUMENTS") {
      for (const m of result.documentReadiness.missing) {
        const item = result.documentReadiness.items.find((i) => i.docType === m.docType);
        add(`doc:${m.docType}`, {
          type: "MISSING_DOCUMENT", docType: m.docType, label: `Missing document: ${DOCUMENTS[m.docType]?.name ?? m.docType}`,
          alternatives: m.alternatives.map((a) => ({ docType: a, name: DOCUMENTS[a]?.name ?? a })),
          citation: item?.citation ?? null, resolution: { kind: "DOCUMENT", docType: m.docType, ...docGuide(m.docType, byId) },
        }, scheme.id, "APPLICATION_READINESS");
      }
    }
  }
  // Counterfactual: apply each resolution hypothetically and re-evaluate everything.
  const list = [...blockers.values()].map((b) => {
    let change;
    if (b.type === "MISSING_DOCUMENT") change = { documents: [b.docType] };
    else if (b.field === "existingBenefits") change = { existingBenefits: b.requiredValue };
    else change = { [b.field]: b.requiredValue };
    // A document that establishes a fact (bank passbook -> hasBankAccount) also adds the document.
    if (b.resolution?.docType && b.type !== "MISSING_DOCUMENT") change.documents = [b.resolution.docType];
    const unlocked = [];
    const nowReady = [];
    for (const { scheme, result } of evaluations) {
      try {
        const sim = simulate(scheme, scheme.version, profile, change, opts);
        if (result.status !== ELIGIBLE && sim.hypotheticalStatus === ELIGIBLE) unlocked.push(scheme.id);
        if (result.documentReadiness.status !== "READY" && sim.result.documentReadiness.status === "READY" && sim.hypotheticalStatus !== NOT_ELIGIBLE) nowReady.push(scheme.id);
      } catch {
        /* non-correctable change: skip */
      }
    }
    const value = unlocked.reduce((s, id) => s + (byId[id].benefitValueInr ?? 0), 0);
    return {
      ...b,
      sharedAcross: b.affects.length,
      hypothetical: { change, label: "HYPOTHETICAL — what would change if you legitimately obtain this", wouldBecomeEligible: unlocked, wouldBecomeApplicationReady: nowReady },
      priorityScore: b.affects.length * 10 + unlocked.length * 25 + nowReady.length * 5 + Math.min(20, Math.round(value / 20000)),
    };
  });
  list.sort((x, y) => y.priorityScore - x.priorityScore);

  // Questions whose answers would resolve the most NEEDS_MORE_INFORMATION schemes.
  const questions = new Map();
  for (const { scheme, result } of evaluations)
    if (result.status === NEEDS_INFO)
      for (const m of result.missingInformation) {
        const q = questions.get(m.field) ?? { field: m.field, question: m.question, schemes: [] };
        q.schemes.push(scheme.id);
        questions.set(m.field, q);
      }
  return {
    actionPlan: list.map((b, i) => ({ priority: i + 1, ...b })),
    sharedBlockers: list.filter((b) => b.sharedAcross > 1),
    questionsToAnswer: [...questions.values()].sort((a, b) => b.schemes.length - a.schemes.length),
    nonCorrectableNote: "Some requirements (such as age, income, category or family situation) cannot be changed and are never suggested. Never change or misstate facts to qualify — giving false information is an offence and leads to rejection.",
  };
}

/** Ranking for the dashboard. Relevance only — never a probability of approval. */
export function rankEligible(evaluations, { saved = new Set(), now = new Date() } = {}) {
  const today = now.toISOString().slice(0, 10);
  return evaluations
    .map((e) => {
      const r = e.result;
      let score = 0;
      const reasons = [];
      if (r.documentReadiness.status === "READY") (score += 30), reasons.push("All listed documents available");
      if (e.scheme.benefitValueInr) (score += Math.min(40, Math.round(Math.log10(e.scheme.benefitValueInr) * 7))), reasons.push("Benefit value");
      if (r.application.deadline && r.application.deadline >= today) {
        const days = (Date.parse(r.application.deadline) - Date.parse(today)) / 864e5;
        if (days <= 30) (score += 25), reasons.push(`Deadline in ${Math.round(days)} days`);
      }
      if (saved.has(e.scheme.id)) (score += 10), reasons.push("Saved by you");
      if (r.application.windowOpen === false) score -= 50;
      return { ...e, relevance: { score, reasons, note: "Relevance for sorting only — not a chance of approval." } };
    })
    .sort((a, b) => b.relevance.score - a.relevance.score);
}

export const correctableFields = () => Object.entries(FIELDS).filter(([, d]) => d.correctable).map(([k]) => k);

/**
 * Presentation category for one evaluation. Main recommendations contain ONLY
 * ELIGIBLE_CONFIRMED: every modelled rule passes, the rule set has no known unmodelled
 * exclusions, the source is not awaiting review and the application window is not closed.
 */
export function classify(scheme, result) {
  if (result.status === ELIGIBLE) {
    if (result.application.windowOpen === false) return "WINDOW_CLOSED";
    if (scheme.sourceStatus === "REVIEW_REQUIRED") return "STALE_REVIEW";
    if (result.assurance?.completeness === "PARTIAL") return "ELIGIBLE_TO_CONFIRM";
    return "ELIGIBLE_CONFIRMED";
  }
  if (result.becomesEligibleOn) return "COMING_SOON";
  if (result.status === NEEDS_INFO) return "NEEDS_INFO";
  return "NOT_ELIGIBLE";
}
