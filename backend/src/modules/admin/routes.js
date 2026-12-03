// Administrative review & operations. Mounted behind authenticated + roles("ADMIN").
import { Router } from "express";
import { z } from "zod";
import { ApiError, ok, validate } from "../../http.js";
import { hostAllowed } from "../../lib/fetcher.js";
import { normalizeText } from "../../lib/fetcher.js";
import { citationsOf } from "../../services/sources.js";
import { humanReviewItems } from "../../services/review-queue.js";
import { unitEconomics } from "../../services/economics.js";

export function adminRoutes({ db, config, store, ingestion, citizen, ai, dataGov, translator, economics, billing, notifications, catalog = null, ukCatalog = null, linkAudit = null, documents = null }) {
  const r = Router();
  const uuid = z.uuid();

  r.get("/review-queue", async (req, res) => ok(res, await store.reviewQueue()));

  r.get("/rule-versions/:id", async (req, res) => {
    if (!uuid.safeParse(req.params.id).success) throw new ApiError(404, "NOT_FOUND", "Version not found");
    const v = await db.schemeRuleVersion.findUnique({ where: { id: req.params.id }, include: { scheme: { select: { name: true, activeVersionId: true } } } });
    if (!v) throw new ApiError(404, "NOT_FOUND", "Version not found");
    // Re-check every quote against the latest stored snapshot of its source.
    const byUrl = citationsOf(v);
    const quoteCheck = [];
    for (const [url, quotes] of byUrl) {
      const snap = await db.sourceSnapshot.findFirst({ where: { url }, orderBy: { fetchedAt: "desc" }, select: { text: true, fetchedAt: true } });
      const norm = snap ? normalizeText(snap.text) : null;
      for (const q of quotes) quoteCheck.push({ url, quote: q, foundInLatestSnapshot: norm ? norm.includes(normalizeText(q)) : null, snapshotAt: snap?.fetchedAt ?? null });
    }
    const active = v.scheme.activeVersionId && v.scheme.activeVersionId !== v.id ? await db.schemeRuleVersion.findUnique({ where: { id: v.scheme.activeVersionId }, select: { id: true, version: true, rules: true } }) : null;
    ok(res, { ...v, quoteCheck, activeVersion: active });
  });

  const decision = z.strictObject({ notes: z.string().max(2000).optional() });
  r.post("/rule-versions/:id/approve", validate(decision), async (req, res) => {
    if (!uuid.safeParse(req.params.id).success) throw new ApiError(404, "NOT_FOUND", "Version not found");
    try {
      const v = await store.approve(req.params.id, req.user.id, req.body.notes);
      if (!v) throw new ApiError(409, "CONFLICT", "Version is not pending review");
      ok(res, { id: v.id, schemeId: v.schemeId, version: v.version, status: v.status }, "Rules approved and activated");
    } catch (e) {
      if (e.code === "INVALID_RULES") throw new ApiError(422, "INVALID_RULES", e.message);
      throw e;
    }
  });
  r.post("/rule-versions/:id/reject", validate(decision), async (req, res) => {
    if (!uuid.safeParse(req.params.id).success) throw new ApiError(404, "NOT_FOUND", "Version not found");
    if (!(await store.reject(req.params.id, req.user.id, req.body.notes ?? "Rejected"))) throw new ApiError(409, "CONFLICT", "Version is not pending review");
    ok(res, null, "Rejected");
  });

  // A real team member confirms an APPROVED version against the official source.
  r.post("/rule-versions/:id/human-verify", validate(decision), async (req, res) => {
    if (!uuid.safeParse(req.params.id).success) throw new ApiError(404, "NOT_FOUND", "Version not found");
    const v = await store.humanVerify(req.params.id, req.user.id, req.body.notes).catch(err=>{if(err.code==="CORROBORATION_REQUIRED")throw new ApiError(422,err.code,err.message);throw err;});
    if (!v) throw new ApiError(409, "CONFLICT", "Only approved versions can be human-verified");
    ok(res, { id: v.id, schemeId: v.schemeId, version: v.version, humanVerifiedAt: v.humanVerifiedAt }, "Marked as human-verified");
  });
  // Rule-by-rule checklist for the team: passage, structured condition, source URL, open questions.
  r.get("/human-review-queue", async (req, res) => ok(res, await humanReviewItems(db)));
  // Source changes that need a human look (created by freshness checks).
  r.get("/source-review-tasks", async (req, res) =>
    ok(res, await db.scheme.findMany({ where: { sourceStatus: "REVIEW_REQUIRED" }, select: { id: true, name: true, sourceUrl: true, sourceChangedAt: true, sourceCheckedAt: true, activeVersionId: true } })),
  );

  r.get("/schemes", async (req, res) =>
    ok(res, await db.scheme.findMany({ orderBy: { id: "asc" }, select: { id: true, name: true, status: true, sourceUrl: true, sourceStatus: true, lastVerifiedAt: true, sourceCheckedAt: true, activeVersion: { select: { version: true, status: true, origin: true } }, _count: { select: { versions: true } } } })),
  );
  r.get("/schemes/:id/versions", async (req, res) =>
    ok(res, await db.schemeRuleVersion.findMany({ where: { schemeId: String(req.params.id) }, orderBy: { version: "desc" }, select: { id: true, version: true, status: true, origin: true, confidence: true, reviewNotes: true, createdAt: true, reviewedAt: true } })),
  );

  const ingestBody = z.strictObject({ urls: z.array(z.url().max(2048)).max(20).optional() });
  r.post("/ingestion/run", validate(ingestBody), async (req, res) => {
    if (req.body.urls?.some((u) => !hostAllowed(new URL(u).hostname, config.ALLOWED_SOURCE_DOMAINS)))
      throw new ApiError(400, "DOMAIN_NOT_ALLOWED", `Only official domains (${config.ALLOWED_SOURCE_DOMAINS.join(", ")}) can be ingested`);
    if (ingestion.isRunning()) throw new ApiError(409, "CONFLICT", "An ingestion run is already in progress");
    // Long-running: start in background and return the run id immediately.
    const started = ingestion.run({ trigger: "admin", urls: req.body.urls });
    started.catch(() => {});
    const run = await db.ingestionRun.findFirst({ orderBy: { startedAt: "desc" }, select: { id: true, status: true, startedAt: true } });
    ok(res, run, "Ingestion started", 202);
  });
  r.get("/ingestion/runs", async (req, res) => ok(res, await db.ingestionRun.findMany({ orderBy: { startedAt: "desc" }, take: 20 })));

  const reevalBody = z.strictObject({ asOf: z.iso.date().optional() });
  r.post("/reevaluate", validate(reevalBody), async (req, res) => {
    if (req.body.asOf && config.NODE_ENV === "production") throw new ApiError(400, "VALIDATION_ERROR", "asOf is only available outside production (demo time travel)");
    const now = req.body.asOf ? new Date(`${req.body.asOf}T06:00:00Z`) : new Date();
    ok(res, await citizen.reevaluateAll({ now }), "Re-evaluation complete");
  });

  r.get("/health", async (req, res) => {
    const [pending, schemes, lastRun] = await Promise.all([
      db.schemeRuleVersion.count({ where: { status: "PENDING_REVIEW" } }),
      db.scheme.count({ where: { activeVersionId: { not: null } } }),
      db.ingestionRun.findFirst({ orderBy: { startedAt: "desc" }, select: { status: true, startedAt: true, finishedAt: true, trigger: true } }),
    ]);
    ok(res, { ai: ai.stats(), dataGov: dataGov.stats(), translation: translator.providers(), activeSchemes: schemes, pendingReviews: pending, lastIngestion: lastRun });
  });

  r.get("/audit-log", async (req, res) => ok(res, await db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 100 })));

  // ---------------- AI economics & monetisation ----------------
  r.get("/economics", async (req, res) => {
    const days = z.coerce.number().int().min(1).max(365).default(30).safeParse(req.query.days);
    if (!days.success) throw new ApiError(400, "VALIDATION_ERROR", "days must be 1-365");
    ok(res, await economics.report({ days: days.data }));
  });
  const ueBody = z.strictObject(Object.fromEntries(["priceInr", "paymentFeePct", "taxPct", "conversionRatePct", "aiRequestsPerFreeUserMonth", "aiRequestsPerPlusUserMonth", "infraCostPerUserMonthInr", "fixedMonthlyCostInr", "aiCostPerRequestInr"].map((k) => [k, z.number().min(0).max(1e7).optional()])));
  r.post("/economics/unit", validate(ueBody), async (req, res) => {
    const measured = (await economics.report({ days: 30 })).measuredAiCostPerRequestInr;
    const aiCostPerRequestInr = req.body.aiCostPerRequestInr ?? measured;
    ok(res, unitEconomics({ priceInr: config.PLAN_PLUS_PRICE_INR, ...req.body, aiCostPerRequestInr, aiCostSource: req.body.aiCostPerRequestInr != null ? "PROVIDED" : measured != null ? "MEASURED_LAST_30_DAYS" : undefined }));
  });
  const grantBody = z.strictObject({ planId: z.enum(["plus"]), days: z.number().int().min(1).max(366), reason: z.string().trim().min(3).max(200) });
  r.post("/users/:id/subscription", validate(grantBody), async (req, res) => {
    if (!uuid.safeParse(req.params.id).success || !(await db.user.findUnique({ where: { id: req.params.id }, select: { id: true } }))) throw new ApiError(404, "NOT_FOUND", "User not found");
    const out = await billing.grant(req.params.id, req.body.planId, req.body.days);
    await db.auditLog.create({ data: { actorId: req.user.id, action: "SUBSCRIPTION_GRANTED", target: `user:${req.params.id}`, meta: { planId: req.body.planId, days: req.body.days, reason: req.body.reason } } });
    ok(res, out, "Plan granted for testing (no payment)");
  });
  const jobBody = z.strictObject({ asOf: z.iso.date().optional() });
  r.post("/notifications/run-reminders", validate(jobBody), async (req, res) => {
    if (req.body.asOf && config.NODE_ENV === "production") throw new ApiError(400, "VALIDATION_ERROR", "asOf is only available outside production");
    const now = req.body.asOf ? new Date(`${req.body.asOf}T06:00:00Z`) : new Date();
    ok(res, { reminders: await notifications.runReminders({ now }), subscriptions: await billing.expireDue(now) });
  });
  // ---------------- Live catalogue (authorised manual refresh) ----------------
  const syncBody = z.strictObject({ force: z.boolean().default(false), wait: z.boolean().default(false), country: z.enum(["IN", "GB", "ALL"]).default("IN") });
  r.post("/catalog/sync", validate(syncBody), async (req, res) => {
    if (!catalog) throw new ApiError(503, "UNAVAILABLE", "Catalogue service unavailable");
    await db.auditLog.create({ data: { actorId: req.user.id, action: "CATALOG_SYNC_REQUESTED", target: "catalog", meta: { force: req.body.force, country: req.body.country } } });
    if (req.body.country === "GB") {
      if (!ukCatalog?.enabled()) throw new ApiError(503, "SOURCE_NOT_CONFIGURED", "UK pilot sync is disabled");
      const ukJob = ukCatalog.sync({ trigger: "uk_manual" });
      if (req.body.wait) return ok(res, await ukJob);
      ukJob.catch(() => {});
      return ok(res, { status: "STARTED", country: "GB", note: "UK browse pilot sync started." }, "UK catalogue sync started");
    }
    if (!catalog.enabled()) throw new ApiError(503, "SOURCE_NOT_CONFIGURED", "data.gov.in access is not configured");
    const job = catalog.sync({ trigger: "manual", force: req.body.force }).then(async (r) => {
      if (req.body.country === "ALL" && ukCatalog?.enabled()) await ukCatalog.sync({ trigger: "uk_manual" }).catch(() => {});
      return r;
    });
    if (req.body.wait) return ok(res, await job);
    job.catch(() => {});
    ok(res, { status: "STARTED", note: "Synchronisation runs in the background. Poll GET /api/v1/catalog/status." }, "Catalogue sync started");
  });
  r.post("/documents/cleanup-expired", async (req, res) => {
    if (!documents?.cleanupExpiredExtractions) throw new ApiError(503, "UNAVAILABLE", "Document cleanup unavailable");
    ok(res, await documents.cleanupExpiredExtractions(), "Expired pending uploads cleaned");
  });
  r.post("/links/audit", async (req, res) => {
    if (!linkAudit) throw new ApiError(503, "UNAVAILABLE", "Link audit unavailable");
    ok(res, await linkAudit.run());
  });
  return r;
}
