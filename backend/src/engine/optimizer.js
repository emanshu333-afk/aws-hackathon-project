// Welfare Accessibility Optimizer — pure, deterministic, explainable.
//
// Problem (abstract, so it can be benchmarked independently of real scheme data):
//   targets: applications the citizen is ALREADY policy-eligible for (or eligible once a
//            legitimately obtainable fact such as a bank account exists). Each target has
//            requirements = AND of OR-groups over "evidence" ids (documents or facts).
//   actions: legitimate acquisition steps. Each action provides evidence and may itself require
//            evidence (AND of OR-groups) — e.g. an income certificate requires an identity proof.
//   have:    evidence the citizen already holds.
// Goal: choose a set of actions that makes the most valuable conflict-free set of applications
//       ready, lexicographically preferring (1) higher total target weight, (2) lower known cost,
//       (3) fewer actions with unknown cost, (4) fewer visits, (5) fewer actions, (6) earliest
//       action ids alphabetically (deterministic tie-break).
// Exact search: depth-first include/exclude over relevant actions with pruning
//   (budget, optimistic value bound). Above `exactLimit` actions, a clearly labelled greedy
//   heuristic is used instead.
// The optimizer never touches substantive eligibility: targets are produced by the rules engine,
// and evidence only proves facts that the engine already accepts as legitimately obtainable.

const cmpTuple = (a, b) => {
  for (let i = 0; i < a.length; i++) {
    if (a[i] < b[i]) return -1;
    if (a[i] > b[i]) return 1;
  }
  return 0;
};

/** Validate a problem; returns { errors[], cycles[] }. */
export function validateProblem(p) {
  const errors = [];
  const ids = new Set();
  for (const a of p.actions) {
    if (ids.has(a.id)) errors.push(`duplicate action ${a.id}`);
    ids.add(a.id);
    if (!a.provides?.length) errors.push(`action ${a.id} provides nothing`);
  }
  const tids = new Set();
  for (const t of p.targets) {
    if (tids.has(t.id)) errors.push(`duplicate target ${t.id}`);
    tids.add(t.id);
  }
  return { errors, cycles: findCycles(p.actions, p.have ?? []) };
}

/**
 * Prerequisite cycles: action A needs evidence that only actions depending (transitively) on A
 * can provide. Edges A -> B when some requirement group of A can ONLY be met by actions
 * (including B) because the citizen does not already hold any option. Tarjan's SCC.
 */
export function findCycles(actions, have = []) {
  const held = new Set(have);
  const providers = new Map();
  for (const a of actions) for (const e of a.provides) providers.set(e, [...(providers.get(e) ?? []), a.id]);
  const edges = new Map(actions.map((a) => [a.id, new Set()]));
  for (const a of actions)
    for (const group of a.requires ?? []) {
      if (group.some((e) => held.has(e))) continue;
      for (const e of group) for (const b of providers.get(e) ?? []) edges.get(a.id).add(b);
    }
  let index = 0;
  const idx = new Map(), low = new Map(), onStack = new Set(), stack = [], sccs = [];
  const strong = (v) => {
    idx.set(v, index);
    low.set(v, index++);
    stack.push(v);
    onStack.add(v);
    for (const w of edges.get(v)) {
      if (!idx.has(w)) {
        strong(w);
        low.set(v, Math.min(low.get(v), low.get(w)));
      } else if (onStack.has(w)) low.set(v, Math.min(low.get(v), idx.get(w)));
    }
    if (low.get(v) === idx.get(v)) {
      const comp = [];
      let w;
      do {
        w = stack.pop();
        onStack.delete(w);
        comp.push(w);
      } while (w !== v);
      if (comp.length > 1 || edges.get(v).has(v)) sccs.push(comp.sort());
    }
  };
  for (const a of actions) if (!idx.has(a.id)) strong(a.id);
  return sccs;
}

const groupMet = (group, ev) => group.some((e) => ev.has(e));

/**
 * Execute a chosen action set: repeatedly run actions whose requirements are met (fixpoint).
 * Returns the execution order, evidence after execution and actions that could not run.
 */
export function execute(chosen, actionsById, have) {
  const ev = new Set(have);
  const pending = [...chosen].sort();
  const order = [];
  let progress = true;
  while (pending.length && progress) {
    progress = false;
    for (let i = 0; i < pending.length; i++) {
      const a = actionsById.get(pending[i]);
      if ((a.requires ?? []).every((g) => groupMet(g, ev))) {
        a.provides.forEach((e) => ev.add(e));
        order.push(a.id);
        pending.splice(i, 1);
        progress = true;
        i--;
      }
    }
  }
  return { order, evidence: ev, blocked: pending };
}

