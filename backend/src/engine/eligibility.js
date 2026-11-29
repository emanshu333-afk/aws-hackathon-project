// Deterministic eligibility engine. Pure functions only: no I/O, no AI, no randomness.
//
// Rule tree:
//   { all: [node...] } | { any: [node...] } | { not: node } |
//   { id, field, op, value, label, citation?: { url, quote }, unknownWhenMissing?: true }
// ops: eq, neq, in, notIn, gte, lte, gt, lt, between ([min,max] inclusive), isTrue, isFalse,
//      includes (list field contains value), excludes (list field does not contain value),
//      exists
//
// Three-valued logic (Kleene):
//   leaf    -> PASS | FAIL | UNKNOWN (UNKNOWN when the needed fact is missing)
//   all     -> FAIL if any FAIL, else UNKNOWN if any UNKNOWN, else PASS
//   any     -> PASS if any PASS, else UNKNOWN if any UNKNOWN, else FAIL
//   not     -> swaps PASS/FAIL, keeps UNKNOWN
// Scheme   -> PASS=ELIGIBLE, FAIL=NOT_ELIGIBLE, UNKNOWN=NEEDS_MORE_INFORMATION.
// Missing information therefore never produces NOT_ELIGIBLE by itself.
import { profileClarifications, deriveFacts, fieldDef, dateTurning, FIELDS } from "./fields.js";

export const PASS = "PASS", FAIL = "FAIL", UNKNOWN = "UNKNOWN";
export const ELIGIBLE = "ELIGIBLE", NOT_ELIGIBLE = "NOT_ELIGIBLE", NEEDS_INFO = "NEEDS_MORE_INFORMATION";
const OPS = ["eq", "neq", "in", "notIn", "gte", "lte", "gt", "lt", "between", "isTrue", "isFalse", "includes", "excludes", "exists"];

/** Validate a rule tree's structure; returns list of problems (empty = valid). */
export function validateRuleTree(node, path = "rules", problems = [], ids = new Set()) {
  if (!node || typeof node !== "object") problems.push(`${path}: not an object`);
  else if (node.all || node.any) {
    const list = node.all ?? node.any;
    if (!Array.isArray(list) || !list.length) problems.push(`${path}: all/any needs a non-empty array`);
    else list.forEach((n, i) => validateRuleTree(n, `${path}.${node.all ? "all" : "any"}[${i}]`, problems, ids));
  } else if (node.not) validateRuleTree(node.not, `${path}.not`, problems, ids);
  else {
    if (!node.id) problems.push(`${path}: leaf needs id`);
    else if (ids.has(node.id)) problems.push(`${path}: duplicate id ${node.id}`);
    else ids.add(node.id);
    if (!fieldDef(node.field)) problems.push(`${path}: unknown field ${node.field}`);
    if (!OPS.includes(node.op)) problems.push(`${path}: unknown op ${node.op}`);
    if (!node.label) problems.push(`${path}: leaf needs a plain-language label`);
    if (["between"].includes(node.op) && !(Array.isArray(node.value) && node.value.length === 2))
      problems.push(`${path}: between needs [min,max]`);
    if (["in", "notIn"].includes(node.op) && !Array.isArray(node.value)) problems.push(`${path}: ${node.op} needs an array`);
  }
  return problems;
}

const missing = (v) => v === undefined || v === null || (typeof v === "number" && Number.isNaN(v));
const fmt = (field, v) => {
  if (missing(v)) return "not provided";
  if (Array.isArray(v)) return v.length ? v.join(", ") : "none";
  if (typeof v === "boolean") return v ? "yes" : "no";
  if (typeof v === "number" && /income/i.test(field)) return "₹" + v.toLocaleString("en-IN");
  return String(v);
};

function compare(op, actual, value) {
  switch (op) {
    case "eq": return actual === value;
    case "neq": return actual !== value;
    case "in": return value.includes(actual);
    case "notIn": return !value.includes(actual);
    case "gte": return actual >= value;
    case "lte": return actual <= value;
    case "gt": return actual > value;
    case "lt": return actual < value;
    case "between": return actual >= value[0] && actual <= value[1];
    case "isTrue": return actual === true;
    case "isFalse": return actual === false;
    case "includes": return Array.isArray(actual) && actual.includes(value);
    case "excludes": return Array.isArray(actual) && !actual.includes(value);
    case "exists": return true;
  }
  return false;
}

