// FairShare System Lab client. No framework, no build step.
// Security: server data is only ever inserted with textContent (via h()), never innerHTML.
const API = "/api/v1";
const state = { admin: null, citizen: null, scenarios: [], results: new Map(), interval: "monthly", billing: null, plans: null };

// ---------------------------------------------------------------- helpers
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}
const $ = (s) => document.querySelector(s);
const fill = (el, ...kids) => { el.replaceChildren(...kids.flat().filter((k) => k != null && k !== false)); };
const inr = (n) => `₹${Number(n).toLocaleString("en-IN")}`;
const range = (t) => (t.minInr === t.maxInr ? inr(t.minInr) : `${inr(t.minInr)}–${inr(t.maxInr)}`);
const key = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random()).replace(/[^A-Za-z0-9-]/g, "");

async function call(method, path, { body, token, headers = {}, raw = false } = {}) {
  const r = await fetch(API + path, { method, headers: { "content-type": "application/json", "x-requested-with": "tech4society", ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (raw) return r;
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(json.message ?? `HTTP ${r.status}`), { status: r.status, code: json.code });
  return json.data;
}
const admin = (m, p, o = {}) => call(m, p, { ...o, token: state.admin });
async function citizen(m, p, o = {}) {
  if (!state.citizen) state.citizen = (await admin("POST", "/lab/session")).accessToken;
  try {
    return await call(m, p, { ...o, token: state.citizen });
  } catch (e) {
    if (e.status !== 401) throw e;
    state.citizen = (await admin("POST", "/lab/session")).accessToken; // access tokens are short-lived
    return call(m, p, { ...o, token: state.citizen });
  }
}
const busy = async (btn, fn) => { btn.disabled = true; try { await fn(); } catch (e) { alert(`${e.code ?? "Error"}: ${e.message}`); } finally { btn.disabled = false; } };
const errorBox = (e) => h("p", { class: "error" }, `${e.code ?? "Error"}: ${e.message}`);

// ---------------------------------------------------------------- login & tabs
$("#login-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  try {
    state.admin = (await call("POST", "/auth/login", { body: { email: f.get("email"), password: f.get("password") } })).accessToken;
    state.scenarios = (await admin("GET", "/lab/scenarios")).scenarios;
    $("#login").hidden = true;
    $("#app").hidden = false;
    renderLab();
  } catch (e) {
    $("#login-error").textContent = e.status === 403 ? "This account is not an administrator." : e.status === 404 ? "The System Lab is not enabled on this server." : e.message;
  }
});
for (const tab of document.querySelectorAll("[data-tab]"))
  tab.addEventListener("click", () => {
    for (const t of document.querySelectorAll("[data-tab]")) t.setAttribute("aria-selected", String(t === tab));
    for (const p of document.querySelectorAll("[data-panel]")) p.hidden = p.dataset.panel !== tab.dataset.tab;
    if (tab.dataset.tab === "citizen") loadCitizen();
    if (tab.dataset.tab === "pricing") loadPricing();
  });

