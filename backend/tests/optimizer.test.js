import { describe, it, expect } from "vitest";
import { optimize, baseline, findCycles, validateProblem } from "../src/engine/optimizer.js";
import { pathfinder, buildProblem } from "../src/engine/pathfinder.js";
import { SCHEMES } from "../src/data/schemes.js";

// ---------- Independent brute-force oracle (written separately from the optimizer) ----------
function oracle(p, { budgetInr = null, allowUnknownCostWithBudget = false } = {}) {
  const acts = p.actions;
  let best = null;
  for (let mask = 0; mask < 1 << acts.length; mask++) {
    const chosen = acts.filter((_, i) => mask & (1 << i));
    if (budgetInr != null && chosen.some((a) => a.costInr == null && !allowUnknownCostWithBudget)) continue;
    // executability: iterate until stable
    const ev = new Set(p.have ?? []);
    const done = new Set();
    for (let round = 0; round <= chosen.length; round++)
      for (const a of chosen)
        if (!done.has(a.id) && (a.requires ?? []).every((g) => g.some((e) => ev.has(e)))) {
          done.add(a.id);
          a.provides.forEach((e) => ev.add(e));
        }
    if (done.size !== chosen.length) continue;
    const known = chosen.reduce((s, a) => s + (a.costInr ?? 0), 0);
    if (budgetInr != null && known > budgetInr) continue;
    const ready = p.targets.filter((t) => t.requirements.every((g) => g.some((e) => ev.has(e))));
    let w = 0;
    for (let m2 = 0; m2 < 1 << ready.length; m2++) {
      const sel = ready.filter((_, i) => m2 & (1 << i));
      const clash = sel.some((a) => sel.some((b) => a !== b && (a.conflictsWith ?? []).includes(b.id)));
      if (!clash) w = Math.max(w, sel.reduce((s, t) => s + t.weight, 0));
    }
    const key = [-w, known, chosen.filter((a) => a.costInr == null).length, chosen.reduce((s, a) => s + (a.visits ?? 1), 0), chosen.length];
    if (!best || key.some((v, i) => v !== best[i]) && key.findIndex((v, i) => v !== best[i]) >= 0 && key[key.findIndex((v, i) => v !== best[i])] < best[key.findIndex((v, i) => v !== best[i])]) best = key;
  }
  return best;
}
const weightOf = (p, r) => r.readyAfter.reduce((s, id) => s + p.targets.find((t) => t.id === id).weight, 0);

// Seeded PRNG for reproducible random instances
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
function randomProblem(seed) {
  const r = rng(seed);
  const ev = ["a", "b", "c", "d", "e", "f"];
  const pick = () => ev[Math.floor(r() * ev.length)];
  const actions = Array.from({ length: 2 + Math.floor(r() * 6) }, (_, i) => ({
    id: `x${i}`,
    provides: [...new Set([pick(), ...(r() < 0.3 ? [pick()] : [])])],
    requires: r() < 0.4 ? [[pick(), ...(r() < 0.5 ? [pick()] : [])]] : [],
    costInr: r() < 0.2 ? null : Math.floor(r() * 4) * 50,
    visits: 1 + Math.floor(r() * 2),
  }));
  const targets = Array.from({ length: 1 + Math.floor(r() * 4) }, (_, i) => ({
    id: `t${i}`,
    weight: 1 + Math.floor(r() * 3),
    requirements: Array.from({ length: 1 + Math.floor(r() * 2) }, () => [...new Set([pick(), ...(r() < 0.4 ? [pick()] : [])])]),
  }));
  if (targets.length > 1 && r() < 0.3) targets[0].conflictsWith = [targets[1].id];
  return { actions, targets, have: r() < 0.5 ? [pick()] : [] };
}

describe("optimizer: exactness against an independent oracle", () => {
  it("matches the brute-force optimum on 300 random small problems (with and without budget)", () => {
    let checked = 0, acyclic = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const p = randomProblem(seed);
      const hasCycle = findCycles(p.actions,p.have).length>0;
      for (const opts of [{}, { budgetInr: 100 }]) {
        const r = optimize(p, opts);
        const o = oracle(p, opts);
        expect(r.method).toBe("EXACT");
        const got = [-weightOf(p, r), r.totals.knownCostInr, r.totals.actionsWithUnknownCost, r.totals.visits, r.totals.actions];
        expect(got, `seed ${seed} ${JSON.stringify(opts)}`).toEqual(o);
        checked++; if(!hasCycle) acyclic++;
      }
    }
    expect(acyclic).toBe(392);
    expect(checked).toBe(600);
  });
});

