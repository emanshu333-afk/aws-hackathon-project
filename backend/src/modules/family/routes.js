// Household members (mounted at /me/family, behind authentication). Ownership by construction:
// every lookup is scoped to req.user.id, and a foreign member id is indistinguishable from a
// missing one (404).
import { Router } from "express";
import { z } from "zod";
import { ApiError, ok, validate } from "../../http.js";
import { evaluateAll, classify } from "../../engine/insights.js";
import { conflictReport } from "../../engine/conflicts.js";
import { buildPortfolio } from "../../engine/portfolio.js";
import { memberCreateSchema, memberPatchSchema, FamilyError } from "../../services/family.js";
import { limiter } from "../citizen/routes.js";

const uuid = z.uuid();

export function familyRoutes({ family, citizen, billing }) {
  const r = Router();
  const fail = (e) => {
    if (!(e instanceof FamilyError)) throw e;
    if (e.code === "MEMBER_LIMIT") throw new ApiError(402, "PLAN_LIMIT", e.message);
    throw new ApiError(422, e.code, e.message, e.fields.map((f) => ({ field: `facts.${f}`, message: "Not collected for this member" })));
  };
  const memberCtx = async (req) => {
    if (!uuid.safeParse(req.params.id).success) throw new ApiError(404, "NOT_FOUND", "Family member not found");
    const ctx = await citizen.planningContext(req.user.id, { memberId: req.params.id });
    if (!ctx) throw new ApiError(404, "NOT_FOUND", "Family member not found");
    return ctx;
  };
  const show = (m) => ({ ...m, facts: m.facts });

  r.get("/", async (req, res) => {
    const [members, ent] = await Promise.all([family.list(req.user.id), billing.entitlements(req.user.id)]);
    ok(res, { members, limit: ent.entitlements.familyMembers, planId: ent.planId });
  });
  r.post("/", limiter(60_000, 20), validate(memberCreateSchema), async (req, res) => {
    const ent = await billing.entitlements(req.user.id);
    try {
      const m = await family.create(req.user.id, req.body, { limit: ent.entitlements.familyMembers });
      // First evaluation records snapshots only (no notification), like a new account holder profile.
      await citizen.reevaluateMember(req.user.id, m, (await citizen.getProfile(req.user.id)).profile);
      ok(res, show(m), "Family member added", 201);
    } catch (e) {
      fail(e);
    }
  });
  r.get("/:id", async (req, res) => {
    if (!uuid.safeParse(req.params.id).success) throw new ApiError(404, "NOT_FOUND", "Family member not found");
    const m = await family.get(req.user.id, req.params.id);
    if (!m) throw new ApiError(404, "NOT_FOUND", "Family member not found");
    ok(res, show(m));
  });
  r.patch("/:id", validate(memberPatchSchema), async (req, res) => {
    if (!uuid.safeParse(req.params.id).success) throw new ApiError(404, "NOT_FOUND", "Family member not found");
    try {
      const m = await family.update(req.user.id, req.params.id, req.body);
      if (!m) throw new ApiError(404, "NOT_FOUND", "Family member not found");
      const { newlyEligible } = await citizen.reevaluateMember(req.user.id, m, (await citizen.getProfile(req.user.id)).profile);
      ok(res, { ...show(m), newlyEligible }, "Family member updated");
    } catch (e) {
      fail(e);
    }
  });
  r.delete("/:id", async (req, res) => {
    if (!uuid.safeParse(req.params.id).success || !(await family.remove(req.user.id, req.params.id))) throw new ApiError(404, "NOT_FOUND", "Family member not found");
    ok(res, null, "Family member and their data deleted");
  });

  // Per-member views use ONLY that member's facts (plus inherited household facts, listed).
  r.get("/:id/eligibility", async (req, res) => {
    const ctx = await memberCtx(req);
    ok(res, {
      subject: ctx.subject,
      results: evaluateAll(ctx.schemes, ctx.profile, { now: ctx.now }).map(({ scheme, result }) => ({ schemeId: scheme.id, name: scheme.name, status: result.status, category: classify(scheme, result), failed: result.failed.map((l) => ({ label: l.label, citation: l.citation })), missingInformation: result.missingInformation, documentReadiness: result.documentReadiness.status, application: result.application })),
      disclaimer: "Policy eligibility from official rules for this family member only. Final approval is decided by the government office.",
    });
  });
  r.get("/:id/conflicts", async (req, res) => {
    const ctx = await memberCtx(req);
    ok(res, { subject: ctx.subject, ...conflictReport(evaluateAll(ctx.schemes, ctx.profile, { now: ctx.now }), ctx) });
  });
  r.get("/:id/portfolio", async (req, res) => {
    const ctx = await memberCtx(req);
    ok(res, { subject: ctx.subject, ...(await billing.gatePortfolio(req.user.id, buildPortfolio(evaluateAll(ctx.schemes, ctx.profile, { now: ctx.now }), ctx))) });
  });
  return r;
}

/** Household-wide plan (Plus): one portfolio per person, never merged into a single total. */
export function householdRoutes({ family, citizen, billing }) {
  const r = Router();
  r.get("/plan", limiter(60_000, 30), async (req, res) => {
    const ent = await billing.entitlements(req.user.id);
    if (!ent.entitlements.householdPlanning) throw new ApiError(402, "PLUS_REQUIRED", "Household planning is part of FairShare Plus. Each member's eligibility stays free under /me/family/{id}/eligibility.");
    const members = await family.list(req.user.id);
    const people = [{ memberId: null }, ...members.map((m) => ({ memberId: m.id }))];
    const plans = [];
    for (const p of people) {
      const ctx = await citizen.planningContext(req.user.id, p);
      const portfolio = buildPortfolio(evaluateAll(ctx.schemes, ctx.profile, { now: ctx.now }), ctx);
      plans.push({ subject: ctx.subject, recommended: portfolio.recommendation.selected, excluded: portfolio.recommendation.excluded, conflicts: portfolio.conflicts, totals: portfolio.totals, nextActions: portfolio.entries.flatMap((e) => e.nextActions.map((a) => ({ schemeId: e.schemeId, ...a }))).slice(0, 10) });
    }
    ok(res, { people: plans, note: "Each person's amounts are shown separately and are never added into one household figure, because combinability across members is not stated in the official sources." });
  });
  return r;
}
