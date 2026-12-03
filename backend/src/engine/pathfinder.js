import { istDate } from "./fields.js";
// Bridge between the rules engine and the optimizer (pure).
// Targets are applications the citizen is ALREADY policy-eligible for (status ELIGIBLE), or
// becomes eligible for only by establishing a legitimately obtainable fact (a bank account).
// NEEDS_MORE_INFORMATION / NOT_ELIGIBLE schemes are never targets: documents can prove
// eligibility, they cannot create it.
import { evaluateScheme, ELIGIBLE, NOT_ELIGIBLE } from "./eligibility.js";
import { optimize, baseline } from "./optimizer.js";
import { ACTIONS, OBTAINABLE_FACTS } from "../data/actions.js";
import { renewalSteps,effectiveDocuments } from "./document-validity.js";
import { DOCUMENTS } from "../data/documents.js";

const factId = (f) => `fact:${f}`;

export function buildProblem(schemes, profile = {}, { now = new Date(), weights = {}, costEstimates = {}, actions = ACTIONS, documentValidity=[], documentCatalog=DOCUMENTS } = {}) {
  profile=effectiveDocuments(profile,documentValidity);
  const have = [...(profile.documents ?? [])];
  for (const [f, v] of Object.entries(OBTAINABLE_FACTS)) if (profile[f] === v) have.push(factId(f));
  const targets = [];
  const notConsidered = [];
  for (const s of schemes.filter((x) => x.version)) {
    const r = evaluateScheme(s, s.version, profile, { now });
    let factReqs = [];
    if (r.status !== ELIGIBLE) {
      // Eligible once obtainable facts are established? (simulate only OBTAINABLE_FACTS)
      const fixable = r.status === NOT_ELIGIBLE && r.failed.length && r.failed.every((l) => l.field in OBTAINABLE_FACTS && !l.negated && l.op === "isTrue");
      if (!fixable) {
        notConsidered.push({ schemeId: s.id, status: r.status, reason: r.status === NOT_ELIGIBLE ? "Not eligible on substantive rules — documents cannot change this." : "Eligibility not yet known — answer the missing questions first." });
        continue;
      }
      const sim = evaluateScheme(s, s.version, { ...profile, ...Object.fromEntries(r.failed.map((l) => [l.field, OBTAINABLE_FACTS[l.field]])) }, { now });
      if (sim.status !== ELIGIBLE) {
        notConsidered.push({ schemeId: s.id, status: r.status, reason: "Would still not be eligible." });
        continue;
      }
      factReqs = [...new Set(r.failed.map((l) => factId(l.field)))].map((f) => [f]);
    }
    if (r.application.windowOpen === false) {
      notConsidered.push({ schemeId: s.id, status: r.status, reason: "Application window closed." });
      continue;
    }
    if (!s.version.documents?.length) {
      notConsidered.push({ schemeId: s.id, status: r.status, reason: "Document requirements are unverified. Confirm the checklist with the official office or lender." });
      continue;
    }
    const docReqs = (s.version.documents ?? []).filter((d) => d.required !== false).map((d) => [d.docType, ...(d.alternatives ?? [])]);
    targets.push({
      id: s.id,
      label: s.name,
      weight: Number.isFinite(weights[s.id]) ? weights[s.id] : 1,
      requirements: [...factReqs, ...docReqs],
      conflictsWith: (s.version.compatibility ?? []).filter((c) => c.type === "CONFLICTING").map((c) => c.with),
      deadline: r.application.deadline ?? null,
      eligibilityStatus: r.status,
      confidence: r.assurance.completeness,
    });
  }
  const renewals=renewalSteps(documentValidity,have,documentCatalog);
  const expired=new Set(renewals.filter(r=>r.status==="EXPIRED").map(r=>r.docType));
  const acquisition=actions.map(a=>({...a,provides:a.provides.filter(d=>!expired.has(d))})).filter(a=>a.provides.length);
  for(const step of renewals.filter(r=>r.status==="EXPIRED" && r.evidence)){
    const rule=documentCatalog[step.docType].renewal;
    acquisition.push({id:"renew_"+step.docType,title:"Renew "+(documentCatalog[step.docType].name??step.docType),provides:[step.docType],requires:rule.requires,citation:step.evidence,costInr:null,days:null,basis:"cited"});
  }
  const acts = acquisition.map((a) => (Number.isFinite(costEstimates[a.id]) ? { ...a, costInr: costEstimates[a.id], costBasis: "USER_ESTIMATE" } : a));
  return { problem: { targets, actions: acts, have }, notConsidered, renewals };
}