describe("optimizer: hand-built scenarios with independently specified answers", () => {
  const A = { id: "get_income", provides: ["income"], requires: [["id"]], costInr: 30, visits: 1 };
  const ID = { id: "get_id", provides: ["id"], requires: [], costInr: 0, visits: 1 };
  const R1 = { id: "get_res1", provides: ["res1"], requires: [], costInr: 50, visits: 1 };
  const R2 = { id: "get_res2", provides: ["res2"], requires: [["id"]], costInr: 10, visits: 1 };
  it("shared prerequisite and OR-alternative: 3 actions make all 3 applications ready", () => {
    const p = {
      have: [],
      actions: [A, ID, R1, R2],
      targets: [
        { id: "A", weight: 1, requirements: [["income"]] },
        { id: "B", weight: 1, requirements: [["income"], ["res1", "res2"]] },
        { id: "C", weight: 1, requirements: [["res2"]] },
      ],
    };
    const r = optimize(p);
    expect(r.readyAfter.sort()).toEqual(["A", "B", "C"]);
    expect(r.plan.map((s) => s.actionId).sort()).toEqual(["get_id", "get_income", "get_res2"]); // res2 (₹10, shared with C) beats res1 (₹50)
    expect(r.totals.knownCostInr).toBe(40);
    expect(r.plan.findIndex((s) => s.actionId === "get_id")).toBeLessThan(r.plan.findIndex((s) => s.actionId === "get_income")); // prerequisite first
    const b = baseline(p);
    // Independent checklists: A = {id, income}, B = {id, income, res2}, C = {id, res2} → 7 listed, 3 unique.
    expect(b.totalActions).toBe(7);
    expect(b.uniqueActions).toBe(3);
    expect(b.duplicateActions).toBe(4);
  });
  it("budget too small: picks the most applications affordable, reports exclusions", () => {
    const p = { have: ["id"], actions: [A, R1], targets: [{ id: "A", weight: 1, requirements: [["income"]] }, { id: "B", weight: 1, requirements: [["res1"]] }] };
    const r = optimize(p, { budgetInr: 40 });
    expect(r.readyAfter).toEqual(["A"]);
    expect(r.excludedActions).toEqual([{ actionId: "get_res1", reason: "EXCEEDS_BUDGET" }]);
  });
  it("unknown costs are never treated as zero under a budget", () => {
    const p = { have: [], actions: [{ id: "u", provides: ["x"], requires: [], costInr: null }], targets: [{ id: "T", weight: 1, requirements: [["x"]] }] };
    expect(optimize(p, { budgetInr: 1000 }).readyAfter).toEqual([]);
    expect(optimize(p, { budgetInr: 1000, allowUnknownCostWithBudget: true }).readyAfter).toEqual(["T"]);
    const free = optimize(p);
    expect(free.totals.actionsWithUnknownCost).toBe(1);
    expect(free.totals.costNote).toMatch(/unknown cost/);
  });
  it("mutually exclusive applications are never counted together", () => {
    const p = { have: ["x"], actions: [], targets: [{ id: "A", weight: 2, requirements: [["x"]], conflictsWith: ["B"] }, { id: "B", weight: 1, requirements: [["x"]] }] };
    const r = optimize(p);
    expect(r.readyAfter).toEqual(["A"]);
    expect(r.remaining[0]).toMatchObject({ targetId: "B", reason: "CONFLICTS_WITH_SELECTED" });
  });
  it("rejects duplicate actions and handles empty and already-ready problems",()=>{
    expect(()=>optimize({have:[],targets:[],actions:[A,A]})).toThrow(/duplicate action/);
    expect(optimize({have:[],targets:[],actions:[]}).readyAfter).toEqual([]);
    expect(optimize({have:["income"],targets:[{id:"T",weight:1,requirements:[["income"]]}],actions:[]}).readyBefore).toEqual(["T"]);
  });
  it("executes an apparent cycle when an independent alternative supplies its prerequisite",()=>{
    const actions=[{id:"a",provides:["x"],requires:[["y","z"]]}, {id:"b",provides:["y"],requires:[["x"]]}, {id:"c",provides:["z"]}];
    const r=optimize({actions,have:[],targets:[{id:"T",weight:1,requirements:[["x"]]}]});
    expect(r.readyAfter).toEqual(["T"]);expect(r.plan.map(s=>s.actionId)).toEqual(["c","a"]);
  });
  it("considers conflicting candidates after the twentieth target",()=>{
    const targets=Array.from({length:21},(_,i)=>({id:"t"+i,weight:i+1,requirements:[],conflictsWith:i===0?["t20"]:[]}));
    expect(optimize({actions:[],have:[],targets}).readyAfter).toContain("t20");
  });
  it("detects prerequisite cycles and excludes them", () => {
    const p = { have: [], actions: [{ id: "p", provides: ["P"], requires: [["Q"]] }, { id: "q", provides: ["Q"], requires: [["P"]] }], targets: [{ id: "T", weight: 1, requirements: [["P"]] }] };
    expect(validateProblem(p).cycles).toEqual([["p", "q"]]);
    const r = optimize(p);
    expect(r.cycles).toEqual([["p", "q"]]);
    expect(r.readyAfter).toEqual([]);
  });
  it("no improvement possible → empty plan, honest remaining blockers", () => {
    const p = { have: [], actions: [], targets: [{ id: "T", weight: 1, requirements: [["x"]] }] };
    const r = optimize(p);
    expect(r.plan).toEqual([]);
    expect(r.remaining[0].reason).toBe("NOT_READY_WITHIN_CONSTRAINTS");
  });
  it("equally good solutions are broken deterministically by action id", () => {
    const p = { have: [], actions: [{ id: "b", provides: ["x"], costInr: 10 }, { id: "a", provides: ["x"], costInr: 10 }], targets: [{ id: "T", weight: 1, requirements: [["x"]] }] };
    expect(optimize(p).plan.map((s) => s.actionId)).toEqual(["a"]);
  });
  it("deadlines are enforced only when durations are known", () => {
    const base = { have: [], targets: [{ id: "T", weight: 1, requirements: [["x"]], deadline: "2026-12-05" }] };
    expect(optimize({ ...base, actions: [{ id: "slow", provides: ["x"], days: 30, costInr: 0 }] }, { today: "2026-11-28" }).readyAfter).toEqual([]);
    expect(optimize({ ...base, actions: [{ id: "fast", provides: ["x"], days: 3, costInr: 0 }] }, { today: "2026-11-28" }).readyAfter).toEqual(["T"]);
    const unk = optimize({ ...base, actions: [{ id: "unk", provides: ["x"], days: null, costInr: 0 }] }, { today: "2026-11-28" });
    expect(unk.readyAfter).toEqual(["T"]);
    expect(unk.deadlineUnknown).toEqual(["T"]);
  });
  it("falls back to a labelled heuristic above the exact-search limit", () => {
    const actions = Array.from({ length: 24 }, (_, i) => ({ id: `a${String(i).padStart(2, "0")}`, provides: [`e${i}`], costInr: i }));
    const targets = Array.from({ length: 12 }, (_, i) => ({ id: `t${i}`, weight: 1, requirements: [[`e${i}`, `e${i + 12}`]] }));
    const r = optimize({ have: [], actions, targets });
    expect(r.method).toBe("HEURISTIC");
    expect(r.complete).toBe(false);
    expect(r.readyAfter.length).toBe(12);
    expect(r.searchSpace.elapsedMs).toBeLessThan(5000);
  });
  it("graph output links actions, evidence and applications", () => {
    const r = optimize({ have: [], actions: [ID, A], targets: [{ id: "A", weight: 1, requirements: [["income"]] }] });
    expect(r.graph.edges).toEqual(expect.arrayContaining([{ from: "action:get_id", to: "evidence:id", kind: "PROVIDES" }, { from: "evidence:id", to: "action:get_income", kind: "PREREQUISITE", group: 0 }, { from: "evidence:income", to: "target:A", kind: "REQUIRED", group: 0 }]));
  });
});