function evalLeaf(node, facts) {
  const def = fieldDef(node.field) ?? { label: node.field };
  const actual = facts[node.field];
  // List fields: an absent list means "not yet answered" -> UNKNOWN, an empty list is an answer.
  let result;
  if (missing(actual)) result = UNKNOWN;
  else result = compare(node.op, actual, node.value) ? PASS : FAIL;
  const label = node.label;
  const shown = fmt(node.field, actual);
  const reason =
    result === PASS ? `Meets requirement: ${label} (your answer: ${shown}).`
    : result === FAIL ? `Does not meet requirement: ${label} (your answer: ${shown}).`
    : `Not enough information to check: ${label}. Please answer: "${(def.question ?? def.label)}"`;
  return {
    id: node.id, field: node.field, op: node.op, value: node.value, label, result, reason,
    actual: missing(actual) ? null : actual,
    askField: def.from ?? node.field,
    correctable: Boolean(FIELDS[node.field]?.correctable),
    citation: node.citation ?? null,
  };
}

/** Evaluate any node. Returns { result, leaves } where leaves are flattened leaf results. */
export function evaluateNode(node, facts, leaves = []) {
  if (node.all || node.any) {
    const results = (node.all ?? node.any).map((n) => evaluateNode(n, facts, leaves).result);
    let result;
    if (node.all) result = results.includes(FAIL) ? FAIL : results.includes(UNKNOWN) ? UNKNOWN : PASS;
    else result = results.includes(PASS) ? PASS : results.includes(UNKNOWN) ? UNKNOWN : FAIL;
    return { result, leaves };
  }
  if (node.not) {
    const sub = [];
    const r = evaluateNode(node.not, facts, sub).result;
    // Leaves under NOT keep their own result; the group result is inverted.
    for (const l of sub) leaves.push({ ...l, negated: true });
    return { result: r === PASS ? FAIL : r === FAIL ? PASS : UNKNOWN, leaves };
  }
  const leaf = evalLeaf(node, facts);
  leaves.push(leaf);
  return { result: leaf.result, leaves };
}

/** Which leaves actually decide the outcome (the ones a citizen should be told about). */
function decisive(node, facts) {
  if (node.all || node.any) {
    const kids = (node.all ?? node.any).map((n) => ({ n, r: evaluateNode(n, facts).result }));
    const { result } = evaluateNode(node, facts);
    if (node.all && result === FAIL) return kids.filter((k) => k.r === FAIL).flatMap((k) => decisive(k.n, facts));
    if (node.all && result === UNKNOWN) return kids.filter((k) => k.r === UNKNOWN).flatMap((k) => decisive(k.n, facts));
    if (node.any && result !== PASS) return kids.flatMap((k) => decisive(k.n, facts));
    return [];
  }
  if (node.not) {
    const { result } = evaluateNode(node, facts);
    if (result === PASS) return [];
    const inv = { [PASS]: FAIL, [FAIL]: PASS, [UNKNOWN]: UNKNOWN };
    return evaluateNode(node.not, facts)
      .leaves.map((l) => ({
        ...l,
        negated: true,
        result: inv[l.result],
        reason: l.result === PASS ? `Excluded: ${l.label} applies to you.` : l.reason,
      }))
      .filter((l) => l.result !== PASS);
  }
  const leaf = evalLeaf(node, facts);
  return leaf.result === PASS ? [] : [leaf];
}

/** Document readiness is separate from policy eligibility. */
export function documentReadiness(documents = [], held = []) {
  const have = new Set(held ?? []);
  const items = documents.map((d) => {
    const options = [d.docType, ...(d.alternatives ?? [])];
    const satisfiedBy = options.find((o) => have.has(o)) ?? null;
    return { ...d, satisfiedBy, status: satisfiedBy ? "AVAILABLE" : d.required === false ? "OPTIONAL_MISSING" : "MISSING" };
  });
  const missingRequired = items.filter((i) => i.status === "MISSING");
  return {
    status: !documents.length || held == null ? "UNKNOWN" : missingRequired.length ? "MISSING_DOCUMENTS" : "READY",
    requirementsKnown: documents.length > 0,
    note: documents.length ? "Availability is based on your declared or confirmed documents. The issuing office verifies proof." : "FairShare has no verified document checklist for this scheme. Confirm requirements with the official office or lender.",
    items,
    missing: missingRequired.map((i) => ({ docType: i.docType, alternatives: i.alternatives ?? [] })),
  };
}

/** When does a failing minimum-age rule start passing? (for "you will become eligible on...") */
function ageUnlockDate(leaf, profile) {
  if (leaf.field !== "age" || !profile.dateOfBirth || leaf.result !== FAIL) return null;
  const min = leaf.op === "gte" ? leaf.value : leaf.op === "gt" ? leaf.value + 1 : leaf.op === "between" ? leaf.value[0] : null;
  if (min === null || leaf.actual >= min) return null;
  return dateTurning(profile.dateOfBirth, min);
}

