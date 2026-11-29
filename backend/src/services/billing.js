// Freemium plans, entitlements, atomic usage metering and a provider-independent subscription
// lifecycle with a clearly labelled SANDBOX payment provider.
//
// Business rules (all prices/limits come from config; ₹49/month is an unvalidated hypothesis):
//  - Always free: scheme discovery, official information and links, eligibility with reasons,
//    scam checking, conflict warnings, the document checklist and planner, and UNLIMITED verified
//    (deterministic) assistant answers. FairShare never charges for access to government schemes.
//  - Metered: generative-AI assistant explanations (per IST day). Quota is charged only when a
//    provider call is actually made and succeeds; cache hits, failures and deterministic answers
//    are free.
//  - Plus: higher AI fair-use limit, more family members, household planning and the
//    compatible-scheme optimizer.
//
// Payment safety:
//  - An entitlement is activated ONLY by a verified webhook event (HMAC-SHA256 over the raw body,
//    constant-time comparison). The client reporting success changes nothing.
//  - Webhook events are processed once (event id is a primary key) inside a transaction.
//  - Order transitions are guarded: PENDING|FAILED -> SUCCEEDED, PENDING -> FAILED,
//    SUCCEEDED -> REFUNDED. Anything else is recorded and ignored.
//  - No card data is ever collected by FairShare. The sandbox moves no money.
import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import { istDate } from "../engine/fields.js";

export class BillingError extends Error {
  constructor(status, code, message) {
    super(message);
    Object.assign(this, { status, code });
  }
}

export const ALWAYS_FREE = [
  "Scheme discovery, official information and government application links",
  "Eligibility results with reasons and citations",
  "Scam and fake-scheme message checker",
  "Scheme conflict warnings",
  "Document checklist and document planner",
  "Unlimited verified (deterministic) assistant answers",
];

