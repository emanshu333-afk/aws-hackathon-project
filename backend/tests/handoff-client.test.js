// Verifies that the frontend handoff client (FRONTEND_HANDOFF/examples/fairshare-api.js) works
// against the real backend. With CAPTURE_EXAMPLES=1 it also writes the real (synthetic) responses
// to FRONTEND_HANDOFF/examples/responses/ so the documented examples always match the backend.
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { createApp } from "../src/app.js";
import { connect } from "../src/database.js";
import { settings } from "../src/config.js";
import { assertTestDatabase } from "../scripts/test-db.js";
import { makeAi } from "../src/lib/ai.js";
import { createFairShareClient, FairShareApiError } from "../../FRONTEND_HANDOFF/examples/fairshare-api.js";

const configured = Boolean(process.env.DATABASE_URL);
const OUT = new URL("../../FRONTEND_HANDOFF/examples/responses/", import.meta.url);
const capture = process.env.CAPTURE_EXAMPLES === "1";
const sanitize = (v) => JSON.parse(JSON.stringify(v, (k, x) => (k === "accessToken" ? "<access-token>" : x)));
const save = (name, data) => {
  if (!capture) return;
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(new URL(`${name}.json`, OUT), JSON.stringify(sanitize(data), null, 2) + "\n");
};

