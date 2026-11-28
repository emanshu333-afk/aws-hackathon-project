// Reproducible SYNTHETIC benchmarks (seeded PRNG). No real citizen data, no network.
//   node scripts/benchmark-portfolio.js
// 1. Document plans: exact joint optimizer vs per-application checklists (independent and
//    deduplicated) on random document-dependency instances.
// 2. Compatible-scheme selection: exact branch-and-bound vs greedy on random conflict graphs.
// 3. Real catalogue: portfolio construction time for synthetic personas.
import { optimize, baseline } from "../src/engine/optimizer.js";
import { optimizeCombination, greedyCombination, buildPortfolio } from "../src/engine/portfolio.js";
import { evaluateAll } from "../src/engine/insights.js";
import { SCHEMES } from "../src/data/schemes.js";

const rng = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : 0);
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const p95 = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length * 0.95)];
const r2 = (x) => Math.round(x * 100) / 100;

// ---------------------------------------------------------------- 1. Document plans
function docInstance(r) {
  const facts = 3 + Math.floor(r() * 5);
  const actions = [{ id: "identity", provides: ["id"], requires: [], costInr: 0, visits: 1, days: 1 }];
  for (let i = 0; i < facts; i++) actions.push({ id: `doc${i}`, provides: [`f${i}`], requires: [["id"]], costInr: 10 * (1 + Math.floor(r() * 10)), visits: 1, days: 1 });
  const targets = [];
  const nt = 2 + Math.floor(r() * 4);
  for (let t = 0; t < nt; t++) {
    const groups = [];
    for (let g = 0; g < 1 + Math.floor(r() * 2); g++) {
      const alts = [...new Set(Array.from({ length: 1 + Math.floor(r() * 3) }, () => `f${Math.floor(r() * facts)}`))];
      groups.push(alts);
    }
    targets.push({ id: `T${t}`, weight: 1, requirements: groups });
  }
  return { have: [], actions, targets };
}
const docs = { instances: 300, exactCheaperThanDedup: 0, exactFewerVisitsThanDedup: 0, dedupCheaperThanExact: 0, readyMismatch: 0, ms: [], cost: { exact: 0, dedup: 0, independent: 0 }, visits: { exact: 0, dedup: 0, independent: 0 }, redundantStepsEliminated: 0 };
{
  const r = rng(2026);
  for (let i = 0; i < docs.instances; i++) {
    const p = docInstance(r);
    const t0 = performance.now();
    const ex = optimize(p, { today: "2026-11-28" });
    docs.ms.push(performance.now() - t0);
    const b = baseline(p, { today: "2026-11-28" });
    if (ex.readyAfter.length !== b.readyApplications.length) docs.readyMismatch++;
    docs.cost.exact += ex.totals.knownCostInr;
    docs.cost.dedup += b.uniqueKnownCostInr;
    docs.cost.independent += b.knownCostInr;
    docs.visits.exact += ex.totals.visits;
    docs.visits.dedup += b.uniqueVisits;
    docs.visits.independent += b.visits;
    docs.redundantStepsEliminated += b.totalActions - ex.totals.actions;
    if (ex.totals.knownCostInr < b.uniqueKnownCostInr) docs.exactCheaperThanDedup++;
    if (ex.totals.visits < b.uniqueVisits) docs.exactFewerVisitsThanDedup++;
    if (b.uniqueKnownCostInr < ex.totals.knownCostInr) docs.dedupCheaperThanExact++;
  }
}

// ---------------------------------------------------------------- 2. Conflict graphs
const graphs = [];
{
  const r = rng(7);
  for (const n of [5, 10, 15, 20, 24]) {
    const row = { n, cases: 50, greedyWorse: 0, meanGapPct: 0, exactMsMedian: 0, exactMsP95: 0, nodesMedian: 0 };
    const gaps = [], ms = [], nodes = [];
    for (let c = 0; c < row.cases; c++) {
      const items = Array.from({ length: n }, (_, i) => ({ id: "s" + i, weight: 1 + Math.floor(r() * 100) }));
      const edges = [];
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (r() < 0.2) edges.push(["s" + i, "s" + j]);
      const t0 = performance.now();
      const ex = optimizeCombination(items, edges);
      ms.push(performance.now() - t0);
      nodes.push(ex.nodesExplored);
      const g = greedyCombination(items, edges);
      if (g.weight < ex.weight) row.greedyWorse++;
      gaps.push(ex.weight ? (100 * (ex.weight - g.weight)) / ex.weight : 0);
    }
    Object.assign(row, { meanGapPct: r2(gaps.reduce((s, x) => s + x, 0) / gaps.length), exactMsMedian: r2(median(ms)), exactMsP95: r2(p95(ms)), nodesMedian: median(nodes) });
    graphs.push(row);
  }
}