// ---------------------------------------------------------------- System Lab
const ORDER = ["AI Intelligence", "Reliability and Failure Handling", "Scam Detection", "Eligibility and Conflicts", "Document Optimization", "Benefit Optimization", "Monetization", "Security and Encryption", "Notifications"];
function renderLab() {
  const cats = [...new Set(state.scenarios.map((s) => s.category))].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  fill($("#categories"), cats.map((c) => h("section", { class: "category" }, h("h2", {}, c), h("div", { class: "scenarios" }, state.scenarios.filter((s) => s.category === c).map(card)))));
  renderSummary();
}
function card(s) {
  const r = state.results.get(s.id);
  const status = r?.status ?? (state.running === s.id ? "RUNNING" : "IDLE");
  const btn = h("button", { class: "primary", onclick: (e) => busy(e.target, () => runOne(s.id)) }, r ? "Run again" : "Run test");
  return h("article", { class: "card scenario", id: `sc-${s.id}` },
    h("header", {}, h("h3", {}, s.name), h("span", { class: `status ${status}` }, status)),
    h("p", { class: "muted small" }, s.explain.what),
    h("dl", { class: "kv" },
      h("dt", {}, "Expected"), h("dd", {}, s.expected),
      h("dt", {}, "Actual"), h("dd", {}, r ? r.actual : "—"),
      h("dt", {}, "Time"), h("dd", {}, r ? `${r.ms} ms` : "—")),
    h("p", { class: "sim" }, `Simulated input: ${s.simulated}`),
    r && r.checks.length ? h("ul", { class: "checks", "aria-label": "Checks" }, r.checks.map((c) => h("li", { class: c.pass ? "" : "no" }, c.name))) : null,
    r?.details?.graph ? graph(r.details.graph) : null,
    h("div", { class: "row" }, btn),
    h("details", {}, h("summary", {}, "Explain (what · why · how · technology · result · limitation)"),
      h("dl", { class: "explain" },
        h("dt", {}, "WHAT"), h("dd", {}, s.explain.what), h("dt", {}, "WHY"), h("dd", {}, s.explain.why), h("dt", {}, "HOW"), h("dd", {}, s.explain.how),
        h("dt", {}, "TECHNOLOGY"), h("dd", {}, s.explain.technology), h("dt", {}, "RESULT"), h("dd", {}, r ? `${r.status}: ${r.actual}` : "Run the test to see the actual result."),
        h("dt", {}, "LIMITATION"), h("dd", {}, s.explain.limitation))),
    r ? h("details", {}, h("summary", {}, "Technical details (sanitized backend response)"), h("pre", {}, JSON.stringify(r.details, null, 2))) : null);
}
async function runOne(id) {
  state.running = id;
  replaceCard(id);
  try {
    state.results.set(id, await admin("POST", `/lab/scenarios/${encodeURIComponent(id)}/run`));
  } finally {
    state.running = null;
    replaceCard(id);
    renderSummary();
  }
}
function replaceCard(id) {
  const s = state.scenarios.find((x) => x.id === id);
  document.getElementById(`sc-${id}`)?.replaceWith(card(s));
}
function renderSummary(extra) {
  const rs = [...state.results.values()];
  if (!rs.length) return fill($("#summary"), extra ?? `${state.scenarios.length} scenarios ready.`);
  const n = (st) => rs.filter((r) => r.status === st).length;
  const total = state.scenarios.length;
  fill($("#summary"), `${n("PASS")} pass · ${n("FAIL")} fail · ${n("BLOCKED")} blocked · ${total - rs.length} not run · ${rs.reduce((a, r) => a + r.ms, 0)} ms`,
    h("div", { class: "bar", role: "img", "aria-label": "Results bar" }, h("i", { class: "p", style: `width:${(100 * n("PASS")) / total}%` }), h("i", { class: "f", style: `width:${(100 * n("FAIL")) / total}%` }), h("i", { class: "b", style: `width:${(100 * n("BLOCKED")) / total}%` })));
}
$("#run-all").addEventListener("click", (e) => busy(e.target, async () => {
  fill($("#summary"), `Running ${state.scenarios.length} scenarios against the backend…`);
  const out = await admin("POST", "/lab/run-all");
  for (const r of out.results) state.results.set(r.id, r);
  renderLab();
}));
$("#reset").addEventListener("click", (e) => busy(e.target, async () => {
  await admin("POST", "/lab/reset");
  state.results.clear();
  state.citizen = null;
  renderLab();
  renderSummary("Demo environment reset: synthetic lab accounts recreated; nothing else touched.");
}));