const targetReady = (t, ev) => t.requirements.every((g) => groupMet(g, ev));

/** Max-weight subset of ready targets with no CONFLICTING pair (exact; targets are few). */
function bestConflictFree(ready, targetsById) {
  if (ready.length <= 1) return { ids: ready, weight: ready.reduce((s, id) => s + targetsById.get(id).weight, 0) };
  const conflicts = (a, b) => (targetsById.get(a).conflictsWith ?? []).includes(b) || (targetsById.get(b).conflictsWith ?? []).includes(a);
  if (!ready.some((a) => ready.some((b) => a !== b && conflicts(a, b))))
    return { ids: ready, weight: ready.reduce((s, id) => s + targetsById.get(id).weight, 0) };
  let best = { ids: [], weight: -1 };
  function search(candidates, chosen, weight) {
    if (weight + candidates.reduce((sum,id)=>sum+targetsById.get(id).weight,0) < best.weight) return;
    if (!candidates.length) {
      if(weight>best.weight || (weight===best.weight && chosen.join()<best.ids.join()))best={ids:chosen,weight};
      return;
    }
    const [id,...rest]=candidates;
    search(rest.filter(other=>!conflicts(id,other)),[...chosen,id],weight+targetsById.get(id).weight);
    search(rest,chosen,weight);
  }
  search(ready,[],0);
  return best;
}

/** Critical-path days for each action in an execution order (null when any duration unknown). */
function leadDays(order, actionsById, have) {
  const ready = new Map(); // evidence -> day available
  for (const e of have) ready.set(e, 0);
  const finish = new Map();
  for (const id of order) {
    const a = actionsById.get(id);
    let start = 0;
    let unknown = a.days == null;
    for (const g of a.requires ?? []) {
      const opts = g.filter((e) => ready.has(e)).map((e) => ready.get(e));
      if (!opts.length) continue;
      const best = opts.includes(null) && opts.every((o) => o === null) ? null : Math.min(...opts.filter((o) => o !== null));
      if (best === null) unknown = true;
      else start = Math.max(start, best);
    }
    const end = unknown ? null : start + a.days;
    finish.set(id, end);
    for (const e of a.provides) if (!ready.has(e) || (ready.get(e) !== 0 && end !== null && (ready.get(e) === null || end < ready.get(e)))) ready.set(e, end);
  }
  return { finish, evidenceDay: ready };
}

function scoreSet(chosen, ctx) {
  const { actionsById, targetsById, have, targets, today } = ctx;
  const run = execute(chosen, actionsById, have);
  if (run.blocked.length) return null; // an action whose prerequisites cannot be met is invalid
  let readyIds = targets.filter((t) => targetReady(t, run.evidence)).map((t) => t.id);
  // Deadlines: only enforced when every duration on the path is known.
  const deadlineUnknown = [];
  if (targets.some((t) => t.deadline)) {
    const { evidenceDay } = leadDays(run.order, actionsById, have);
    readyIds = readyIds.filter((id) => {
      const t = targetsById.get(id);
      if (!t.deadline) return true;
      let day = 0;
      for (const g of t.requirements) {
        const opts = g.filter((e) => run.evidence.has(e)).map((e) => (evidenceDay.has(e) ? evidenceDay.get(e) : 0));
        if (opts.every((o) => o === null)) day = null;
        else if (day !== null) day = Math.max(day, Math.min(...opts.filter((o) => o !== null)));
      }
      if (day === null) {
        deadlineUnknown.push(id);
        return true;
      }
      const daysLeft = (Date.parse(t.deadline) - Date.parse(today)) / 864e5;
      return day <= daysLeft;
    });
  }
  const best = bestConflictFree(readyIds, targetsById);
  let knownCost = 0, unknownCost = 0, visits = 0;
  for (const id of chosen) {
    const a = actionsById.get(id);
    if (a.costInr == null) unknownCost++;
    else knownCost += a.costInr;
    visits += a.visits ?? 1;
  }
  return { chosen: [...chosen].sort(), order: run.order, evidence: run.evidence, readyTargets: best.ids, allReady: readyIds, weight: best.weight, knownCost, unknownCost, visits, deadlineUnknown };
}

const keyOf = (s) => [-s.weight, s.knownCost, s.unknownCost, s.visits, s.chosen.length, s.chosen.join(",")];

