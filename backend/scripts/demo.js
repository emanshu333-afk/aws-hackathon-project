// Repeatable hackathon demo against a running server. All people are SYNTHETIC.
//   node scripts/demo.js [baseUrl]            (default http://127.0.0.1:5000)
// Optional admin steps (time travel, review queue): set DEMO_ADMIN_EMAIL / DEMO_ADMIN_PASSWORD
// for an admin created with `scripts/ops.js create-admin`.
// Every result is labelled LIVE (fresh external call), CACHED, ENGINE (deterministic, no AI)
// or FALLBACK (AI unavailable -> verified results shown directly).
const BASE = (process.argv[2] ?? "http://127.0.0.1:5000").replace(/\/$/, "") + "/api/v1";
const H = { "content-type": "application/json", "x-requested-with": "tech4society" };
const c = { b: (s) => `\x1b[1m${s}\x1b[0m`, g: (s) => `\x1b[32m${s}\x1b[0m`, y: (s) => `\x1b[33m${s}\x1b[0m`, c: (s) => `\x1b[36m${s}\x1b[0m`, d: (s) => `\x1b[2m${s}\x1b[0m` };
let step = 0;
const title = (t) => console.log(`\n${c.b(`━━ ${++step}. ${t}`)}`);
const tagged = (label, text) => console.log(`  ${label === "LIVE" ? c.g("[LIVE]") : label === "FALLBACK" ? c.y("[FALLBACK]") : label === "CACHED" ? c.c("[CACHED]") : c.c(`[${label}]`)} ${text}`);