// ---------------------------------------------------------------- 3. Real catalogue personas
const NOW = new Date("2026-11-28T06:00:00Z");
const catalogue = SCHEMES.filter((s) => s.reviewStatus === "APPROVED").map((s) => ({ ...s, version: { id: s.id, version: 1, ...s, assurance: { completeness: s.knownGaps?.length ? "PARTIAL" : "COMPLETE", knownGaps: s.knownGaps ?? [] } } }));
const personas = {
  punjabWidow70: { dateOfBirth: "1956-01-15", gender: "female", maritalStatus: "widowed", state: "PB", isBpl: true, employmentStatus: "homemaker", ownsLandAboveLimit: false, annualFamilyIncome: 30000, ownsCommercialProperty: false, hasLargeUrbanHouse: false, isIncomeTaxPayer: false, registeredForVatOrProfessionalTax: false, hasBankAccount: true },
  ujjwalaWoman30: { dateOfBirth: "1996-01-15", gender: "female", socialCategory: "sc", householdHasLpgConnection: false, hasBankAccount: true },
  artisan35: { dateOfBirth: "1991-01-15", engagedInTraditionalTrade: true, hadPmegpLoanLast5Years: false, hadMudraOrSvanidhiLoanLast5Years: true, familyMemberRegisteredVishwakarma: false, isGovtEmployeeFamily: false, hasBankAccount: true },
  emptyProfile: {},
};
const real = Object.entries(personas).map(([name, profile]) => {
  const ms = [];
  let p;
  for (let i = 0; i < 20; i++) {
    const t0 = performance.now();
    p = buildPortfolio(evaluateAll(catalogue, profile, { now: NOW }), { profile, now: NOW });
    ms.push(performance.now() - t0);
  }
  const rec = p.totals.potentialConfirmed.recurringCashPerYear, toc = p.totals.potentialToConfirm.recurringCashPerYear;
  return { persona: name, selected: p.recommendation.selected.length, excluded: p.recommendation.excluded.length, potentialConflicts: p.conflicts.summary.potentialConflicts, recurringCashConfirmedInr: `${rec.minInr}-${rec.maxInr}`, recurringCashToConfirmInr: `${toc.minInr}-${toc.maxInr}`, msMedian: r2(median(ms)) };
});

console.log(JSON.stringify({
  label: "SYNTHETIC BENCHMARK — seeded random instances and synthetic personas; costs are assumptions, not official fees.",
  node: process.version,
  documentPlans: {
    instances: docs.instances,
    readyCountMismatches: docs.readyMismatch,
    meanCostInr: { exactJoint: r2(docs.cost.exact / docs.instances), deduplicatedChecklist: r2(docs.cost.dedup / docs.instances), independentChecklists: r2(docs.cost.independent / docs.instances) },
    meanVisits: { exactJoint: r2(docs.visits.exact / docs.instances), deduplicatedChecklist: r2(docs.visits.dedup / docs.instances), independentChecklists: r2(docs.visits.independent / docs.instances) },
    exactStrictlyCheaperThanDeduplicatedPct: pct(docs.exactCheaperThanDedup, docs.instances),
    exactFewerVisitsThanDeduplicatedPct: pct(docs.exactFewerVisitsThanDedup, docs.instances),
    deduplicatedCheaperThanExactPct: pct(docs.dedupCheaperThanExact, docs.instances),
    redundantStepsEliminatedVsIndependentTotal: docs.redundantStepsEliminated,
    exactMs: { median: r2(median(docs.ms)), p95: r2(p95(docs.ms)), max: r2(Math.max(...docs.ms)) },
  },
  conflictGraphs: graphs,
  realCataloguePersonas: real,
}, null, 2));
