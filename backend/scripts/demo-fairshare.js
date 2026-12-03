// End-to-end FairShare demo (11 steps). SYNTHETIC citizens only; no real payments; no government
// applications are submitted. Boots the app in-process against the database in .env.
//   node --env-file=.env scripts/demo-fairshare.js            (simulated AI transport, offline)
//   node --env-file=.env scripts/demo-fairshare.js --real-ai  (uses GEMINI_API_KEY if configured)
// The simulated transport is labelled [SIMULATED AI] everywhere: it returns the first official
// passage it is given, exactly like a well-behaved model, so quota and billing can be shown offline.
import { randomUUID } from "node:crypto";
import { settings } from "../src/config.js";
import { connect } from "../src/database.js";
import { createApp } from "../src/app.js";
import { makeAi } from "../src/lib/ai.js";

const realAi = process.argv.includes("--real-ai");
const base = settings();
const config = { ...base, NODE_ENV: "development", AI_ENABLED: true, GEMINI_API_KEY: realAi ? base.GEMINI_API_KEY : "simulated", PAYMENTS_PROVIDER: "sandbox", INGEST_ENABLED: false };
const simulated = async (url, init) => {
  const text = JSON.parse(init.body).contents[0].parts[0].text;
  const sources = JSON.parse(text.split("\n")[1]);
  return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ answer: sources[0].quote, citations: [sources[0].n] }) }] } }], usageMetadata: { promptTokenCount: 420, candidatesTokenCount: 55 } }) };
};
const db = connect(config.DATABASE_URL);
const app = createApp(db, config, realAi ? {} : { ai: makeAi(config, { fetchImpl: simulated }) });
const { store, notifications } = app.locals.services;
await store.seedCurated();
const server = app.listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const BASE = `http://127.0.0.1:${server.address().port}/api/v1`;

