// FairShare platform features against the isolated PostgreSQL test database: family profiles,
// household conflicts, portfolio gating, notifications, freemium metering, sandbox payments and
// AI economics. Synthetic users only. The real AI client is used with a fake HTTP transport so
// token accounting is exercised end to end without contacting Google.
import { randomUUID } from "node:crypto";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { connect } from "../src/database.js";
import { settings } from "../src/config.js";
import { assertTestDatabase } from "../scripts/test-db.js";
import { makeAi } from "../src/lib/ai.js";
import { hashPassword } from "../src/modules/auth/credentials.js";
import { makeNotificationService, verifiedDeadline, reminderThreshold } from "../src/services/notifications.js";
import { makeBillingService } from "../src/services/billing.js";
import { unitEconomics } from "../src/services/economics.js";
import { makeVault } from "../src/lib/crypto.js";
import { reencryptAll } from "../src/services/key-rotation.js";

const configured = Boolean(process.env.DATABASE_URL);
const DAY = 864e5;

describe.skipIf(!configured)("FairShare platform features with PostgreSQL", () => {
  let db, app, config, services;
  const tag = randomUUID().slice(0, 8);
  const emails = [];
  const transport = { mode: "ok", calls: 0, prompts: [] };
  // Fake Gemini HTTP endpoint: echoes the first public evidence passage with usage metadata.
  const fetchImpl = async (url, init) => {
    transport.calls++;
    const body = JSON.parse(init.body);
    const text = body.contents[0].parts[0].text;
    transport.prompts.push(text);
    if (transport.mode === "down") return { ok: false, status: 503, json: async () => ({}) };
    const sources = JSON.parse(text.split("\n")[1]);
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ answer: sources[0].quote, citations: [sources[0].n] }) }] } }], usageMetadata: { promptTokenCount: 400, candidatesTokenCount: 60 } }) };
  };

  const register = async (name = "Synthetic Citizen") => {
    const email = `${tag}-${randomUUID().slice(0, 6)}@example.test`;
    emails.push(email);
    const r = await request(app).post("/api/v1/auth/register").set("X-Requested-With", "tech4society").send({ name, email, password: "synthetic-pass-123" }).expect(201);
    return { token: r.body.data.accessToken, id: r.body.data.user.id };
  };
  const as = (t) => ({
    get: (p) => request(app).get("/api/v1" + p).set("Authorization", "Bearer " + t),
    post: (p) => request(app).post("/api/v1" + p).set("Authorization", "Bearer " + t),
    patch: (p) => request(app).patch("/api/v1" + p).set("Authorization", "Bearer " + t),
    put: (p) => request(app).put("/api/v1" + p).set("Authorization", "Bearer " + t),
    del: (p) => request(app).delete("/api/v1" + p).set("Authorization", "Bearer " + t),
  });
  const upgrade = async (token) => {
    const order = (await as(token).post("/me/billing/checkout").send({ planId: "plus", idempotencyKey: `k-${randomUUID()}` }).expect(201)).body.data.order;
    await as(token).post(`/me/billing/sandbox/orders/${order.id}/complete`).send({ outcome: "success" }).expect(200);
    return order;
  };
  const woman = { dateOfBirth: "1995-03-10", gender: "female", socialCategory: "sc", householdHasLpgConnection: false, isBpl: true, state: "UP" };

  beforeAll(async () => {
    assertTestDatabase();
    config = { ...settings(), AI_ENABLED: true, GEMINI_API_KEY: "test-key", GEMINI_FALLBACK_MODELS: [], AI_MAX_RETRIES: 0, PLAN_FREE_AI_DAILY: 3, PLAN_PLUS_AI_DAILY: 10, PLAN_FREE_FAMILY_MEMBERS: 1, PLAN_PLUS_FAMILY_MEMBERS: 4, AI_MODEL_PRICING: { [settings().GEMINI_MODEL]: { inputUsdPerMTok: 1, outputUsdPerMTok: 4 } }, PAYMENTS_PROVIDER: "sandbox" };
    db = connect(config.DATABASE_URL);
    app = createApp(db, config, { ai: makeAi(config, { fetchImpl }) });
    services = app.locals.services;
    await services.store.seedCurated();
  });
  afterAll(async () => {
    if (!db) return;
    try {
      const users = await db.user.findMany({ where: { email: { in: emails } }, select: { id: true } });
      const ids = users.map((u) => u.id);
      const orders = await db.paymentOrder.findMany({ where: { userId: { in: ids } }, select: { id: true } });
      await db.paymentEvent.deleteMany({ where: { orderId: { in: orders.map((o) => o.id) } } });
      await db.aiUsageEvent.deleteMany({ where: { userId: { in: ids } } });
      await db.auditLog.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { target: { in: ids.map((id) => `user:${id}`) } }] } });
      await db.eligibilitySnapshot.deleteMany({ where: { schemeId: { startsWith: `zz_${tag}` } } });
      await db.user.deleteMany({ where: { email: { in: emails } } });
    } finally {
      await db.$disconnect();
    }
  });

  // ---------------------------------------------------------------- Family profiles
  describe("family profiles", () => {
    it("requires consent, minimises children's data and uses the member's own facts", async () => {
      const { token } = await register();
      await as(token).patch("/me/profile").send({ facts: woman }).expect(200);
      await as(token).post("/me/family").send({ relationship: "PARENT", facts: { dateOfBirth: "1950-01-01" }, consent: {} }).expect(422);
      const kid = await register();
      await as(kid.token).post("/me/family").send({ relationship: "CHILD", facts: { dateOfBirth: "2018-06-01" }, consent: { memberConsented: true } }).expect(422);
      const minorErr = await as(kid.token).post("/me/family").send({ relationship: "CHILD", facts: { dateOfBirth: "2018-06-01", annualPersonalIncome: 1000 }, consent: { guardianConfirmed: true } }).expect(422);
      expect(minorErr.body.code).toBe("MINOR_FIELD_NOT_ALLOWED");
      expect((await as(kid.token).post("/me/family").send({ relationship: "CHILD", facts: { dateOfBirth: "2018-06-01" }, consent: { guardianConfirmed: true } }).expect(201)).body.data).toMatchObject({ isMinor: true, consentMethod: "GUARDIAN_CONFIRMED_BY_ACCOUNT_HOLDER" });

      const mother = (await as(token).post("/me/family").send({ relationship: "PARENT", displayName: "Mother", facts: { dateOfBirth: "1951-02-02", gender: "female" }, consent: { memberConsented: true } }).expect(201)).body.data;
      const memberElig = (await as(token).get(`/me/family/${mother.id}/eligibility`).expect(200)).body.data;
      expect(memberElig.subject.inheritedFields).toEqual(expect.arrayContaining(["isBpl", "state"]));
      expect(memberElig.results.find((x) => x.schemeId === "ignoaps").status).toBe("ELIGIBLE"); // mother is 75 and BPL
      const own = (await as(token).get("/me/eligibility").expect(200)).body.data;
      expect(own.find((x) => x.schemeId === "ignoaps").status).toBe("NOT_ELIGIBLE"); // account holder is 31
      // Stored encrypted: the display name and DOB are not in the row in clear text.
      const row = await db.householdMember.findUnique({ where: { id: mother.id } });
      expect(row.dataEnc).not.toContain("Mother");
      expect(row.dataEnc).not.toContain("1951-02-02");
    });

    it("isolates members between accounts and enforces the plan limit under concurrency", async () => {
      const a = await register(), b = await register();
      const results = await Promise.all(Array.from({ length: 5 }, (_, i) => as(a.token).post("/me/family").send({ relationship: "SIBLING", displayName: `S${i}`, facts: { dateOfBirth: "1990-01-01" }, consent: { memberConsented: true } })));
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect(results.filter((r) => r.status === 402).every((r) => r.body.code === "PLAN_LIMIT")).toBe(true);
      const id = results.find((r) => r.status === 201).body.data.id;
      await as(b.token).get(`/me/family/${id}`).expect(404);
      await as(b.token).patch(`/me/family/${id}`).send({ facts: { isBpl: true } }).expect(404);
      await as(b.token).get(`/me/family/${id}/portfolio`).expect(404);
      await as(b.token).del(`/me/family/${id}`).expect(404);
      expect(await db.householdMember.count({ where: { id } })).toBe(1);
      // Erasure removes household members too.
      await as(a.token).del("/me/profile").expect(200);
      expect(await db.householdMember.count({ where: { ownerId: a.id } })).toBe(0);
    });

    it("a household member's Ujjwala connection is a cited conflict for the account holder", async () => {
      const { token } = await register();
      await as(token).patch("/me/profile").send({ facts: woman }).expect(200);
      const sister = (await as(token).post("/me/family").send({ relationship: "SIBLING", facts: { dateOfBirth: "1992-01-01", gender: "female" }, enrolments: [{ schemeId: "pmuy", status: "ENROLLED" }], consent: { memberConsented: true } }).expect(201)).body.data;
      const c = (await as(token).get("/me/conflicts").expect(200)).body.data;
      expect(c.enrolmentConflicts.find((x) => x.schemeId === "pmuy")).toMatchObject({ status: "CONFIRMED_CONFLICT", causedBy: { schemeId: "pmuy", holder: "HOUSEHOLD_MEMBER", memberRef: sister.id } });
      const p = (await as(token).get("/me/portfolio").expect(200)).body.data;
      expect(p.recommendation.locked).toBe(true); // optimizer is Plus
      expect(p.conflicts.enrolmentConflicts.length).toBeGreaterThan(0); // conflict warnings stay free
      await as(token).get("/me/household/plan").expect(402);
      await upgrade(token);
      const plus = (await as(token).get("/me/portfolio").expect(200)).body.data;
      expect(plus.recommendation.selected).not.toContain("pmuy");
      expect(plus.recommendation.excluded.find((e) => e.schemeId === "pmuy").reason).toBe("CONFLICTS_WITH_EXISTING_ENROLMENT");
      const hh = (await as(token).get("/me/household/plan").expect(200)).body.data;
      expect(hh.people).toHaveLength(2);
    });
  });

  // ---------------------------------------------------------------- Notifications
  describe("notifications", () => {
    it("deduplicates, honours opt-out and caps per day", async () => {
      const { token, id } = await register();
      const n = makeNotificationService(db, { ...config, NOTIFICATION_DAILY_CAP: 2 });
      const mk = (k, type = "APPLICATION_REMINDER") => ({ userId: id, type, title: "t", body: "b", dedupeKey: `${tag}:${k}` });
      expect((await n.send(mk("a"))).created).toBe(true);
      expect(await n.send(mk("a"))).toMatchObject({ created: false, reason: "DUPLICATE" });
      expect((await n.send(mk("b"))).created).toBe(true);
      expect(await n.send(mk("c"))).toMatchObject({ created: false, reason: "DAILY_CAP" });
      expect((await n.send(mk("d", "SUBSCRIPTION"))).created).toBe(true); // transactional, not capped
      await as(token).put("/me/notification-preferences").send({ disabledTypes: ["NEWLY_ELIGIBLE"] }).expect(200);
      expect(await services.notifications.send(mk("e", "NEWLY_ELIGIBLE"))).toMatchObject({ created: false, reason: "OPTED_OUT" });
      const prefs = (await as(token).get("/me/notification-preferences").expect(200)).body.data;
      expect(prefs.types.find((t) => t.type === "SUBSCRIPTION")).toMatchObject({ enabled: true, canDisable: false });
      expect((await as(token).get("/me/notifications/unread-count").expect(200)).body.data.unread).toBe(3);
      expect((await as(token).get("/me/notifications?unread=true&type=SUBSCRIPTION").expect(200)).body.data).toHaveLength(1);
    });

    it("sends deadline reminders only for verified deadlines, once per threshold", async () => {
      const { id } = await register();
      const schemes = [
        { id: `zz_${tag}_dl`, name: "Synthetic deadline scheme", deadline: "2026-12-05", version: {} },
        { id: `zz_${tag}_unknown`, name: "Synthetic unknown window", version: { assurance: { applicationWindow: { status: "UNKNOWN", until: "2026-12-04" } } } },
      ];
      for (const s of schemes) await db.eligibilitySnapshot.create({ data: { userId: id, schemeId: s.id, status: "ELIGIBLE" } });
      const n = makeNotificationService(db, config, { store: { activeSchemes: async () => schemes } });
      const now = new Date("2026-12-02T06:00:00Z");
      await n.runReminders({ now });
      await n.runReminders({ now }); // idempotent
      const got = await db.notification.findMany({ where: { userId: id, type: "DEADLINE_APPROACHING" } });
      expect(got).toHaveLength(1);
      expect(got[0]).toMatchObject({ schemeId: `zz_${tag}_dl`, dedupeKey: `deadline:zz_${tag}_dl:2026-12-05:3` });
      expect(verifiedDeadline(schemes[1])).toBeNull();
      expect([reminderThreshold(20, [14, 3]), reminderThreshold(10, [14, 3]), reminderThreshold(2, [14, 3]), reminderThreshold(-1, [14, 3])]).toEqual([null, 14, 3, null]);
    });
  });

  // ---------------------------------------------------------------- Metering & AI economics
  describe("freemium AI metering", () => {
    it("charges only real AI answers, falls back to verified answers at the limit, and records usage without text", async () => {
      const { token, id } = await register();
      const ask = (message) => as(token).post("/me/assistant/chat").send({ message, language: "en" }).expect(200).then((r) => r.body.data);
      // Deterministic intents are free and do not touch the provider.
      const before = transport.calls;
      const free = await ask("How do I apply for PMSBY?");
      expect(free.mode).toBe("verified_template");
      expect(transport.calls).toBe(before);
      const a1 = await ask("Tell me about PMSBY");
      expect(a1).toMatchObject({ mode: "ai", quota: { used: 1, limit: 3, charged: true } });
      const cached = await ask("Tell me about PMSBY"); // identical public evidence: cache hit, not charged
      expect(cached.quota).toMatchObject({ used: 1, charged: false });
      transport.mode = "down";
      const failed = await ask("Tell me about PMJJBY"); // provider failure: not charged
      expect(failed).toMatchObject({ mode: "fallback", quota: { used: 1, charged: false } });
      transport.mode = "ok";
      expect((await ask("Tell me about PMJJBY")).quota.used).toBe(2);
      expect((await ask("Tell me about Atal Pension")).quota.used).toBe(3);
      const limited = await ask("Tell me about Jan Dhan");
      expect(limited).toMatchObject({ mode: "verified_template_plan_limit", fallbackReason: "PLAN_AI_LIMIT_REACHED", quota: { used: 3, remaining: 0 } });
      expect(limited.answer.length).toBeGreaterThan(10); // still useful in limited mode
      expect((await as(token).get("/me/billing/usage").expect(200)).body.data.features.aiAssistant).toMatchObject({ used: 3, limit: 3, remaining: 0 });

      // Upgrade raises the limit immediately.
      await upgrade(token);
      expect((await ask("Tell me about Jan Dhan")).quota).toMatchObject({ limit: 10, used: 4, charged: true });

      // Usage events: tokens and cost recorded, never message or answer text.
      await new Promise((r) => setTimeout(r, 50));
      const events = await db.aiUsageEvent.findMany({ where: { userId: id } });
      const success = events.filter((e) => e.provider === "gemini" && e.outcome === "SUCCESS");
      expect(success.length).toBe(4);
      expect(success[0]).toMatchObject({ inputTokens: 400, outputTokens: 60, estimatedCostMicroUsd: 640 });
      expect(events.some((e) => e.outcome === "CACHE_HIT")).toBe(true);
      expect(events.some((e) => e.provider === "local" && e.outcome === "PLAN_LIMIT_FALLBACK")).toBe(true);
      expect(JSON.stringify(events)).not.toMatch(/Tell me about|How do I apply/);
    });

    it("concurrent requests cannot exceed the daily quota", async () => {
      const { id } = await register();
      const results = await Promise.all(Array.from({ length: 20 }, () => services.billing.reserve(id, "aiAssistant")));
      expect(results.filter((r) => r.ok)).toHaveLength(3);
      expect((await db.usageCounter.findFirst({ where: { userId: id } })).used).toBe(3);
      await Promise.all(results.filter((r) => r.ok).map((r) => r.release()));
      await results.find((r) => r.ok).release(); // release is idempotent
      expect((await db.usageCounter.findFirst({ where: { userId: id } })).used).toBe(0);
    });

    it("admin economics aggregates usage and unit economics marks unknown costs as incomplete", async () => {
      const adminEmail = `${tag}-admin@example.test`;
      emails.push(adminEmail);
      await db.user.create({ data: { email: adminEmail, name: "Admin", role: "ADMIN", passwordHash: await hashPassword("admin-pass-12345") } });
      const login = await request(app).post("/api/v1/auth/login").set("X-Requested-With", "tech4society").send({ email: adminEmail, password: "admin-pass-12345" }).expect(200);
      const admin = as(login.body.data.accessToken);
      const rep = (await admin.get("/admin/economics?days=1").expect(200)).body.data;
      expect(rep.tokens.input).toBeGreaterThan(0);
      expect(rep.estimatedCost.pricingConfigured).toBe(true);
      expect(rep.deterministicAnswers).toBeGreaterThan(0);
      const complete = (await admin.post("/admin/economics/unit").send({ aiCostPerRequestInr: 0.05, conversionRatePct: 3 }).expect(200)).body.data;
      expect(complete.status).toBe("COMPLETE");
      expect(complete.assumptions.paymentFeePct.label).toBe("ILLUSTRATIVE_ASSUMPTION");
      expect(unitEconomics({ priceInr: 49 }).status).toBe("INCOMPLETE");
      const { id } = await register();
      await admin.post(`/admin/users/${id}/subscription`).send({ planId: "plus", days: 7, reason: "test grant" }).expect(200);
      expect((await services.billing.entitlements(id)).planId).toBe("plus");
      expect(await db.auditLog.count({ where: { action: "SUBSCRIPTION_GRANTED", target: `user:${id}` } })).toBe(1);
    });
  });

  // ---------------------------------------------------------------- Payments
  describe("sandbox payments and subscription lifecycle", () => {
    it("never activates without a verified webhook; checkout is idempotent; duplicate events are ignored", async () => {
      const { token, id } = await register();
      const key = `k-${randomUUID()}`;
      const o1 = (await as(token).post("/me/billing/checkout").send({ planId: "plus", idempotencyKey: key }).expect(201)).body.data;
      const o2 = (await as(token).post("/me/billing/checkout").send({ planId: "plus", idempotencyKey: key }).expect(201)).body.data;
      expect(o2.order.id).toBe(o1.order.id);
      expect(o2.replayed).toBe(true);
      expect(o1.order).toMatchObject({ status: "PENDING", amountInr: config.PLAN_PLUS_PRICE_INR });
      expect(o1.sandbox.label).toMatch(/SANDBOX/);
      expect((await services.billing.entitlements(id)).planId).toBe("free"); // pending order changes nothing

      const raw = JSON.stringify({ id: `evt_${randomUUID()}`, type: "payment.succeeded", data: { orderId: o1.order.id } });
      await request(app).post("/api/v1/billing/webhooks/sandbox").set("Content-Type", "application/json").set("X-FairShare-Signature", "0".repeat(64)).send(raw).expect(401);
      await request(app).post("/api/v1/billing/webhooks/sandbox").set("Content-Type", "application/json").send(raw).expect(401);
      expect((await services.billing.entitlements(id)).planId).toBe("free");
      const sig = services.billing.sign(Buffer.from(raw));
      const first = (await request(app).post("/api/v1/billing/webhooks/sandbox").set("Content-Type", "application/json").set("X-FairShare-Signature", sig).send(raw).expect(200)).body.data;
      const again = (await request(app).post("/api/v1/billing/webhooks/sandbox").set("Content-Type", "application/json").set("X-FairShare-Signature", sig).send(raw).expect(200)).body.data;
      expect(first).toMatchObject({ duplicate: false, result: "SUBSCRIPTION_ACTIVE" });
      expect(again).toMatchObject({ duplicate: true });
      const sub = await db.subscription.findUnique({ where: { userId: id } });
      expect(sub.currentPeriodEnd.getTime() - sub.currentPeriodStart.getTime()).toBe(config.PLAN_PLUS_PERIOD_DAYS * DAY); // not extended twice
      // A signed event for a malformed or unknown order is recorded and ignored, never a 500.
      for (const orderId of ["-".repeat(36), randomUUID()]) {
        const odd = JSON.stringify({ id: `evt_${randomUUID()}`, type: "payment.succeeded", data: { orderId } });
        const res = await request(app).post("/api/v1/billing/webhooks/sandbox").set("Content-Type", "application/json").set("X-FairShare-Signature", services.billing.sign(Buffer.from(odd))).send(odd).expect(200);
        expect(res.body.data.result).toBe("UNKNOWN_ORDER");
      }
      // Tampered body with the old signature is rejected.
      await request(app).post("/api/v1/billing/webhooks/sandbox").set("Content-Type", "application/json").set("X-FairShare-Signature", sig).send(raw.replace("succeeded", "refunded")).expect(401);
    });

    it("handles failure, renewal, cancellation, refund and expiry", async () => {
      const { token, id } = await register();
      const c = (k) => as(token).post("/me/billing/checkout").send({ planId: "plus", idempotencyKey: k }).expect(201).then((r) => r.body.data.order);
      const failed = await c(`f-${randomUUID()}`);
      expect((await as(token).post(`/me/billing/sandbox/orders/${failed.id}/complete`).send({ outcome: "failure" }).expect(200)).body.data.result).toBe("ORDER_FAILED");
      expect((await services.billing.entitlements(id)).planId).toBe("free");
      await upgrade(token);
      const renewal = await upgrade(token); // renewal while active extends from the current end
      const sub = await db.subscription.findUnique({ where: { userId: id } });
      expect(sub.currentPeriodEnd.getTime() - sub.currentPeriodStart.getTime()).toBe(2 * config.PLAN_PLUS_PERIOD_DAYS * DAY);
      // Refund removes exactly the refunded period.
      await as(token).post(`/me/billing/sandbox/orders/${renewal.id}/complete`).send({ outcome: "refund" }).expect(200);
      const afterRefund = await db.subscription.findUnique({ where: { userId: id } });
      expect(afterRefund.currentPeriodEnd.getTime() - afterRefund.currentPeriodStart.getTime()).toBe(config.PLAN_PLUS_PERIOD_DAYS * DAY);
      // Cancel keeps Plus until the end of the period; resume undoes it.
      expect((await as(token).post("/me/billing/cancel").expect(200)).body.data).toMatchObject({ planId: "plus", subscription: { status: "CANCELED", cancelAtPeriodEnd: true } });
      expect((await as(token).post("/me/billing/resume").expect(200)).body.data.subscription.status).toBe("ACTIVE");
      // Expiry: an injected clock after the period end downgrades to Free and notifies once.
      const later = new Date(afterRefund.currentPeriodEnd.getTime() + 1000);
      const billing = makeBillingService(db, config, { notifications: services.notifications });
      expect((await billing.entitlements(id, later)).planId).toBe("free");
      expect((await billing.entitlements(id, later)).subscription.status).toBe("EXPIRED");
      expect(await db.notification.count({ where: { userId: id, type: "SUBSCRIPTION", dedupeKey: { startsWith: "sub-expired:" } } })).toBe(1);
      const history = (await as(token).get("/me/billing/history").expect(200)).body.data.orders;
      expect(history.map((o) => o.status).sort()).toEqual(["FAILED", "REFUNDED", "SUCCEEDED"]);
    });

    it("refunding the only paid period revokes Plus; sandbox is refused in production", async () => {
      const { token, id } = await register();
      const order = await upgrade(token);
      await as(token).post(`/me/billing/sandbox/orders/${order.id}/complete`).send({ outcome: "refund" }).expect(200);
      expect((await db.subscription.findUnique({ where: { userId: id } })).status).toBe("REVOKED");
      expect((await services.billing.entitlements(id)).planId).toBe("free");
      const prod = makeBillingService(db, { ...config, NODE_ENV: "production", PAYMENT_WEBHOOK_SECRET: undefined });
      await expect(prod.checkout(id, "plus", `p-${randomUUID()}`)).rejects.toMatchObject({ code: "BILLING_PROVIDER_NOT_CONFIGURED" });
      await expect(prod.handleWebhook("sandbox", Buffer.from("{}"), "x")).rejects.toMatchObject({ status: 404 });
    });
  });

  // ---------------------------------------------------------------- Continuation gaps
  describe("continuation: yearly plans, shared budget, member alerts, key rotation, idempotency, reports", () => {
    it("yearly checkout uses the server price and period; client prices are rejected", async () => {
      const { token, id } = await register();
      await as(token).post("/me/billing/checkout").send({ planId: "plus", idempotencyKey: `k-${randomUUID()}`, amountInr: 1 }).expect(400);
      const o = (await as(token).post("/me/billing/checkout").send({ planId: "plus", interval: "yearly", idempotencyKey: `y-${randomUUID()}` }).expect(201)).body.data.order;
      expect(o).toMatchObject({ interval: "yearly", amountInr: config.PLAN_PLUS_YEARLY_PRICE_INR });
      await as(token).post(`/me/billing/sandbox/orders/${o.id}/complete`).send({ outcome: "success" }).expect(200);
      const sub = await db.subscription.findUnique({ where: { userId: id } });
      expect(sub.interval).toBe("yearly");
      expect(sub.currentPeriodEnd.getTime() - sub.currentPeriodStart.getTime()).toBe(config.PLAN_PLUS_YEARLY_DAYS * DAY);
      const plus = (await request(app).get("/api/v1/billing/plans").expect(200)).body.data.plans.find((p) => p.id === "plus");
      expect(plus.prices.map((p) => p.interval)).toEqual(["monthly", "yearly"]);
    });

    it("the shared provider budget cannot be exceeded by parallel callers", async () => {
      const key = `test:${tag}:${randomUUID().slice(0, 8)}`;
      const results = await Promise.all(Array.from({ length: 12 }, () => services.economics.takeProviderBudget(key, 4)));
      expect(results.filter(Boolean)).toHaveLength(4);
      await db.providerBudget.delete({ where: { key } });
    });

    it("notifies the account holder when a household member newly qualifies, without the member's name", async () => {
      const { token, id } = await register();
      await as(token).patch("/me/profile").send({ facts: { state: "UP" } }).expect(200);
      const m = (await as(token).post("/me/family").send({ relationship: "PARENT", displayName: "Amma", inheritHousehold: false, facts: { dateOfBirth: "1950-05-05", gender: "female" }, consent: { memberConsented: true } }).expect(201)).body.data;
      expect(await db.notification.count({ where: { userId: id } })).toBe(0); // first evaluation never notifies
      const upd = (await as(token).patch(`/me/family/${m.id}`).send({ facts: { isBpl: true } }).expect(200)).body.data;
      expect(upd.newlyEligible.map((x) => x.schemeId)).toContain("ignoaps");
      const notes = await db.notification.findMany({ where: { userId: id, dedupeKey: { startsWith: `member-eligible:${m.id}` } } });
      expect(notes.length).toBeGreaterThan(0);
      expect(notes[0].title).toMatch(/^Your parent may now qualify/);
      expect(JSON.stringify(notes)).not.toContain("Amma");
      // The nightly job re-evaluates members idempotently (no duplicate alerts).
      await services.citizen.reevaluateAll();
      expect(await db.notification.count({ where: { userId: id, dedupeKey: { startsWith: `member-eligible:${m.id}` } } })).toBe(notes.length);
    });

    it("re-encrypts profile and member data under a new key without changing plaintext", async () => {
      const { token, id } = await register();
      await as(token).patch("/me/profile").send({ facts: { dateOfBirth: "1980-01-01", state: "PB" } }).expect(200);
      const m = (await as(token).post("/me/family").send({ relationship: "SPOUSE", facts: { dateOfBirth: "1982-02-02" }, consent: { memberConsented: true } }).expect(201)).body.data;
      const fresh = Buffer.alloc(32, 77).toString("base64");
      const rotated = makeVault({ ...config, FIELD_ENCRYPTION_KEY: fresh, FIELD_ENCRYPTION_KEYS_PREVIOUS: [config.FIELD_ENCRYPTION_KEY] });
      const dry = await reencryptAll(db, rotated, { dryRun: true, userIds: [id] });
      expect(dry.report.citizenProfile.resealed).toBe(1);
      expect(dry.report.householdMember.resealed).toBe(1);
      const before = (await db.citizenProfile.findUnique({ where: { userId: id } })).dataEnc;
      const real = await reencryptAll(db, rotated, { userIds: [id] });
      expect(real.remainingOnPreviousKeys).toBe(0);
      const after = (await db.citizenProfile.findUnique({ where: { userId: id } })).dataEnc;
      expect(after).not.toBe(before);
      const newOnly = makeVault({ ...config, FIELD_ENCRYPTION_KEY: fresh, FIELD_ENCRYPTION_KEYS_PREVIOUS: [] });
      expect(newOnly.open(after, `profile:${id}`)).toMatchObject({ dateOfBirth: "1980-01-01", state: "PB" });
      const row = await db.householdMember.findUnique({ where: { id: m.id } });
      expect(newOnly.open(row.dataEnc, `member:${id}:${m.id}`).facts.dateOfBirth).toBe("1982-02-02");
      expect((await reencryptAll(db, rotated, { userIds: [id] })).report.citizenProfile.alreadyCurrent).toBe(1);
      // Restore the original key so these rows stay readable for cleanup.
      await reencryptAll(db, makeVault({ ...config, FIELD_ENCRYPTION_KEYS_PREVIOUS: [fresh] }), { userIds: [id] });
    });

    it("chat with an Idempotency-Key is charged once; member questions are owner-scoped", async () => {
      const { token } = await register();
      const other = await register();
      const key = `chat-${randomUUID()}`;
      const send = () => as(token).post("/me/assistant/chat").set("Idempotency-Key", key).send({ message: "Tell me about Mudra", language: "en" }).expect(200);
      const replies = (await Promise.all([send(), send()])).map(r=>r.body.data);
      const first = replies.find(r=>!r.replayed), again = replies.find(r=>r.replayed);
      expect((await send()).body.data.replayed).toBe(true);
      expect(first.quota).toMatchObject({ used: 1 });
      expect(again).toMatchObject({ replayed: true, quota: { used: 1 } });
      expect((await as(token).get("/me/billing/usage").expect(200)).body.data.features.aiAssistant.used).toBe(1);
      const m = (await as(other.token).post("/me/family").send({ relationship: "PARENT", facts: { dateOfBirth: "1950-01-01" }, consent: { memberConsented: true } }).expect(201)).body.data;
      await as(token).post("/me/assistant/chat").send({ message: "Am I eligible for old age pension?", memberId: m.id }).expect(404);
      const own = (await as(other.token).post("/me/assistant/chat").send({ message: "Am I eligible for old age pension?", memberId: m.id }).expect(200)).body.data;
      expect(own.subject).toMatchObject({ type: "MEMBER", memberId: m.id });
    });

    it("benefit report download is a Plus entitlement", async () => {
      const { token } = await register();
      expect((await as(token).get("/me/portfolio/report").expect(402)).body.code).toBe("PLUS_REQUIRED");
      await upgrade(token);
      const r = await as(token).get("/me/portfolio/report").expect(200);
      expect(r.headers["content-disposition"]).toMatch(/attachment/);
      expect(r.text).toMatch(/^# FairShare benefit report/);
      expect(r.text).toMatch(/never added together/);
    });
  });
});