/**
 * Evaluate one scheme rule version for a profile.
 * @param version { rules, documents, deadline?, applicationOpen? }
 */
export function evaluateScheme(scheme, version, profile, { now = new Date() } = {}) {
  const facts = deriveFacts(profile ?? {}, now);
  const { result, leaves } = evaluateNode(version.rules, facts);
  const status = result === PASS ? ELIGIBLE : result === FAIL ? NOT_ELIGIBLE : NEEDS_INFO;
  const blocking = decisive(version.rules, facts);
  const failed = blocking.filter((l) => l.result === FAIL);
  const unknown = blocking.filter((l) => l.result === UNKNOWN);
  const window = version.assurance?.applicationWindow;
  const citedEnd = window?.citation?.quote && window.citation.url && ["OPEN", "CLOSED"].includes(window.status) ? window.until : null;
  const deadline = version.deadline ?? citedEnd ?? scheme.deadline ?? null;
  const closed = scheme.status === "CLOSED" || window?.status === "CLOSED" || (deadline && facts.today > String(deadline).slice(0,10));
  const windowStatus = closed ? "CLOSED" : window?.status === "OPEN" && window.citation?.quote ? "OPEN" : "UNKNOWN";
  const windowOpen = windowStatus === "UNKNOWN" ? null : windowStatus === "OPEN";
  // Only promise a future date if re-evaluating ALL rules on that date really gives ELIGIBLE.
  const unlocks = failed.map((l) => ageUnlockDate(l, facts)).filter(Boolean);
  if (status === NOT_ELIGIBLE && unlocks.length && failed.length === unlocks.length) {
    const on = unlocks.sort().at(-1);
    const later = deriveFacts(profile ?? {}, new Date(`${on}T12:00:00+05:30`));
    if (evaluateNode(version.rules, later).result !== PASS) unlocks.length = 0;
  }
  return {
    clarifications:profileClarifications(profile),
    schemeId: scheme.id,
    ruleVersionId: version.id ?? null,
    status,
    rules: leaves,
    failed,
    missingInformation: [...new Map(unknown.map((l) => [l.askField, { field: l.askField, question: (fieldDef(l.askField)?.question ?? l.label), neededFor: l.label }])).values()],
    correctableBlockers: failed.filter((l) => l.correctable && !l.negated),
    // Only an age minimum can become true with time alone; all other failures need real change.
    becomesEligibleOn: status === NOT_ELIGIBLE && failed.length === unlocks.length && unlocks.length ? unlocks.sort().at(-1) : null,
    documentReadiness: documentReadiness(version.documents ?? [], profile?.documents),
    application: { windowOpen, deadline, windowStatus },
    // ELIGIBLE on a PARTIAL rule set means "no modelled rule fails" — not a confident result.
    assurance: {
      completeness: version.assurance?.completeness ?? "PARTIAL",
      knownGaps: version.assurance?.knownGaps ?? [],
      humanVerified: Boolean(version.humanVerified),
      confidence: result === PASS ? ((version.assurance?.completeness ?? "PARTIAL") === "COMPLETE" ? "MODELLED_RULES_ALL_PASS" : "LIKELY_REMAINING_CONDITIONS_UNMODELLED") : null,
    },
    disclaimer: "Policy eligibility based on official rules only. Final approval is decided by the implementing government authority after verification.",
  };
}

/**
 * Hypothetical ("what if") evaluation. Only correctable facts may be changed, so the engine can
 * never suggest misrepresenting age, income, category, etc.
 */
export function simulate(scheme, version, profile, changes, opts) {
  const illegal = Object.keys(changes).filter((k) => !FIELDS[k]?.correctable);
  if (illegal.length) {
    const e = new Error("Only facts a citizen can legitimately change may be simulated: " + illegal.join(", "));
    e.code = "NOT_CORRECTABLE";
    e.fields = illegal;
    throw e;
  }
  const merged = { ...profile };
  for (const [k, v] of Object.entries(changes)) {
    if (Array.isArray(v) && Array.isArray(profile?.[k])) merged[k] = [...new Set([...profile[k], ...v])];
    else merged[k] = v;
  }
  const actual = evaluateScheme(scheme, version, profile, opts);
  const hypothetical = evaluateScheme(scheme, version, merged, opts);
  return { hypothetical: true, changes, actualStatus: actual.status, hypotheticalStatus: hypothetical.status, actual, result: hypothetical };
}