/** Actions that could matter: provide evidence needed by a target, or (transitively) by such an action. */
export function relevantActions(p) {
  const needed = new Set(p.targets.flatMap((t) => t.requirements.flat()));
  const have = new Set(p.have ?? []);
  const rel = new Set();
  let grew = true;
  while (grew) {
    grew = false;
    for (const a of p.actions) {
      if (rel.has(a.id)) continue;
      if (a.provides.some((e) => needed.has(e) && !have.has(e))) {
        rel.add(a.id);
        (a.requires ?? []).flat().forEach((e) => needed.add(e));
        grew = true;
      }
    }
  }
  return p.actions.filter((a) => rel.has(a.id)).sort((x, y) => (x.id < y.id ? -1 : 1));
}

/**
 * Solve. options: { budgetInr?, allowUnknownCostWithBudget=false, exactLimit=18, today? }
 * Returns plan + diagnostics; `method` is EXACT or HEURISTIC; `complete` tells whether the
 * exact search finished (true for EXACT).
 */
export function optimize(problem, options = {}) {
  const t0 = performance.now();
  const { budgetInr = null, allowUnknownCostWithBudget = false, exactLimit = 18 } = options;
  const today = options.today ?? new Date().toISOString().slice(0, 10);
  const have = problem.have ?? [];
  const { errors, cycles } = validateProblem(problem);
  if (errors.length) throw Object.assign(new Error("Invalid problem: " + errors.join("; ")), { code: "INVALID_PROBLEM" });
  // A potential cycle may be broken by an OR alternative. The execution fixpoint below identifies truly blocked actions.
  let actions = relevantActions(problem);
  const excluded = [];
  if (budgetInr != null) {
    actions = actions.filter((a) => {
      if (a.costInr == null && !allowUnknownCostWithBudget) {
        excluded.push({ actionId: a.id, reason: "UNKNOWN_COST_WITH_BUDGET" });
        return false;
      }
      if (a.costInr != null && a.costInr > budgetInr) {
        excluded.push({ actionId: a.id, reason: "EXCEEDS_BUDGET" });
        return false;
      }
      return true;
    });
  }
  const actionsById = new Map(problem.actions.map((a) => [a.id, a]));
  // Actions whose prerequisites can never be met (even with every other action) are useless.
  const reachable = execute(actions.map((a) => a.id), actionsById, have);
  for (const id of reachable.blocked) excluded.push({ actionId: id, reason: "PREREQUISITE_UNAVAILABLE" });
  actions = actions.filter((a) => !reachable.blocked.includes(a.id));
  const targetsById = new Map(problem.targets.map((t) => [t.id, t]));
  const ctx = { actionsById, targetsById, have, targets: problem.targets, today };
  const empty = scoreSet([], ctx);
  let best = empty;
  let explored = 0;
  let method = "EXACT";
  const withinBudget = (s) => budgetInr == null || s.knownCost <= budgetInr;

  if (actions.length <= exactLimit) {
    const ids = actions.map((a) => a.id);
    const dfs = (i, chosen, cost) => {
      if (budgetInr != null && cost > budgetInr) return;
      if (i === ids.length) {
        explored++;
        const s = scoreSet(chosen, ctx);
        if (s && withinBudget(s) && cmpTuple(keyOf(s), keyOf(best)) < 0) best = s;
        return;
      }
      // Bound: even taking every remaining action cannot beat the best weight. Optimistic:
      // blocked optional actions are simply ignored and deadlines are not applied (both can
      // only lower the weight), so this never prunes a branch containing the optimum.
      if (best.weight > 0 && i > 0) {
        const run = execute([...chosen, ...ids.slice(i)], actionsById, have);
        const readyIds = problem.targets.filter((t) => targetReady(t, run.evidence)).map((t) => t.id);
        if (bestConflictFree(readyIds, targetsById).weight < best.weight) return;
      }
      const a = actionsById.get(ids[i]);
      dfs(i + 1, [...chosen, a.id], cost + (a.costInr ?? 0));
      dfs(i + 1, chosen, cost);
    };
    dfs(0, [], 0);
  } else {
    // Greedy heuristic: repeatedly add the action (with its prerequisite providers) giving the
    // best marginal weight per unit effort; then drop redundant actions.
    method = "HEURISTIC";
    let chosen = [];
    let current = empty;
    for (;;) {
      let pick = null;
      for (const a of actions) {
        if (chosen.includes(a.id)) continue;
        const closure = [...new Set([...chosen, a.id, ...prereqProviders(a, actions, current.evidence)])];
        const s = scoreSet(closure, ctx);
        explored++;
        if (!s || !withinBudget(s) || s.weight <= current.weight) continue;
        const effort = (s.knownCost - current.knownCost) / 100 + (s.unknownCost - current.unknownCost) * 2 + (s.visits - current.visits) + 1;
        const ratio = (s.weight - current.weight) / effort;
        if (!pick || ratio > pick.ratio || (ratio === pick.ratio && cmpTuple(keyOf(s), keyOf(pick.s)) < 0)) pick = { s, ratio, closure };
      }
      if (!pick) break;
      chosen = pick.closure;
      current = pick.s;
    }
    for (const id of [...chosen].sort().reverse()) {
      const s = scoreSet(chosen.filter((x) => x !== id), ctx);
      if (s && s.weight === current.weight && cmpTuple(keyOf(s), keyOf(current)) < 0) {
        chosen = chosen.filter((x) => x !== id);
        current = s;
      }
    }
    best = current;
  }
  // Remove actions that contribute nothing (keeps the plan minimal, exact search already prefers fewer).
  const elapsedMs = Math.round((performance.now() - t0) * 100) / 100;
  return explain(best, empty, problem, { actionsById, targetsById, have, method, explored, elapsedMs, cycles, excluded, relevantCount: actions.length, exactLimit, budgetInr });
}