/** Layered dependency graph: actions → evidence → applications. */
function graph(g) {
  const NS = "http://www.w3.org/2000/svg";
  const cols = { action: 0, evidence: 1, application: 2 };
  const byCol = [[], [], []];
  for (const n of g.nodes) byCol[cols[n.type] ?? 1].push(n);
  const rowH = 30, colW = 200, height = Math.max(...byCol.map((c) => c.length), 1) * rowH + 30;
  const pos = new Map();
  byCol.forEach((col, ci) => col.forEach((n, ri) => pos.set(n.id, { x: 20 + ci * colW, y: 30 + ri * rowH })));
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "graph");
  svg.setAttribute("viewBox", `0 0 ${colW * 3} ${height}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Document dependency graph");
  const el = (t, a, text) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); if (text) e.textContent = text; svg.append(e); };
  ["Steps", "Documents / facts", "Applications"].forEach((t, i) => el("text", { x: 20 + i * colW, y: 14, "font-weight": "700" }, t));
  for (const e of g.edges) { const a = pos.get(e.from), b = pos.get(e.to); if (a && b) el("line", { x1: a.x + 120, y1: a.y - 4, x2: b.x - 4, y2: b.y - 4, "stroke-dasharray": e.kind === "ANY_OF" ? "4 3" : "" }); }
  for (const n of g.nodes) { const p = pos.get(n.id); el("text", { x: p.x, y: p.y }, `${n.type === "application" ? (n.ready ? "✔ " : "✘ ") : n.type === "action" ? `${n.step}. ` : n.held ? "● " : "○ "}${String(n.label).slice(0, 22)}`); }
  return svg;
}

// ---------------------------------------------------------------- Citizen experience
async function loadCitizen() {
  await Promise.all([planBar(), loadPortfolio(), loadFamily(), loadNotifications()]).catch((e) => fill($("#plan-bar"), errorBox(e)));
  fill($("#chat-chips"), ["How do I apply for Ujjwala?", "Which documents do I need for PMSBY?", "Tell me about Atal Pension", "Tell me about Mudra"].map((q) => h("button", { type: "button", onclick: () => { $("#chat-form").message.value = q; $("#chat-form").requestSubmit(); } }, q)));
}
async function planBar() {
  const b = (state.billing = await citizen("GET", "/me/billing"));
  const u = b.usage.features.aiAssistant;
  fill($("#plan-bar"),
    h("div", {}, h("strong", {}, b.planName), " ", b.subscription ? h("span", { class: "tag" }, `${b.subscription.status}${b.subscription.interval ? ` · ${b.subscription.interval}` : ""}`) : null),
    h("div", { class: "meter" }, h("div", { class: "small" }, `AI explanations today: ${u.used} of ${u.limit} used · ${u.remaining} left · resets ${new Date(b.usage.resetsAt).toLocaleString()}`),
      h("div", { class: "track", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(u.limit), "aria-valuenow": String(u.used) }, h("div", { class: `fill ${u.remaining ? "" : "out"}`, style: `width:${u.limit ? (100 * u.used) / u.limit : 0}%` })),
      h("div", { class: "muted small" }, u.note)),
    b.planId === "free" ? h("button", { onclick: () => $("#tab-pricing").click() }, "See Plus") : null);
}
$("#chat-form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const btn = ev.target.querySelector("button");
  busy(btn, async () => {
    const r = await citizen("POST", "/me/assistant/chat", { body: { message: ev.target.message.value, language: "en" }, headers: { "Idempotency-Key": `ui-${key()}` } });
    const label = { ai: "AI explanation (evidence-validated)", verified_template: "FairShare engine (no AI, unlimited)", verified_template_plan_limit: "Daily AI limit reached — verified answer", verified_template_after_rejection: "AI claim rejected — verified answer", fallback: "AI unavailable — verified answer" }[r.mode] ?? r.mode;
    fill($("#chat-out"), h("p", {}, h("span", { class: "tag" }, label), r.quota ? ` ${r.quota.charged ? "Counted" : "Not counted"} · ${r.quota.used}/${r.quota.limit} used` : ""),
      h("div", { class: "answer" }, r.answer),
      r.note ? h("p", { class: "muted small" }, r.note) : null,
      r.mode === "verified_template_plan_limit" ? h("p", { class: "small" }, "Verified answers stay free and unlimited. ", h("button", { onclick: () => $("#tab-pricing").click() }, "Optional: compare plans")) : null,
      r.citations.length ? h("ol", { class: "small" }, r.citations.map((c) => h("li", {}, `“${c.quote}” — `, h("a", { href: c.url, target: "_blank", rel: "noopener noreferrer" }, new URL(c.url).hostname)))) : null);
    await planBar();
  });
});
$("#scam-form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  busy(ev.target.querySelector("button"), async () => {
    const r = await citizen("POST", "/tools/scam-check", { body: { message: ev.target.message.value, language: "en" } });
    fill($("#scam-out"), h("p", {}, h("strong", {}, r.result.replaceAll("_", " ")), ` · scheme: ${r.schemeMatch.replaceAll("_", " ").toLowerCase()}`),
      r.riskIndicators.length ? h("p", { class: "small" }, `Warning signs: ${r.riskIndicators.join(", ")}`) : null,
      r.links.length ? h("p", { class: "small" }, `Links: ${r.links.map((l) => `${l.classification}${l.reasons?.length ? ` (${l.reasons.join(", ")})` : ""}`).join("; ")}`) : null,
      h("ul", { class: "small" }, r.safeActions.map((a) => h("li", {}, a))), h("p", { class: "muted small" }, `${r.coverage} Message stored: ${r.stored}.`));
  });
});
async function loadPortfolio() {
  const out = $("#pf-out");
  try {
    const p = await citizen("GET", "/me/portfolio");
    const t = p.totals;
    fill(out,
      h("h3", {}, "Cash totals per year (groups are never added together)"),
      h("table", {}, h("tbody", {},
        h("tr", {}, h("th", {}, "Reported by you"), h("td", {}, range(t.userReported.recurringCashPerYear))),
        t.potentialConfirmed ? h("tr", {}, h("th", {}, "Potential — confirmed eligible"), h("td", {}, range(t.potentialConfirmed.recurringCashPerYear), t.potentialConfirmed.recurringCashPerYear.certain ? "" : " (range: combinability not stated officially)")) : null,
        t.potentialToConfirm ? h("tr", {}, h("th", {}, "Potential — conditions to confirm"), h("td", {}, range(t.potentialToConfirm.recurringCashPerYear))) : null)),
      p.recommendation.locked
        ? h("div", { class: "locked" }, h("strong", {}, "Compatible-scheme optimizer — FairShare Plus"), h("p", { class: "small" }, "Plus picks the best combination of schemes you can hold together, explains every exclusion and shows the potential totals. Your eligibility, conflicts and next steps below stay free."), h("button", { onclick: () => $("#tab-pricing").click() }, "Optional upgrade"))
        : h("div", {}, h("h3", {}, `Recommended combination (${p.recommendation.method})`), h("p", {}, p.recommendation.selected.join(", ") || "—"),
            p.recommendation.excluded.length ? h("ul", { class: "small" }, p.recommendation.excluded.map((e) => h("li", {}, `${e.schemeId}: ${e.reason}`))) : null),
      p.conflicts.enrolmentConflicts.length ? h("div", {}, h("h3", {}, "Conflicts (free)"), h("ul", { class: "small" }, p.conflicts.enrolmentConflicts.map((c) => h("li", {}, `${c.status}: ${c.schemeName} — “${c.restriction.citation.quote}”. ${c.withdrawalAdvice}`)))) : null,
      h("h3", {}, "Schemes"),
      h("table", {}, h("thead", {}, h("tr", {}, ["Scheme", "Status", "Benefit type", "Next step"].map((x) => h("th", {}, x)))),
        h("tbody", {}, p.entries.map((e) => h("tr", {}, h("td", {}, e.name), h("td", {}, e.benefitStatus.replaceAll("_", " ").toLowerCase()), h("td", {}, e.benefit.kind.replaceAll("_", " ").toLowerCase(), e.benefit.annualInr ? ` · ${inr(e.benefit.annualInr)}/yr` : ""), h("td", {}, e.nextActions[0]?.text ?? "—"))))),
      h("p", { class: "muted small" }, p.disclaimer));
  } catch (e) { fill(out, errorBox(e)); }
}
$("#pf-load").addEventListener("click", (e) => busy(e.target, loadPortfolio));
$("#pf-report").addEventListener("click", (e) => busy(e.target, async () => {
  if (!state.citizen) state.citizen = (await admin("POST", "/lab/session")).accessToken;
  const r = await call("GET", "/me/portfolio/report", { token: state.citizen, raw: true });
  if (r.status === 402) return alert("Downloadable reports are part of FairShare Plus. Your portfolio stays free to view.");
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const a = h("a", { href: URL.createObjectURL(await r.blob()), download: "fairshare-benefit-report.md" });
  a.click();
}));
async function loadFamily() {
  const out = $("#fam-out");
  try {
    const f = await citizen("GET", "/me/family");
    fill(out, h("p", { class: "muted small" }, `${f.members.length} of ${f.limit} members (${f.planId} plan)`),
      h("ul", { class: "list" }, f.members.map((m) => h("li", {}, h("strong", {}, m.relationship.toLowerCase()), m.isMinor ? " (child)" : "", " ", h("button", { onclick: (e) => busy(e.target, async () => {
        const r = await citizen("GET", `/me/family/${m.id}/eligibility`);
        e.target.replaceWith(h("span", { class: "small" }, `Eligible: ${r.results.filter((x) => x.status === "ELIGIBLE").map((x) => x.schemeId).join(", ") || "none yet"} · inherited: ${r.subject.inheritedFields.join(", ") || "none"}`));
      }) }, "Eligibility")))));
  } catch (e) { fill(out, errorBox(e)); }
}
$("#fam-form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  const child = f.get("relationship") === "CHILD";
  busy(ev.target.querySelector("button"), async () => {
    await citizen("POST", "/me/family", { body: { relationship: f.get("relationship"), facts: { dateOfBirth: f.get("dob") }, consent: child ? { guardianConfirmed: true } : { memberConsented: true } } }).catch((e) => { if (e.code === "PLAN_LIMIT") alert(`${e.message}. FairShare Plus allows more family members.`); else throw e; });
    await loadFamily();
  });
});
async function loadNotifications() {
  const [list, count] = await Promise.all([citizen("GET", "/me/notifications?limit=20"), citizen("GET", "/me/notifications/unread-count")]);
  $("#unread").textContent = count.unread ? String(count.unread) : "";
  fill($("#notif-out"), list.length ? list.map((n) => h("li", { class: n.readAt ? "" : "unread" }, h("strong", {}, n.title), h("div", { class: "small muted" }, `${n.type} · ${new Date(n.createdAt).toLocaleString()}`), h("div", { class: "small" }, n.body))) : h("li", { class: "muted" }, "No notifications. Run the Notifications scenarios in the System Lab to generate some."));
}
$("#notif-load").addEventListener("click", (e) => busy(e.target, loadNotifications));
$("#notif-read").addEventListener("click", (e) => busy(e.target, async () => { await citizen("POST", "/me/notifications/read-all"); await loadNotifications(); }));
$("#doc-load").addEventListener("click", (e) => busy(e.target, async () => {
  const p = await citizen("GET", "/me/pathfinder");
  const plan = p.recommended ?? p;
  fill($("#doc-out"), h("p", { class: "small" }, JSON.stringify(plan.totals ?? {})), h("ol", { class: "small" }, (plan.plan ?? []).map((s) => h("li", {}, `${s.title}: ${s.reason}`))), plan.graph ? graph(plan.graph) : null);
}));

// ---------------------------------------------------------------- Pricing & subscription
for (const b of document.querySelectorAll("[data-interval]"))
  b.addEventListener("click", () => { state.interval = b.dataset.interval; for (const x of document.querySelectorAll("[data-interval]")) x.setAttribute("aria-pressed", String(x === b)); renderPlans(); });
async function loadPricing() {
  try {
    [state.plans, state.billing] = await Promise.all([call("GET", "/billing/plans"), citizen("GET", "/me/billing")]);
    renderPlans();
    await renderSubscription();
  } catch (e) { fill($("#plans"), errorBox(e)); }
}
const FEATURES = { aiAssistantDaily: (v) => `${v} AI explanations per day`, familyMembers: (v) => `${v} family member${v === 1 ? "" : "s"}`, advancedPortfolio: (v) => (v ? "Compatible-scheme optimizer" : null), householdPlanning: (v) => (v ? "Household-wide planning" : null), reportExport: (v) => (v ? "Downloadable benefit report" : null) };
function renderPlans() {
  const current = state.billing?.planId;
  fill($("#plans"), state.plans.plans.map((p) => {
    const price = p.prices?.find((x) => x.interval === state.interval) ?? { priceInr: p.priceInr, periodDays: p.periodDays };
    const features = Object.entries(p.entitlements).map(([k, v]) => FEATURES[k]?.(v)).filter(Boolean);
    return h("article", { class: `card plan ${p.id === current ? "current" : ""}` },
      h("h2", {}, p.name, p.id === current ? h("span", { class: "tag" }, " Current plan") : null),
      h("div", { class: "price" }, price.priceInr ? inr(price.priceInr) : "₹0", h("small", {}, price.priceInr ? ` / ${state.interval === "yearly" ? "year" : "month"}` : " forever")),
      p.id === "free" ? h("ul", {}, state.plans.alwaysFree.map((f) => h("li", {}, f)), features.map((f) => h("li", {}, f))) : h("ul", {}, h("li", {}, "Everything in Free"), features.map((f) => h("li", {}, f))),
      p.fairUse ? h("p", { class: "muted small" }, p.fairUse) : null,
      p.id !== "free" && current !== p.id ? h("button", { class: "primary", onclick: (e) => busy(e.target, () => startCheckout(p.id)) }, `Upgrade to ${p.name}`) : null);
  }));
  $("#pricing-note").textContent = state.plans.pricingNote;
}
async function startCheckout(planId) {
  const co = await citizen("POST", "/me/billing/checkout", { body: { planId, interval: state.interval, idempotencyKey: `ui-${key()}` } });
  const o = co.order;
  const finish = (outcome) => async (e) => busy(e.target, async () => {
    const r = await citizen("POST", `/me/billing/sandbox/orders/${o.id}/complete`, { body: { outcome } });
    state.billing = await citizen("GET", "/me/billing");
    fill($("#checkout-out"), h("p", {}, r.result === "SUBSCRIPTION_ACTIVE" ? `✔ Payment confirmed by the (sandbox) provider webhook. FairShare Plus is active until ${String(r.periodEnd).slice(0, 10)}.` : `✘ Payment failed (${r.result}). You are still on ${state.billing.planName}. You can try again.`),
      r.result !== "SUBSCRIPTION_ACTIVE" ? h("button", { onclick: (ev) => busy(ev.target, () => startCheckout(planId)) }, "Retry checkout") : null,
      h("p", { class: "muted small" }, r.label));
    renderPlans();
    await renderSubscription();
  });
  fill($("#checkout-out"),
    h("dl", { class: "kv" }, h("dt", {}, "Plan"), h("dd", {}, o.planId), h("dt", {}, "Billing"), h("dd", {}, o.interval), h("dt", {}, "Price"), h("dd", {}, `${inr(o.amountInr)} (set by the server)`), h("dt", {}, "Status"), h("dd", {}, o.status)),
    h("p", { class: "small" }, co.sandbox.label), h("p", { class: "muted small" }, co.governmentFeesNote),
    h("p", { class: "small" }, "Your plan changes only when the payment provider's signed confirmation reaches the server — not when this page says so."),
    h("div", { class: "row" }, h("button", { class: "primary", onclick: finish("success") }, "Simulate successful payment"), h("button", { onclick: finish("failure") }, "Simulate failed payment")));
}
async function renderSubscription() {
  const [b, hist] = await Promise.all([citizen("GET", "/me/billing"), citizen("GET", "/me/billing/history")]);
  state.billing = b;
  const s = b.subscription;
  fill($("#sub-out"),
    h("dl", { class: "kv" }, h("dt", {}, "Plan"), h("dd", {}, b.planName), h("dt", {}, "Status"), h("dd", {}, s?.status ?? "No subscription"), h("dt", {}, "Billing"), h("dd", {}, s?.interval ?? "—"),
      h("dt", {}, s?.cancelAtPeriodEnd ? "Ends" : "Renews/ends"), h("dd", {}, s?.currentPeriodEnd ? new Date(s.currentPeriodEnd).toLocaleDateString() : "—"),
      h("dt", {}, "AI usage"), h("dd", {}, `${b.usage.features.aiAssistant.used}/${b.usage.features.aiAssistant.limit} today`)),
    h("div", { class: "row" },
      s && ["ACTIVE"].includes(s.status) ? h("button", { onclick: (e) => busy(e.target, async () => { await citizen("POST", "/me/billing/cancel"); await renderSubscription(); renderPlans(); }) }, "Cancel (keeps Plus until period end)") : null,
      s?.status === "CANCELED" ? h("button", { onclick: (e) => busy(e.target, async () => { await citizen("POST", "/me/billing/resume"); await renderSubscription(); }) }, "Resume") : null),
    h("h3", {}, "Payment history"),
    hist.orders.length ? h("table", {}, h("thead", {}, h("tr", {}, ["Date", "Plan", "Billing", "Amount", "Status"].map((x) => h("th", {}, x)))), h("tbody", {}, hist.orders.map((o) => h("tr", {}, h("td", {}, new Date(o.createdAt).toLocaleDateString()), h("td", {}, o.planId), h("td", {}, o.interval ?? "monthly"), h("td", {}, inr(o.amountInr)), h("td", {}, `${o.status} (${o.provider})`))))) : h("p", { class: "muted" }, "No payments yet."));
}