describe.skipIf(!configured)("Frontend handoff client against the real backend", () => {
  let db, server, api, email;
  // Simulated AI provider (labelled): returns the first official passage it is given.
  const fetchImpl = async (url, init) => {
    const text = JSON.parse(init.body).contents[0].parts[0].text;
    const sources = JSON.parse(text.split("\n")[1]);
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ answer: sources[0].quote, citations: [sources[0].n] }) }] } }], usageMetadata: { promptTokenCount: 400, candidatesTokenCount: 50 } }) };
  };

  beforeAll(async () => {
    assertTestDatabase();
    const config = { ...settings(), AI_ENABLED: true, GEMINI_API_KEY: "simulated", GEMINI_FALLBACK_MODELS: [], AI_CACHE_TTL_HOURS: 0, PLAN_FREE_AI_DAILY: 2 };
    db = connect(config.DATABASE_URL);
    const app = createApp(db, config, { ai: makeAi(config, { fetchImpl }) });
    await app.locals.services.store.seedCurated();
    server = app.listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    api = createFairShareClient({ baseUrl: `http://127.0.0.1:${server.address().port}` });
  });
  afterAll(async () => {
    server?.close();
    if (!db) return;
    const u = await db.user.findUnique({ where: { email }, select: { id: true } });
    if (u) {
      const orders = await db.paymentOrder.findMany({ where: { userId: u.id }, select: { id: true } });
      await db.paymentEvent.deleteMany({ where: { orderId: { in: orders.map((o) => o.id) } } });
      await db.aiUsageEvent.deleteMany({ where: { userId: u.id } });
      await db.user.delete({ where: { id: u.id } });
    }
    await db.$disconnect();
  });

  it("public endpoints", async () => {
    save("root", await api.root());
    const meta = await api.meta();
    expect(meta.fields.dateOfBirth.type).toBe("date");
    save("meta", { ...meta, fields: Object.fromEntries(Object.entries(meta.fields).slice(0, 6)), states: { UP: meta.states.UP, PB: meta.states.PB } });
    const list = await api.schemes.list({ category: "insurance" });
    expect(list.items.every((s) => s.categories.includes("insurance"))).toBe(true);
    save("schemes-list", { ...list, items: list.items.slice(0, 1) });
    save("scheme-detail", await api.schemes.get("pmsby"));
    save("eligibility-check-anonymous", await api.checkEligibilityAnonymously({ dateOfBirth: "1958-03-01", isBpl: true, gender: "female", maritalStatus: "widowed" }));
    const scam = await api.scamCheck({ message: "PM Ujjwala: pay ₹500 processing fee and share the OTP at http://pmuy-gov.in.claim.xyz" });
    expect(scam.result).toBe("SUSPICIOUS");
    save("scam-check", scam);
    save("billing-plans", await api.plans());
  });

  it("auth, profile, eligibility, portfolio, family, notifications, assistant, billing", async () => {
    email = `handoff-${randomUUID().slice(0, 8)}@example.test`;
    const reg = await api.auth.register({ name: "Sita (synthetic)", email, password: "synthetic-pass-123" });
    expect(api.accessToken).toBeTruthy();
    save("auth-register", reg);
    save("account", await api.account.get());

    const saved = await api.me.profile.update({ facts: { dateOfBirth: "1995-03-10", gender: "female", state: "UP", areaType: "rural", socialCategory: "sc", isBpl: true, hasBankAccount: false, householdHasLpgConnection: false, documents: ["aadhaar"] }, language: "en" });
    save("profile-update", saved);
    save("profile-questions", await api.me.profile.nextQuestions());
    save("onboarding", await api.me.onboarding.get("en"));
    const opened = await api.me.profile.update({ facts: { hasBankAccount: true } });
    expect(opened.popup).toBe(true); // genuine newly-eligible transition
    save("profile-update-newly-eligible", opened);

    const dash = await api.me.dashboard();
    expect(dash.summary.schemesEvaluated).toBeGreaterThan(0);
    save("dashboard", dash);
    save("eligibility-list", await api.me.eligibility.list());
    save("eligibility-detail", await api.me.eligibility.get("pmuy"));
    save("eligibility-simulate", await api.me.eligibility.simulate("pmsby", { documents: ["bank_account_details"] }));
    await expect(api.me.eligibility.simulate("pmsby", { annualFamilyIncome: 1 })).rejects.toMatchObject({ status: 422, code: "NOT_CORRECTABLE" });
    save("barriers", await api.me.barriers());
    save("compatibility", await api.me.compatibility(["pmjdy", "pmsby"]));
    save("documents-checklist", await api.me.documents.checklist());
    save("document-declare", await api.me.documents.declare("ration_card", true));
    save("document-plan", await api.me.documentPlan());

    const member = await api.me.family.add({ relationship: "SIBLING", displayName: "Sister", facts: { dateOfBirth: "1992-01-01", gender: "female" }, enrolments: [{ schemeId: "pmuy", status: "ENROLLED" }], consent: { memberConsented: true } });
    save("family-add", member);
    save("family-list", await api.me.family.list());
    save("family-member-eligibility", await api.me.family.eligibility(member.id));
    const conflicts = await api.me.conflicts();
    expect(conflicts.enrolmentConflicts.some((c) => c.schemeId === "pmuy" && c.status === "CONFIRMED_CONFLICT")).toBe(true);
    save("conflicts", conflicts);
    const freePortfolio = await api.me.portfolio();
    expect(freePortfolio.recommendation.locked).toBe(true);
    save("portfolio-free", freePortfolio);
    await expect(api.me.family.householdPlan()).rejects.toMatchObject({ status: 402, code: "PLUS_REQUIRED" });
    await expect(api.me.downloadPortfolioReport()).rejects.toMatchObject({ status: 402, code: "PLUS_REQUIRED" });

    // Assistant: deterministic answers are free; AI answers count; limit → verified answer.
    const det = await api.me.assistant.chat({ message: "How do I apply for Ujjwala?" });
    expect(det.mode).toBe("verified_template");
    save("assistant-verified-template", det);
    const key = `retry-${randomUUID()}`;
    const ai1 = await api.me.assistant.chat({ message: "Tell me about PMSBY" }, { idempotencyKey: key });
    const replay = await api.me.assistant.chat({ message: "Tell me about PMSBY" }, { idempotencyKey: key });
    expect(ai1.quota.used).toBe(1);
    expect(replay).toMatchObject({ replayed: true, quota: { used: 1 } });
    save("assistant-ai", ai1);
    await api.me.assistant.chat({ message: "Tell me about PMJJBY" });
    const limited = await api.me.assistant.chat({ message: "Tell me about Atal Pension" });
    expect(limited.mode).toBe("verified_template_plan_limit");
    save("assistant-plan-limit", limited);
    save("billing-usage", await api.me.billing.usage());

    // Sandbox upgrade: pending order changes nothing; signed webhook activates.
    const co = await api.me.billing.checkout({ planId: "plus", interval: "yearly" });
    expect(co.order.status).toBe("PENDING");
    expect((await api.me.billing.status()).planId).toBe("free");
    save("billing-checkout", co);
    const done = await api.me.billing.sandboxComplete(co.order.id, "success");
    expect(done.result).toBe("SUBSCRIPTION_ACTIVE");
    save("billing-sandbox-complete", done);
    const status = await api.me.billing.status();
    expect(status).toMatchObject({ planId: "plus", subscription: { interval: "yearly" } });
    save("billing-status-plus", status);
    save("portfolio-plus", await api.me.portfolio());
    save("household-plan", await api.me.family.householdPlan());
    const blob = await api.me.downloadPortfolioReport();
    expect(await blob.text()).toMatch(/^# FairShare benefit report/);
    save("billing-cancel", await api.me.billing.cancel());
    save("billing-history", await api.me.billing.history());

    const notes = await api.me.notifications.list({ limit: 5 });
    expect(notes.length).toBeGreaterThan(0);
    save("notifications", notes);
    save("notifications-unread-count", await api.me.notifications.unreadCount());
    save("notification-preferences", await api.me.notifications.preferences());
    await api.me.notifications.markAllRead();
    expect((await api.me.notifications.unreadCount()).unread).toBe(0);

    // Errors are typed and carry field details.
    const err = await api.me.family.add({ relationship: "BOSS", consent: {} }).catch((e) => e);
    expect(err).toBeInstanceOf(FairShareApiError);
    expect(err).toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
    save("error-validation", { status: err.status, code: err.code, message: err.message, errors: err.errors, requestId: "<request-id>" });
    await api.auth.logout();
    await expect(api.me.dashboard()).rejects.toMatchObject({ status: 401 });
  }, 60_000);
});