export function planCatalog(config) {
  return {
    free: {
      id: "free", name: "FairShare Free", priceInr: 0, periodDays: null,
      entitlements: { aiAssistantDaily: config.PLAN_FREE_AI_DAILY, familyMembers: config.PLAN_FREE_FAMILY_MEMBERS, advancedPortfolio: false, householdPlanning: false, reportExport: false },
    },
    plus: {
      id: "plus", name: "FairShare Plus", priceInr: config.PLAN_PLUS_PRICE_INR, periodDays: config.PLAN_PLUS_PERIOD_DAYS,
      prices: [
        { interval: "monthly", priceInr: config.PLAN_PLUS_PRICE_INR, periodDays: config.PLAN_PLUS_PERIOD_DAYS },
        { interval: "yearly", priceInr: config.PLAN_PLUS_YEARLY_PRICE_INR, periodDays: config.PLAN_PLUS_YEARLY_DAYS },
      ],
      entitlements: { aiAssistantDaily: config.PLAN_PLUS_AI_DAILY, familyMembers: config.PLAN_PLUS_FAMILY_MEMBERS, advancedPortfolio: true, householdPlanning: true, reportExport: true },
      fairUse: `Up to ${config.PLAN_PLUS_AI_DAILY} AI explanations per day (fair use). Verified answers stay unlimited.`,
    },
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LIVE = new Set(["ACTIVE", "CANCELED"]);
const DAY = 864e5;

export function makeBillingService(db, config, { notifications = null, now: clock = () => new Date() } = {}) {
  const plans = planCatalog(config);
  const sandboxAllowed = config.PAYMENTS_PROVIDER === "sandbox" && config.NODE_ENV !== "production";
  // Sandbox secret: configured, or derived from JWT_SECRET outside production (documented).
  const webhookSecret = config.PAYMENT_WEBHOOK_SECRET ?? (sandboxAllowed ? createHmac("sha256", config.JWT_SECRET).update("fairshare-sandbox-webhook").digest("hex") : null);
  const period = (now) => istDate(now).iso;
  const resetsAt = (now) => new Date(Date.parse(`${period(now)}T00:00:00+05:30`) + DAY).toISOString();

  async function notify(userId, dedupeKey, title, body) {
    if (notifications) await notifications.send({ userId, type: "SUBSCRIPTION", dedupeKey, title, body });
  }

  /** Current subscription with lazy expiry (an expired period is closed on read). */
  async function subscriptionOf(userId, now = clock()) {
    const sub = await db.subscription.findUnique({ where: { userId } });
    if (sub && LIVE.has(sub.status) && sub.currentPeriodEnd <= now) {
      const changed = await db.subscription.updateMany({ where: { id: sub.id, status: { in: [...LIVE] }, currentPeriodEnd: { lte: now } }, data: { status: "EXPIRED" } });
      if (changed.count) await notify(userId, `sub-expired:${sub.id}:${sub.currentPeriodEnd.toISOString()}`, "Your FairShare Plus period ended", "You are now on FairShare Free. All scheme information, eligibility checks and scam protection remain free.");
      return { ...sub, status: "EXPIRED" };
    }
    return sub;
  }

  async function entitlements(userId, now = clock()) {
    const sub = await subscriptionOf(userId, now);
    const plan = sub && LIVE.has(sub.status) ? plans[sub.planId] ?? plans.free : plans.free;
    return {
      planId: plan.id, planName: plan.name, entitlements: plan.entitlements,
      subscription: sub ? { status: sub.status, planId: sub.planId, interval: sub.interval, currentPeriodEnd: sub.currentPeriodEnd, cancelAtPeriodEnd: sub.cancelAtPeriodEnd, provider: sub.provider } : null,
    };
  }

  /**
   * Atomically reserve one unit of a daily feature quota. Returns a reservation with release()
   * (idempotent) for when no upstream cost was incurred. Concurrency-safe: the increment and the
   * limit check are one SQL statement guarded by the row lock taken by ON CONFLICT.
   */
  /**
   * Fractional credits. Accounting is done in exact integer half-credit UNITS (1 credit = 2 units),
   * so 0.5-credit requests never accumulate floating-point error. The daily limit is configured in
   * whole credits; `used`/`remaining` are reported in credits (multiples of 0.5, exactly
   * representable). The increment and the limit check are one conditional upsert, so concurrent
   * requests can never overspend.
   * @param {number} units cost in half-credit units (default: one standard request = 2 units)
   */
  async function reserve(userId, feature = "aiAssistant", now = clock(), { units = config.CREDIT_UNITS_STANDARD ?? 2 } = {}) {
    if (!Number.isInteger(units) || units < 0) throw new Error("units must be a non-negative integer");
    const ent = await entitlements(userId, now);
    const limit = ent.entitlements[`${feature}Daily`] ?? 0;
    const limitUnits = limit * 2;
    const p = period(now);
    const base = { feature, limit, period: p, resetsAt: resetsAt(now), planId: ent.planId, units, cost: units / 2, limitUnits };
    if (limit <= 0) return { ok: false, used: 0, usedUnits: 0, remaining: 0, ...base, release: async () => {} };
    if (units === 0) {
      const row = await db.usageCounter.findUnique({ where: { userId_feature_period: { userId, feature, period: p } } });
      const usedUnits = Math.min(row?.usedUnits ?? 0, limitUnits);
      return { ok: true, used: usedUnits / 2, usedUnits, remaining: (limitUnits - usedUnits) / 2, ...base, release: async () => {} };
    }
    const rows = await db.$queryRaw`
      INSERT INTO "UsageCounter" ("userId", "feature", "period", "used", "usedUnits")
      SELECT ${userId}::uuid, ${feature}, ${p}, 1, ${units}::int WHERE ${units}::int <= ${limitUnits}::int
      ON CONFLICT ("userId", "feature", "period") DO UPDATE
        SET "used" = "UsageCounter"."used" + 1, "usedUnits" = "UsageCounter"."usedUnits" + ${units}::int
        WHERE "UsageCounter"."usedUnits" + ${units}::int <= ${limitUnits}::int
      RETURNING "usedUnits"`;
    if (!rows.length) {
      const row = await db.usageCounter.findUnique({ where: { userId_feature_period: { userId, feature, period: p } } });
      const usedUnits = Math.min(row?.usedUnits ?? 0, limitUnits);
      return { ok: false, used: usedUnits / 2, usedUnits, remaining: (limitUnits - usedUnits) / 2, ...base, release: async () => {} };
    }
    let released = false;
    const usedUnits = Number(rows[0].usedUnits);
    return {
      ok: true, used: usedUnits / 2, usedUnits, remaining: Math.max(0, limitUnits - usedUnits) / 2, ...base,
      release: async () => {
        if (released) return;
        released = true;
        await db.$executeRaw`UPDATE "UsageCounter" SET "used" = GREATEST("used" - 1, 0), "usedUnits" = "usedUnits" - ${units}::int WHERE "userId" = ${userId}::uuid AND "feature" = ${feature} AND "period" = ${p} AND "usedUnits" >= ${units}::int`;
      },
    };
  }

  async function usage(userId, now = clock()) {
    const ent = await entitlements(userId, now);
    const row = await db.usageCounter.findUnique({ where: { userId_feature_period: { userId, feature: "aiAssistant", period: period(now) } } });
    const limit = ent.entitlements.aiAssistantDaily;
    const usedUnits = Math.min(row?.usedUnits ?? 0, limit * 2);
    return {
      planId: ent.planId, period: period(now), resetsAt: resetsAt(now),
      features: {
        aiAssistant: {
          used: usedUnits / 2, limit, remaining: (limit * 2 - usedUnits) / 2, usedUnits, limitUnits: limit * 2, requests: row?.used ?? 0,
          unit: "FairShare credits per day",
          costs: { greeting: (config.CREDIT_UNITS_SMALL_TALK ?? 1) / 2, aiConversation: (config.CREDIT_UNITS_STANDARD ?? 2) / 2, offTopicRefusal: 0, failedRequest: 0, verifiedAnswer: 0 },
          note: "Greetings cost 0.5 credit and AI conversations 1 credit. Verified answers, refused off-topic messages and failed requests are free.",
        },
      },
    };
  }

  /** Free users keep entries, conflicts and their own reported totals; the optimizer is Plus. */
  async function gatePortfolio(userId, portfolio) {
    const ent = await entitlements(userId);
    if (ent.entitlements.advancedPortfolio) return { ...portfolio, plan: ent.planId };
    return {
      ...portfolio,
      plan: ent.planId,
      recommendation: { locked: true, reason: "PLUS_FEATURE", message: "The compatible-scheme optimizer is part of FairShare Plus. Your eligibility, conflicts and next steps stay free." },
      totals: { userReported: portfolio.totals.userReported, pendingApplications: portfolio.totals.pendingApplications, note: portfolio.totals.note },
    };
  }

  // ---------------- Payments ----------------
  function requireBilling() {
    if (config.PAYMENTS_PROVIDER === "none") throw new BillingError(503, "BILLING_DISABLED", "Billing is not enabled");
    if (!sandboxAllowed) throw new BillingError(503, "BILLING_PROVIDER_NOT_CONFIGURED", "No live payment provider is configured; the sandbox is disabled in production");
  }

  async function checkout(userId, planId, idempotencyKey, now = clock(), interval = "monthly") {
    requireBilling();
    const plan = plans[planId];
    if (!plan || !plan.priceInr) throw new BillingError(400, "INVALID_PLAN", "Choose a paid plan");
    // Price and period always come from server configuration, never from the client.
    const price = plan.prices?.find((p) => p.interval === interval);
    if (!price) throw new BillingError(400, "INVALID_INTERVAL", "Unsupported billing interval");
    const existing = await db.paymentOrder.findUnique({ where: { userId_idempotencyKey: { userId, idempotencyKey } } });
    if (existing) {
      if (existing.planId !== planId || existing.interval !== interval) throw new BillingError(409, "IDEMPOTENCY_CONFLICT", "This idempotency key was used for a different plan");
      return { order: showOrder(existing), replayed: true, ...sandboxInfo(existing) };
    }
    try {
      const order = await db.paymentOrder.create({ data: { userId, planId, amountPaise: price.priceInr * 100, currency: "INR", status: "PENDING", provider: "sandbox", providerRef: `sbx_ord_${randomUUID()}`, idempotencyKey, interval } });
      return { order: showOrder(order), replayed: false, ...sandboxInfo(order, now) };
    } catch (e) {
      if (e.code === "P2002") return checkout(userId, planId, idempotencyKey, now, interval); // concurrent duplicate: return the winner
      throw e;
    }
  }

  const sandboxInfo = (order) => ({
    provider: "sandbox",
    sandbox: {
      label: "SANDBOX — simulated payment. No real money moves and no card details are collected.",
      completeWith: `POST /api/v1/me/billing/sandbox/orders/${order.id}/complete {"outcome":"success"|"failure"}`,
    },
    governmentFeesNote: "This is a FairShare subscription fee. It is separate from, and never includes, any government application fee.",
  });
  const showOrder = (o) => ({ id: o.id, planId: o.planId, interval: o.interval, amountInr: o.amountPaise / 100, currency: o.currency, status: o.status, provider: o.provider, createdAt: o.createdAt, periodStart: o.periodStart, periodEnd: o.periodEnd });

  const sign = (raw) => createHmac("sha256", webhookSecret).update(raw).digest("hex");
  function verifySignature(raw, signature) {
    if (!webhookSecret || typeof signature !== "string" || !/^[a-f0-9]{64}$/.test(signature)) return false;
    const a = Buffer.from(sign(raw), "hex"), b = Buffer.from(signature, "hex");
    return a.length === b.length && timingSafeEqual(a, b);
  }

  /** Process a provider webhook. `raw` is the exact request body bytes. */
  async function handleWebhook(provider, raw, signature, now = clock()) {
    if (provider !== "sandbox" || !sandboxAllowed) throw new BillingError(404, "NOT_FOUND", "Unknown payment provider");
    if (!raw?.length || !verifySignature(raw, signature)) throw new BillingError(401, "INVALID_SIGNATURE", "Webhook signature verification failed");
    let event;
    try {
      event = JSON.parse(raw.toString("utf8"));
    } catch {
      throw new BillingError(400, "INVALID_PAYLOAD", "Malformed webhook payload");
    }
    if (typeof event?.id !== "string" || !/^[A-Za-z0-9_-]{8,100}$/.test(event.id) || !["payment.succeeded", "payment.failed", "payment.refunded"].includes(event.type) || typeof event.data?.orderId !== "string")
      throw new BillingError(400, "INVALID_PAYLOAD", "Unsupported webhook event");
    try {
      return await db.$transaction(async (tx) => {
        await tx.paymentEvent.create({ data: { id: event.id, provider, type: event.type, orderId: UUID.test(event.data.orderId) ? event.data.orderId : null, outcome: "PROCESSING" } });
        const outcome = await applyEvent(tx, event, now);
        await tx.paymentEvent.update({ where: { id: event.id }, data: { outcome: outcome.result } });
        return { duplicate: false, ...outcome };
      });
    } catch (e) {
      if (e.code === "P2002") return { duplicate: true, result: "ALREADY_PROCESSED" };
      throw e;
    }
  }

  async function applyEvent(tx, event, now) {
    const rows = UUID.test(event.data.orderId) ? await tx.$queryRaw`SELECT id FROM "PaymentOrder" WHERE id = ${event.data.orderId}::uuid FOR UPDATE` : [];
    if (!rows.length) return { result: "UNKNOWN_ORDER" };
    const order = await tx.paymentOrder.findUnique({ where: { id: event.data.orderId } });
    const plan = plans[order.planId];
    if (event.type === "payment.failed") {
      if (order.status !== "PENDING") return { result: `IGNORED_${order.status}` };
      await tx.paymentOrder.update({ where: { id: order.id }, data: { status: "FAILED" } });
      return { result: "ORDER_FAILED", userId: order.userId };
    }
    if (event.type === "payment.succeeded") {
      if (!["PENDING", "FAILED"].includes(order.status)) return { result: `IGNORED_${order.status}` };
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${order.userId}::uuid FOR UPDATE`;
      const sub = await tx.subscription.findUnique({ where: { userId: order.userId } });
      // Renewal while active extends from the current end; otherwise a new period starts now.
      const start = sub && LIVE.has(sub.status) && sub.currentPeriodEnd > now && sub.planId === order.planId ? sub.currentPeriodEnd : now;
      const periodDays = plan.prices?.find((p) => p.interval === order.interval)?.periodDays ?? plan.periodDays;
      const end = new Date(start.getTime() + periodDays * DAY);
      await tx.paymentOrder.update({ where: { id: order.id }, data: { status: "SUCCEEDED", periodStart: start, periodEnd: end } });
      const data = { planId: order.planId, interval: order.interval, status: "ACTIVE", currentPeriodEnd: end, cancelAtPeriodEnd: false, provider: order.provider };
      await tx.subscription.upsert({ where: { userId: order.userId }, create: { userId: order.userId, currentPeriodStart: start, ...data }, update: { ...data, ...(start === now ? { currentPeriodStart: start } : {}) } });
      await tx.auditLog.create({ data: { actorId: order.userId, action: "SUBSCRIPTION_ACTIVATED", target: `order:${order.id}`, meta: { planId: order.planId, periodEnd: end.toISOString(), provider: order.provider } } });
      return { result: "SUBSCRIPTION_ACTIVE", userId: order.userId, periodEnd: end };
    }
    // payment.refunded
    if (order.status !== "SUCCEEDED") return { result: `IGNORED_${order.status}` };
    await tx.paymentOrder.update({ where: { id: order.id }, data: { status: "REFUNDED" } });
    const sub = await tx.subscription.findUnique({ where: { userId: order.userId } });
    if (sub && LIVE.has(sub.status) && order.periodStart && order.periodEnd) {
      // Remove exactly the period this order paid for.
      const length = order.periodEnd.getTime() - order.periodStart.getTime();
      const end = new Date(sub.currentPeriodEnd.getTime() - length);
      await tx.subscription.update({ where: { id: sub.id }, data: end <= now ? { status: "REVOKED", currentPeriodEnd: now } : { currentPeriodEnd: end } });
    }
    await tx.auditLog.create({ data: { actorId: order.userId, action: "SUBSCRIPTION_REFUNDED", target: `order:${order.id}`, meta: { provider: order.provider } } });
    return { result: "ORDER_REFUNDED", userId: order.userId };
  }

  /** Sandbox only: simulate the provider calling our webhook (same verification path). */
  async function sandboxComplete(userId, orderId, outcome, now = clock()) {
    requireBilling();
    const order = await db.paymentOrder.findFirst({ where: { id: orderId, userId } });
    if (!order) throw new BillingError(404, "NOT_FOUND", "Order not found");
    const type = { success: "payment.succeeded", failure: "payment.failed", refund: "payment.refunded" }[outcome];
    const raw = Buffer.from(JSON.stringify({ id: `sbx_evt_${randomUUID()}`, type, data: { orderId } }));
    const r = await handleWebhook("sandbox", raw, sign(raw), now);
    if (r.result === "SUBSCRIPTION_ACTIVE") await notify(userId, `sub-active:${orderId}`, "FairShare Plus is active (sandbox)", `Your simulated payment succeeded. Plus is active until ${r.periodEnd.toISOString().slice(0, 10)}.`);
    return { ...r, label: "SANDBOX — simulated payment event" };
  }

  async function cancel(userId, now = clock()) {
    const sub = await subscriptionOf(userId, now);
    if (!sub || !LIVE.has(sub.status)) throw new BillingError(409, "NO_ACTIVE_SUBSCRIPTION", "You have no active subscription");
    await db.subscription.update({ where: { id: sub.id }, data: { status: "CANCELED", cancelAtPeriodEnd: true } });
    return entitlements(userId, now);
  }
  async function resume(userId, now = clock()) {
    const sub = await subscriptionOf(userId, now);
    if (!sub || sub.status !== "CANCELED") throw new BillingError(409, "NOT_CANCELED", "There is no cancelled subscription to resume");
    await db.subscription.update({ where: { id: sub.id }, data: { status: "ACTIVE", cancelAtPeriodEnd: false } });
    return entitlements(userId, now);
  }

  async function history(userId) {
    const orders = await db.paymentOrder.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 50 });
    return { orders: orders.map(showOrder) };
  }

  /** Admin/dev testing: grant a plan for N days without payment (audit-logged by the route). */
  async function grant(userId, planId, days, now = clock()) {
    if (!plans[planId] || planId === "free") throw new BillingError(400, "INVALID_PLAN", "Unknown paid plan");
    const end = new Date(now.getTime() + days * DAY);
    const data = { planId, status: "ACTIVE", currentPeriodStart: now, currentPeriodEnd: end, cancelAtPeriodEnd: false, provider: "admin_grant" };
    await db.subscription.upsert({ where: { userId }, create: { userId, ...data }, update: data });
    return entitlements(userId, now);
  }

  /** Nightly: close ended periods so notifications and analytics stay accurate. */
  async function expireDue(now = clock()) {
    const due = await db.subscription.findMany({ where: { status: { in: [...LIVE] }, currentPeriodEnd: { lte: now } }, select: { userId: true } });
    for (const s of due) await subscriptionOf(s.userId, now);
    return { expired: due.length };
  }

  return { plans: () => ({ plans: Object.values(plans), alwaysFree: ALWAYS_FREE, currency: "INR", pricingNote: "Prices are configurable product hypotheses, not validated pricing." }), entitlements, reserve, usage, gatePortfolio, checkout, handleWebhook, sandboxComplete, cancel, resume, history, grant, expireDue, sign, sandboxAllowed: () => sandboxAllowed };
}