/** Run the optimizer + the independent-checklist baseline on real scheme data. */
export function pathfinder(schemes, profile, opts = {}) {
  const { problem, notConsidered, renewals } = buildProblem(schemes, profile, opts);
  const options = { budgetInr: opts.budgetInr ?? null, allowUnknownCostWithBudget: opts.allowUnknownCostWithBudget ?? false, today: istDate(opts.now ?? new Date()).iso };
  const result = optimize(problem, options);
  const base = baseline(problem, options);
  const evidenceName = (e) => (e.startsWith("fact:") ? (e === "fact:hasBankAccount" ? "Bank account" : e.slice(5)) : DOCUMENTS[e]?.name ?? e);
  const names = Object.fromEntries(problem.targets.map((t) => [t.id, t.label]));
  return {
    renewals, hypothetical: true,
    label: "HYPOTHETICAL PLAN — your profile is not changed. Documents prove eligibility; they do not create it. Final approval is decided by the office.",
    ...result,
    plan: result.plan.map((s) => ({ ...s, providesNames: s.provides.map(evidenceName), targetsHelpedNames: s.targetsHelped.map((id) => names[id]), citation: problem.actions.find((a) => a.id === s.actionId)?.citation ?? null, prerequisiteBasis: problem.actions.find((a) => a.id === s.actionId)?.basis ?? "general" })),
    remaining: result.remaining.map((r) => ({ ...r, name: names[r.targetId], unmetRequirements: r.unmetRequirements.map((g) => g.map((e) => ({ evidence: e, name: evidenceName(e) }))) })),
    alternatives: problem.targets.flatMap((t) => t.requirements.filter((g) => g.length > 1).map((g) => ({ targetId: t.id, anyOf: g.map((e) => ({ evidence: e, name: evidenceName(e) })) }))),
    sharedBlockers: sharedBlockers(problem),
    comparison: {
      baseline: base,
      optimized: { readyApplications: result.readyAfter, totalActions: result.totals.actions, knownCostInr: result.totals.knownCostInr, actionsWithUnknownCost: result.totals.actionsWithUnknownCost, visits: result.totals.visits },
      duplicateActionsAvoided: base.duplicateActions,
      note: "Baseline = each application's own cheapest checklist, prepared independently (shared documents counted per application).",
    },
    notConsidered,
    assumptions: [
      "Visit counts are planning estimates (1 per action unless stated), not official figures.",
      "Costs are unknown unless a fee is officially cited or you provide an estimate; unknown costs are never treated as zero.",
      "Processing times are unknown, so deadline feasibility is reported as unknown where it matters.",
      "Prerequisites marked 'general' follow general guidance (identity proof is usually required).",
    ],
  };
}

function sharedBlockers(problem) {
  const have = new Set(problem.have);
  const count = new Map();
  for (const t of problem.targets)
    for (const g of t.requirements) {
      if (g.some((e) => have.has(e))) continue;
      const key = [...g].sort().join("|");
      const entry = count.get(key) ?? { anyOf: [...g].sort(), targets: [] };
      entry.targets.push(t.id);
      count.set(key, entry);
    }
  return [...count.values()].filter((e) => e.targets.length > 1).sort((a, b) => b.targets.length - a.targets.length);
}
