// Fixed synthetic document scenario. Amounts and visits are assumptions for comparing algorithms.
import { baseline, optimize } from "../src/engine/optimizer.js";
const action = (id, provides, requires, costInr) => ({
  id,
  provides: [provides],
  requires,
  costInr,
  visits: 1,
  days: 1,
});
const problem = {
  have: [],
  actions: [
    action("identity", "id", [], 0),
    action("income", "income", [["id"]], 30),
    action("residence-a", "ra", [["id"]], 50),
    action("residence-b", "rb", [["id"]], 10),
  ],
  targets: [
    { id: "A", weight: 1, requirements: [["income"]] },
    { id: "B", weight: 1, requirements: [["income"], ["ra", "rb"]] },
    { id: "C", weight: 1, requirements: [["rb"]] },
  ],
};
const options = { today: "2026-11-28" };
const before = performance.now(),
  exact = optimize(problem, options),
  ms = performance.now() - before;
const b = baseline(problem, options);
console.log(
  JSON.stringify(
    {
      assumptions:
        "Three equally weighted applications; one visit and one day per action; no budget cap or deadline; identical evidence alternatives.",
      exact: {
        applications: exact.readyAfter,
        actions: exact.totals.actions,
        visits: exact.totals.visits,
        cost: exact.totals.knownCostInr,
        ms,
      },
      independent: {
        applications: b.readyApplications,
        actions: b.totalActions,
        visits: b.visits,
        cost: b.knownCostInr,
      },
      deduplicated: {
        applications: b.readyApplications,
        actions: b.uniqueActions,
        visits: b.uniqueVisits,
        cost: b.uniqueKnownCostInr,
      },
    },
    null,
    2,
  ),
);