const c = { b: (s) => `\x1b[1m${s}\x1b[0m`, g: (s) => `\x1b[32m${s}\x1b[0m`, y: (s) => `\x1b[33m${s}\x1b[0m`, d: (s) => `\x1b[2m${s}\x1b[0m`, m: (s) => `\x1b[35m${s}\x1b[0m` };
let step = 0;
const title = (t) => console.log(`\n${c.b(`━━ ${++step}. ${t}`)}`);
const line = (label, text) => console.log(`  ${label === "SIMULATED AI" ? c.m(`[${label}]`) : label === "SANDBOX" ? c.y(`[${label}]`) : c.g(`[${label}]`)} ${text}`);
const emails = [];
async function call(method, path, body, token, extra = {}) {
  const t0 = performance.now();
  const r = await fetch(BASE + path, { method, headers: { "content-type": "application/json", "x-requested-with": "tech4society", ...(token ? { authorization: `Bearer ${token}` } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined });
  const json = await r.json().catch(() => ({}));
  const ms = Math.round(performance.now() - t0);
  if (!r.ok) return { error: json, status: r.status, ms };
  return { data: json.data, status: r.status, ms };
}
const yearsAgo = (y) => `${new Date().getUTCFullYear() - y}-03-10`;
const short = (n) => n.replace(/\s*\(.*\)$/, "");

try {
  console.log(c.b("FairShare — end-to-end backend demo"));
  console.log(c.d(`AI provider: ${realAi ? "REAL (Gemini, if configured)" : "SIMULATED (no external call)"} | payments: SANDBOX (no real money) | all citizens synthetic`));

  // 1. Profile
  title("Sita (31, rural Uttar Pradesh, SC household) creates an account and profile");
  const email = `demo-sita-${randomUUID().slice(0, 8)}@example.test`;
  emails.push(email);
  const reg = await call("POST", "/auth/register", { name: "Sita (synthetic)", email, password: "demo-password-12345" });
  const sita = reg.data.accessToken;
  const prof = await call("PATCH", "/me/profile", { facts: { dateOfBirth: yearsAgo(31), gender: "female", state: "UP", areaType: "rural", socialCategory: "sc", isBpl: true, maritalStatus: "married", annualFamilyIncome: 90000, hasBankAccount: false, householdHasLpgConnection: false, documents: ["aadhaar"] } }, sita);
  line("ENGINE", `Profile saved and encrypted (AES-256-GCM) in ${prof.ms} ms.`);

  // 2. Discovery
  title("FairShare identifies applicable schemes");
  const dash = (await call("GET", "/me/dashboard", null, sita)).data;
  line("ENGINE", `Confirmed: ${dash.eligible.map((e) => short(e.name)).join(", ") || "—"}`);
  line("ENGINE", `Eligible, some conditions not modelled (confirm with office): ${dash.eligibleToConfirm.map((e) => short(e.name)).join(", ") || "—"}`);
  line("ENGINE", `Need more information: ${dash.needsMoreInformation.length} schemes. ${dash.disclaimer}`);

  // 3. Reasons and uncertainty
  title("Eligibility reasons and uncertainties (every rule cites an official sentence)");
  const why = (await call("GET", "/me/eligibility/pmuy", null, sita)).data;
  for (const r of why.rules.slice(0, 3)) line("ENGINE", `${r.result.padEnd(7)} ${r.label}\n           ${c.d(`“${r.citation?.quote?.slice(0, 70)}…”`)}`);
  line("ENGINE", `Application window: ${why.application.windowStatus} — ${why.application.windowStatus === "UNKNOWN" ? "no verified statement that applications are open, so FairShare does not claim they are." : ""}`);

  // 4. Scam check
  title("A suspicious WhatsApp forward is checked (offline, nothing stored)");
  const scam = (await call("POST", "/tools/scam-check", { message: "PM Ujjwala: pay Rs 500 registration fee and send the OTP to 98765 43210 at http://pmuy-gov.in.claim.xyz today to get free gas + Rs 50,000" })).data;
  line("ENGINE", `Result: ${scam.result} | scheme: ${scam.schemeMatch} | risks: ${scam.riskIndicators.join(", ")} | link: ${scam.links.map((l) => l.reasons.join("+")).join(", ")}`);
  line("ENGINE", `Advice: ${scam.safeActions.join(" ")} | message stored: ${scam.stored}`);

  // 5. Conflict (household)
  title("Sita adds her sister (with consent), who already has an Ujjwala LPG connection");
  await call("POST", "/me/family", { relationship: "SIBLING", displayName: "Sister", facts: { dateOfBirth: yearsAgo(28), gender: "female" }, enrolments: [{ schemeId: "pmuy", status: "ENROLLED" }], consent: { memberConsented: true } }, sita);
  const conflicts = (await call("GET", "/me/conflicts", null, sita)).data;
  for (const k of conflicts.enrolmentConflicts) line("ENGINE", `${k.status}: ${short(k.schemeName)} — ${k.explanation}\n           ${c.d(`Official rule: “${k.restriction.citation.quote.slice(0, 80)}”`)}\n           ${c.d(k.withdrawalAdvice)}`);
  line("ENGINE", `Documented-compatible pairs: ${conflicts.summary.documentedCompatiblePairs}; unknown (no official statement): ${conflicts.summary.unknownPairs}`);

  // 6. Document plan
  title("Document plan: fewest visits and lowest cost across all applications");
  const plan = (await call("GET", "/me/pathfinder", null, sita)).data;
  line("ENGINE", `Plan: ${JSON.stringify(plan.recommended?.totals ?? plan.totals ?? {}).slice(0, 160)}`);

  // 7. Portfolio (free view)
  title("Benefit portfolio on FairShare Free");
  const pf = (await call("GET", "/me/portfolio", null, sita)).data;
  line("ENGINE", `${pf.entries.length} schemes tracked; optimizer: ${pf.recommendation.locked ? "locked (Plus)" : "available"}; conflicts and next steps stay free.`);
  for (const e of pf.entries.slice(0, 4)) line("ENGINE", `${short(e.name)}: ${e.benefitStatus}, benefit type ${e.benefit.kind}; next: ${e.nextActions[0]?.text ?? "—"}`);

  // 8. Notifications
  title("Sita opens a bank account → genuine newly-eligible notifications");
  const opened = (await call("PATCH", "/me/profile", { facts: { hasBankAccount: true, documents: ["aadhaar", "bank_account_details"] } }, sita)).data;
  line("ENGINE", `Popup: ${opened.popup} — newly eligible: ${opened.newlyEligible.map((n) => short(n.name)).join(", ")}`);
  await notifications.runReminders();
  const notes = (await call("GET", "/me/notifications", null, sita)).data;
  line("ENGINE", `${notes.length} notification(s): ${notes.map((n) => n.title).join(" | ") || "none yet (no verified deadlines in the catalogue)"}`);

  // 9. Free AI quota
  title("Sita asks open questions until the free AI quota is used");
  for (const q of ["Tell me about PMSBY", "Tell me about PMJJBY", "Tell me about Atal Pension", "Tell me about Jan Dhan", "Tell me about Mudra", "Tell me about Stand up India"]) {
    const r = await call("POST", "/me/assistant/chat", { message: q, language: "en" }, sita);
    const d = r.data;
    line(d.mode === "ai" ? (realAi ? "AI" : "SIMULATED AI") : "ENGINE", `"${q}" → ${d.mode}${d.quota ? ` (AI used ${d.quota.used}/${d.quota.limit})` : ""} in ${r.ms} ms${d.mode === "verified_template_plan_limit" ? `\n           ${c.d(d.note)}` : ""}`);
  }

  // 10. Sandbox upgrade
  title("Sita upgrades to FairShare Plus (SANDBOX — no real money)");
  const co = (await call("POST", "/me/billing/checkout", { planId: "plus", idempotencyKey: `demo-${randomUUID()}` }, sita)).data;
  line("SANDBOX", `Order ${co.order.id.slice(0, 8)}… ₹${co.order.amountInr} ${co.order.status}. ${co.governmentFeesNote}`);
  line("SANDBOX", `Plan before webhook: ${(await call("GET", "/me/billing", null, sita)).data.planId} (a pending order activates nothing)`);
  const done = (await call("POST", `/me/billing/sandbox/orders/${co.order.id}/complete`, { outcome: "success" }, sita)).data;
  line("SANDBOX", `Signed webhook processed: ${done.result}, Plus until ${String(done.periodEnd).slice(0, 10)}`);

  // 11. Premium entitlements
  title("Plus entitlements are enforced by the backend");
  const after = await call("POST", "/me/assistant/chat", { message: "Tell me about Stand up India", language: "en" }, sita);
  line(after.data.mode === "ai" ? (realAi ? "AI" : "SIMULATED AI") : "ENGINE", `AI limit now ${after.data.quota?.limit} per day (used ${after.data.quota?.used}).`);
  const pf2 = (await call("GET", "/me/portfolio", null, sita)).data;
  line("ENGINE", `Optimizer (${pf2.recommendation.method}): recommends ${pf2.recommendation.selected.map((id) => id).join(", ")}; excluded ${pf2.recommendation.excluded.map((e) => `${e.schemeId} (${e.reason})`).join(", ") || "none"}`);
  const hh = (await call("GET", "/me/household/plan", null, sita)).data;
  line("ENGINE", `Household plan: ${hh.people.length} people, each planned separately. ${hh.note}`);
  const fam = (await call("GET", "/me/family", null, sita)).data;
  line("ENGINE", `Family member limit: ${fam.limit}`);
  console.log(`\n${c.g("Demo complete.")} ${c.d("Synthetic data removed below. No real payment, government application or external AI call was made" + (realAi ? " (except Gemini if configured)." : "."))}`);
} finally {
  await db.user.deleteMany({ where: { email: { in: emails } } });
  server.close();
  await db.$disconnect();
}