async function call(method, path, body, token) {
  const r = await fetch(BASE + path, { method, headers: { ...H, ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(`${method} ${path} -> ${r.status} ${json.code ?? ""} ${json.message ?? ""}`), { status: r.status, json });
  return json.data;
}
const register = async (name) => (await call("POST", "/auth/register", { name: `${name} (synthetic demo)`, email: `demo-${name.toLowerCase()}-${Date.now()}@example.test`, password: "demo-password-12345" })).accessToken;
const iso = (d) => d.toISOString().slice(0, 10);
const yearsAgo = (y, plusDays = 0) => { const d = new Date(); d.setUTCFullYear(d.getUTCFullYear() - y); d.setUTCDate(d.getUTCDate() + plusDays); return iso(d); };

const meta = await call("GET", "/meta");
console.log(c.b("Fairshare — Intelligent Government Scheme Discovery (demo)"));
console.log(c.d(`Server ${BASE} | AI: ${meta.integrations.ai ? "enabled" : "OFF (offline mode)"} | data.gov.in: ${meta.integrations.governmentData ? "enabled" : "off"} | translation: ${meta.integrations.translation.filter((p) => p.available).map((p) => p.name).join(", ") || "none"}`));
const schemes = await call("GET", "/schemes");
console.log(c.d(`${schemes.total} reviewed, source-backed schemes active.`));

// 1. Registration
title("Citizen registration (Sita, 31, rural Uttar Pradesh)");
const sita = await register("Sita");
tagged("ENGINE", "Account created; access token issued.");

// 2. Guided onboarding
title("Guided onboarding tour in Hindi");
const tour = await call("GET", "/me/onboarding?lang=hi", null, sita);
tagged("ENGINE", `${tour.steps.length} local steps (${tour.reviewStatus}). First: "${tour.steps[0].text}"`);

// 3. Personalised discovery
title("Profile answers → personalised scheme discovery");
await call("PATCH", "/me/profile", { facts: { dateOfBirth: yearsAgo(31), gender: "female", state: "UP", areaType: "rural", socialCategory: "sc", maritalStatus: "married", annualFamilyIncome: 90000, hasBankAccount: false, householdHasLpgConnection: false, documents: ["aadhaar"] }, language: "hi" }, sita);
let dash = await call("GET", "/me/dashboard", null, sita);
tagged("ENGINE", `Eligible now: ${dash.eligible.map((e) => e.name.replace(/\s*\(.*\)/, "")).join(", ")}`);
tagged("ENGINE", `Need more information: ${dash.needsMoreInformation.length} schemes | Correctable blockers: ${dash.correctableBlockers.map((e) => e.id).join(", ")}`);
console.log(c.d(`  ${dash.eligible[0]?.relevance.note}`));

// 4. Source-backed explanation
title("Why is Sita eligible for Ujjwala? (every rule cites the official page)");
const why = await call("GET", "/me/eligibility/pmuy", null, sita);
for (const r of why.rules.filter((l) => l.result !== "UNKNOWN").slice(0, 4)) tagged("ENGINE", `${r.result}  ${r.label}\n         ${c.d(`“${r.citation.quote.slice(0, 80)}” — ${r.citation.url}`)}`);
console.log(c.d(`  Last verified: ${String(why.scheme.lastVerifiedAt).slice(0, 10)} | ${why.disclaimer}`));

// 5. Missing documents
title("Missing document detection with alternatives");
const checklist = await call("GET", "/me/documents/checklist", null, sita);
for (const d of checklist.checklist.filter((x) => x.status === "MISSING").slice(0, 3)) tagged("ENGINE", `${d.name} — needed for ${d.neededFor.map((n) => n.schemeId).join(", ")}${d.alternatives.length ? ` (alternatives: ${d.alternatives.join(", ")})` : ""}`);

// 6 + 7. Shared blocker and resolution plan
title("Shared blocker + step-by-step resolution plan");
const barriers = await call("GET", "/me/barriers", null, sita);
const top = barriers.sharedBlockers[0] ?? barriers.actionPlan[0];
tagged("ENGINE", `#1 "${top.label}" blocks ${top.affects.map((a) => a.schemeId).join(", ")}`);
if (top.resolution) {
  console.log(`  ${top.resolution.title}${top.resolution.viaScheme ? ` (via ${top.resolution.viaScheme.name})` : ""}:`);
  top.resolution.steps.forEach((s, i) => console.log(`    ${i + 1}. ${s}`));
  if (top.resolution.citation) console.log(c.d(`    Source: “${top.resolution.citation.quote.slice(0, 90)}” — ${top.resolution.citation.url}`));
}

// 8. Hypothetical simulation
title("Hypothetical simulation (clearly labelled, only legitimate changes)");
tagged("ENGINE", `${top.hypothetical.label}: would become eligible for ${top.hypothetical.wouldBecomeEligible.join(", ") || "—"}`);
try {
  await call("POST", "/me/eligibility/pmmvy/simulate", { changes: { annualFamilyIncome: 1000 } }, sita);
} catch (e) {
  tagged("ENGINE", `Trying to "simulate" a lower income is refused: ${e.json?.code} — never misstate facts to qualify.`);
}

// 12. Newly unlocked (do it now: Sita opens a Jan Dhan account)
title("Sita opens a bank account → newly unlocked schemes popup");
const fixed = await call("PATCH", "/me/profile", { facts: { hasBankAccount: true, documents: ["aadhaar", "bank_account_details"] } }, sita);
tagged("ENGINE", `Popup: ${fixed.popup} — ${fixed.newlyEligible.map((n) => n.name).join(" | ")}`);

// 9. Compatibility
title("Which benefits can be combined? (only cited rules count)");
const compat = await call("GET", "/me/compatibility?schemes=pmjdy,pmsby,pmjjby,apy", null, sita);
for (const p of compat.pairs.slice(0, 4)) tagged("ENGINE", `${p.schemes.join(" + ")}: ${p.status}${p.citations[0] ? c.d(` — “${p.citations[0].quote.slice(0, 60)}…”`) : ""}`);
const arjun = await register("Arjun");
await call("PATCH", "/me/profile", { facts: { dateOfBirth: yearsAgo(38), gender: "male", engagedInTraditionalTrade: true, occupation: "artisan_craftsperson", hadPmegpLoanLast5Years: false, hadMudraOrSvanidhiLoanLast5Years: true, mudraOrSvanidhiLoanFullyRepaid: true, familyMemberRegisteredVishwakarma: false, isGovtEmployeeFamily: false, plansMicroEnterprise: true } }, arjun);
const ac = await call("GET", "/me/compatibility?schemes=pm_vishwakarma,pmmy", null, arjun);
tagged("ENGINE", `Arjun (carpenter, repaid MUDRA loan): PM Vishwakarma + MUDRA = ${ac.pairs[0].status} — ${ac.pairs[0].reason}`);

// 10. Multilingual chatbot
title("Multilingual assistant (Hindi), grounded in official citations");
const t0 = Date.now();
const chat = await call("POST", "/me/assistant/chat", { message: "उज्ज्वला योजना के लिए कैसे आवेदन करें और कौन से दस्तावेज़ चाहिए?", language: "hi" }, sita);
tagged(chat.mode === "ai" ? (chat.timings?.model === "cache" ? "CACHED" : "LIVE") : chat.mode === "verified_template" ? "ENGINE" : "FALLBACK", `(${((Date.now() - t0) / 1000).toFixed(1)}s, ${chat.citations.length} citations, grounded=${chat.grounded})`);
console.log("  " + chat.answer.split("\n").slice(0, 8).join("\n  "));
if (chat.citations[0]) console.log(c.d(`  [${chat.citations[0].n}] ${chat.citations[0].url}`));

// 11. Official source verification
title("Official source freshness check (re-fetches the live government page)");
const fresh = await call("POST", "/schemes/pmjjby/freshness");
tagged(fresh.dataOrigin === "LIVE" ? "LIVE" : "CACHED", `${fresh.status}: ${fresh.message}`);
console.log(c.d(`  Source: ${fresh.sourceUrl} | last verified ${String(fresh.lastVerifiedAt).slice(0, 10)}`));

// Anonymous check for someone else
title("Checking for someone else (nothing stored, ineligible schemes hidden)");
const anon = await call("POST", "/eligibility/check", { facts: { dateOfBirth: yearsAgo(66), isBpl: true, gender: "female", maritalStatus: "widowed" } });
tagged("ENGINE", `Grandmother (66, widow, BPL): eligible for ${anon.eligible.map((e) => e.name.replace(/\s*\(.*\)/, "")).join(", ")}; ${anon.notEligibleCount} non-matching schemes not shown; stored=${anon.stored}`);

// Turning 18 (coming soon + optional admin time travel)
title("Ramesh turns 18 tomorrow → 'coming soon' and unlock notification");
const ramesh = await register("Ramesh");
await call("PATCH", "/me/profile", { facts: { dateOfBirth: yearsAgo(18, 1), hasBankAccount: true, documents: ["bank_account_details"] } }, ramesh);
const rd = await call("GET", "/me/dashboard", null, ramesh);
tagged("ENGINE", `Coming soon: ${rd.comingSoon.map((e) => `${e.id} on ${e.becomesEligibleOn}`).join(", ")}`);
if (process.env.DEMO_ADMIN_EMAIL && process.env.DEMO_ADMIN_PASSWORD) {
  const admin = (await call("POST", "/auth/login", { email: process.env.DEMO_ADMIN_EMAIL, password: process.env.DEMO_ADMIN_PASSWORD })).accessToken;
  const tomorrow = iso(new Date(Date.now() + 864e5));
  const re = await call("POST", "/admin/reevaluate", { asOf: tomorrow }, admin);
  tagged("ENGINE", `Daily re-evaluation as of ${tomorrow} (demo time travel): ${re.notified} new notifications`);
  const pop = await call("GET", "/me/notifications/popup", null, ramesh);
  tagged("ENGINE", `Ramesh's popup: ${pop.items.map((i) => i.title).join(" | ")}`);
  const queue = await call("GET", "/admin/review-queue", null, admin);
  title("Admin review queue (AI never publishes rules on its own)");
  for (const q of queue) tagged("ENGINE", `${q.schemeId} v${q.version} [${q.origin}] confidence ${q.confidence ?? "-"} — ${q.reviewNotes}`);
} else console.log(c.d("  (Set DEMO_ADMIN_EMAIL/DEMO_ADMIN_PASSWORD to also show time travel and the admin review queue.)"));

console.log(`\n${c.g("Demo complete.")} ${c.d("All citizens above are synthetic.")}`);