describe("pathfinder on real scheme data", () => {
  const ALL = SCHEMES.filter((s) => s.reviewStatus === "APPROVED").map((s) => ({ ...s, version: { id: s.id, ...s, assurance: { completeness: s.knownGaps?.length ? "PARTIAL" : "COMPLETE", knownGaps: s.knownGaps ?? [] } } }));
  const NOW = new Date("2026-11-28T06:00:00Z");
  it("never targets schemes the citizen is not substantively eligible for", () => {
    const { problem, notConsidered } = buildProblem(ALL, { dateOfBirth: "1950-01-01", gender: "male", isBpl: false, hasBankAccount: true }, { now: NOW });
    expect(problem.targets.map((t) => t.id)).not.toContain("ignoaps"); // not BPL → documents cannot help
    expect(notConsidered.find((n) => n.schemeId === "ignoaps").reason).toMatch(/documents cannot change/);
  });
  it("one bank account unlocks several insurance schemes; profile is not modified", () => {
    const profile = { dateOfBirth: "1990-01-01", gender: "female", socialCategory: "sc", householdHasLpgConnection: false, hasBankAccount: false, documents: [] };
    const frozen = JSON.stringify(profile);
    const r = pathfinder(ALL, profile, { now: NOW });
    expect(JSON.stringify(profile)).toBe(frozen);
    expect(r.hypothetical).toBe(true);
    const bank = r.plan.find((s) => s.actionId === "open_jan_dhan_account");
    expect(bank.targetsHelped).toEqual(expect.arrayContaining(["pmsby", "pmjjby", "pmuy"]));
    expect(r.newlyReady).toEqual(expect.arrayContaining(["pmsby", "pmjjby"]));
    expect(r.comparison.duplicateActionsAvoided).toBeGreaterThan(0);
    expect(r.totals.actionsWithUnknownCost).toBeGreaterThan(0); // fees are not invented
  });
});