function prereqProviders(action, actions, evidence) {
  const out = [];
  for (const g of action.requires ?? []) {
    if (groupMet(g, evidence)) continue;
    const prov = actions.filter((b) => b.provides.some((e) => g.includes(e))).sort((x, y) => (x.costInr ?? 1e9) - (y.costInr ?? 1e9) || (x.id < y.id ? -1 : 1))[0];
    if (prov) out.push(prov.id, ...prereqProviders(prov, actions, evidence));
  }
  return out;
}

function explain(best, empty, problem, d) {
  const { actionsById, have } = d;
  const haveSet = new Set(have);
  const steps = best.order.map((id, i) => {
    const a = actionsById.get(id);
    const satisfies = [];
    for (const t of problem.targets) {
      if (!best.readyTargets.includes(t.id)) continue;
      t.requirements.forEach((g, gi) => {
        if (!groupMet(g, haveSet) && g.some((e) => a.provides.includes(e))) satisfies.push({ targetId: t.id, requirementIndex: gi, evidence: g.filter((e) => a.provides.includes(e)) });
      });
    }
    const enables = best.order.filter((other) => other !== id && (actionsById.get(other).requires ?? []).some((g) => !groupMet(g, haveSet) && g.some((e) => a.provides.includes(e))));
    const targetsHelped = [...new Set(satisfies.map((s) => s.targetId))];
    return {
      step: i + 1, actionId: id, title: a.title ?? id, provides: a.provides,
      requires: a.requires ?? [], enables, satisfies, targetsHelped,
      cost: a.costInr == null ? { inr: null, basis: "UNKNOWN" } : { inr: a.costInr, basis: a.costBasis ?? "ESTIMATE" },
      visits: a.visits ?? 1, days: a.days ?? null,
      reason: targetsHelped.length
        ? `Completes a requirement for ${targetsHelped.length} application(s)${targetsHelped.length > 1 ? " at once (shared blocker)" : ""}${enables.length ? ` and is a prerequisite for ${enables.join(", ")}` : ""}.`
        : enables.length ? `Prerequisite for ${enables.join(", ")}.` : "Supports the plan.",
    };
  });
  const remaining = problem.targets
    .filter((t) => !best.readyTargets.includes(t.id))
    .map((t) => ({
      targetId: t.id,
      unmetRequirements: t.requirements.filter((g) => !groupMet(g, best.evidence)),
      reason: best.allReady.includes(t.id) ? "CONFLICTS_WITH_SELECTED" : t.requirements.every((g) => groupMet(g, best.evidence)) ? "DEADLINE" : "NOT_READY_WITHIN_CONSTRAINTS",
    }));
  const nodes = [
    ...problem.targets.map((t) => ({ id: `target:${t.id}`, type: "application", label: t.label ?? t.id, ready: best.readyTargets.includes(t.id), alreadyReady: empty.readyTargets.includes(t.id) })),
    ...[...new Set(problem.targets.flatMap((t) => t.requirements.flat()).concat(steps.flatMap((s) => [...s.provides, ...s.requires.flat()])))].map((e) => ({ id: `evidence:${e}`, type: "evidence", label: e, held: haveSet.has(e), obtainedByPlan: !haveSet.has(e) && best.evidence.has(e) })),
    ...steps.map((s) => ({ id: `action:${s.actionId}`, type: "action", label: s.title, step: s.step })),
  ];
  const edges = [];
  for (const t of problem.targets)
    t.requirements.forEach((g, gi) => g.forEach((e) => edges.push({ from: `evidence:${e}`, to: `target:${t.id}`, kind: g.length > 1 ? "ANY_OF" : "REQUIRED", group: gi })));
  for (const s of steps) {
    s.provides.forEach((e) => edges.push({ from: `action:${s.actionId}`, to: `evidence:${e}`, kind: "PROVIDES" }));
    s.requires.forEach((g, gi) => g.forEach((e) => edges.push({ from: `evidence:${e}`, to: `action:${s.actionId}`, kind: g.length > 1 ? "ANY_OF" : "PREREQUISITE", group: gi })));
  }
  return {
    method: d.method,
    complete: d.method === "EXACT",
    searchSpace: { relevantActions: d.relevantCount, exactLimit: d.exactLimit, explored: d.explored, elapsedMs: d.elapsedMs },
    objective: "Maximise ready applications (weighted), then minimise known cost, unknown-cost actions, visits, number of actions; ties broken by action id.",
    plan: steps,
    readyBefore: empty.readyTargets,
    readyAfter: best.readyTargets,
    newlyReady: best.readyTargets.filter((id) => !empty.readyTargets.includes(id)),
    remaining,
    totals: {
      actions: steps.length, visits: best.visits,
      knownCostInr: best.knownCost, actionsWithUnknownCost: best.unknownCost,
      costNote: best.unknownCost ? `At least ₹${best.knownCost}; ${best.unknownCost} action(s) have unknown cost.` : `₹${best.knownCost} (from known fees/estimates only).`,
      budgetInr: d.budgetInr,
    },
    deadlineUnknown: best.deadlineUnknown,
    cycles: d.cycles,
    excludedActions: d.excluded,
    graph: { nodes, edges },
  };
}

