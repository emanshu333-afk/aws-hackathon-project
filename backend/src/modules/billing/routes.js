// Billing endpoints.
//   Public:  GET /billing/plans, POST /billing/webhooks/:provider (signature-verified raw body)
//   Citizen: /me/billing/* (entitlements, usage, checkout, cancel/resume, history, sandbox completion)
import { Router } from "express";
import { z } from "zod";
import { ApiError, ok, validate } from "../../http.js";
import { BillingError } from "../../services/billing.js";
import { limiter } from "../citizen/routes.js";

const wrap = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (e) {
    if (e instanceof BillingError) throw new ApiError(e.status, e.code, e.message);
    throw e;
  }
};

export function publicBillingRoutes({ billing }) {
  const r = Router();
  r.get("/plans", (req, res) => ok(res, billing.plans()));
  r.post("/webhooks/:provider", wrap(async (req, res) => {
    const out = await billing.handleWebhook(String(req.params.provider), req.rawBody, req.get("X-FairShare-Signature"));
    ok(res, { received: true, duplicate: out.duplicate, result: out.result });
  }));
  return r;
}

export function citizenBillingRoutes({ billing }) {
  const r = Router();
  r.get("/", wrap(async (req, res) => {
    const [ent, usage] = await Promise.all([billing.entitlements(req.user.id), billing.usage(req.user.id)]);
    ok(res, { ...ent, usage, plans: billing.plans() });
  }));
  r.get("/usage", wrap(async (req, res) => ok(res, await billing.usage(req.user.id))));
  r.get("/history", wrap(async (req, res) => ok(res, await billing.history(req.user.id))));
  const checkoutBody = z.strictObject({ planId: z.enum(["plus"]), interval: z.enum(["monthly", "yearly"]).default("monthly"), idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{8,80}$/) });
  r.post("/checkout", limiter(60_000, 10), validate(checkoutBody), wrap(async (req, res) => ok(res, await billing.checkout(req.user.id, req.body.planId, req.body.idempotencyKey, undefined, req.body.interval), "Payment order created", 201)));
  r.post("/cancel", wrap(async (req, res) => ok(res, await billing.cancel(req.user.id), "Subscription will not renew; Plus stays active until the end of the paid period")));
  r.post("/resume", wrap(async (req, res) => ok(res, await billing.resume(req.user.id), "Subscription resumed")));
  const sandboxBody = z.strictObject({ outcome: z.enum(["success", "failure", "refund"]) });
  r.post("/sandbox/orders/:id/complete", limiter(60_000, 20), validate(sandboxBody), wrap(async (req, res) => {
    if (!z.uuid().safeParse(req.params.id).success) throw new ApiError(404, "NOT_FOUND", "Order not found");
    ok(res, await billing.sandboxComplete(req.user.id, req.params.id, req.body.outcome));
  }));
  return r;
}