/**
 * Baseline for comparison: each application handled independently with its own checklist —
 * the cheapest action set making THAT application ready (exact per target), with no sharing.
 * Total actions = sum over targets (shared documents are counted once per application).
 */
export function baseline(problem, options = {}) {
  const per = [];
  for (const t of problem.targets) {
    const r = optimize({ ...problem, targets: [{ ...t, conflictsWith: [] }] }, options);
    per.push({ targetId: t.id, ready: r.readyAfter.includes(t.id), actions: r.plan.map((s) => s.actionId), knownCostInr: r.totals.knownCostInr, unknownCost: r.totals.actionsWithUnknownCost, visits: r.totals.visits });
  }
  // Conflicting applications are still subject to the same exclusivity constraint.
  const targetsById = new Map(problem.targets.map((t) => [t.id, t]));
  const readyIds = per.filter((p) => p.ready).map((p) => p.targetId);
  let chosen = bestConflictFree(readyIds, targetsById).ids;
  // Same budget rule: independent checklists are funded one by one (highest weight first).
  if (options.budgetInr != null) {
    let spent = 0;
    const order = [...chosen].sort((a, b) => targetsById.get(b).weight - targetsById.get(a).weight || (a < b ? -1 : 1));
    chosen = order.filter((id) => {
      const c = per.find((p) => p.targetId === id).knownCostInr;
      if (spent + c > options.budgetInr) return false;
      spent += c;
      return true;
    });
  }
  const counted = per.filter((p) => chosen.includes(p.targetId));
  const all = counted.flatMap((p) => p.actions);
  return {
    perApplication: per,
    readyApplications: chosen,
    totalActions: all.length,
    uniqueActions: new Set(all).size,
    duplicateActions: all.length - new Set(all).size,
    knownCostInr: counted.reduce((s, p) => s + p.knownCostInr, 0),
    actionsWithUnknownCost: counted.reduce((s, p) => s + p.unknownCost, 0),
    visits: counted.reduce((s, p) => s + p.visits, 0),
    // If the citizen noticed overlaps themselves (best case for the baseline):
    uniqueKnownCostInr: [...new Set(all)].reduce((s, id) => s + (problem.actions.find((a) => a.id === id).costInr ?? 0), 0),
    uniqueVisits: [...new Set(all)].reduce((s, id) => s + (problem.actions.find((a) => a.id === id).visits ?? 1), 0),
  };
}
