// Public scheme endpoints (no personal data stored).
import { Router } from "express";
import { z } from "zod";
import { ApiError, ok, validate } from "../../http.js";
import { profileSchema } from "../../engine/fields.js";
import { evaluateAll, rankEligible, classify } from "../../engine/insights.js";
import { NEEDS_INFO } from "../../engine/eligibility.js";
import { DOCUMENTS } from "../../data/documents.js";
import { limiter } from "../citizen/routes.js";
import { applicationRoute, APPLICATION_LINKS } from "../../data/application-links.js";
import { isBankEnrolledScheme, worthCheckingEntry } from "../../data/locations-and-institutions.js";

const schemeId = z.string().regex(/^[a-z0-9_]{2,60}$/);

export function publicScheme(s) {
  const application = applicationRoute(s.id, s.applicationLinkCheck);
  return {
    id: s.id, name: s.name, description: s.description, ministry: s.ministry, level: s.level, state: s.state,
    categories: s.categories, sourceUrl: s.sourceUrl,
    // Only an audited, working official link is offered as the application URL.
    applicationUrl: APPLICATION_LINKS[s.id] ? application.url : s.applicationUrl, application, status: s.status, deadline: s.deadline,
    bankEnrolled: isBankEnrolledScheme(s),
    worthCheckingReason: worthCheckingEntry(s)?.reason ?? null,
    verification: {
      reviewStatus: "APPROVED", humanVerified: s.version.humanVerified, humanVerifiedAt: s.version.humanVerifiedAt, completeness:s.version.assurance?.completeness ?? "UNKNOWN", knownGaps:s.version.assurance?.knownGaps ?? [], verificationMethod:s.version.assurance?.verificationMethod ?? "UNSPECIFIED", ruleVersion: s.version.version, origin: s.version.origin, reviewedAt: s.version.reviewedAt,
      lastVerifiedAt: s.lastVerifiedAt, sourceStatus: s.sourceStatus ?? "UNCHECKED", sourceCheckedAt: s.sourceCheckedAt, sourceChangedAt: s.sourceChangedAt,
      reviewRequired: s.sourceStatus === "REVIEW_REQUIRED",
    },
    applicationWindow: s.version.assurance?.applicationWindow ?? {status:"UNKNOWN"},
    benefits: s.version.benefits,
  };
}

const commentBody = z.strictObject({
  body: z.string().trim().min(2, "Comment must be at least 2 characters").max(800, "Comment must be 800 characters or fewer"),
});
const commentIdSchema = z.uuid();

export function schemeRoutes({ store, sources, dataGov, config, db, auth }) {
  const r = Router();
  const get = async (id) => {
    if (!schemeId.safeParse(id).success) throw new ApiError(404, "NOT_FOUND", "Scheme not found");
    const s = await store.getScheme(id);
    if (!s?.version) throw new ApiError(404, "NOT_FOUND", "Scheme not found or not yet verified");
    return s;
  };

  const listQuery = z.strictObject({ category: z.string().max(40).optional(), search: z.string().trim().max(100).optional() });
  r.get("/", async (req, res) => {
    const q = listQuery.safeParse(req.query);
    if (!q.success) throw new ApiError(400, "VALIDATION_ERROR", "Invalid query");
    let list = await store.activeSchemes();
    if (q.data.category) list = list.filter((s) => s.categories.includes(q.data.category));
    if (q.data.search) {
      const t = q.data.search.toLowerCase();
      list = list.filter((s) => `${s.name} ${s.description} ${s.ministry}`.toLowerCase().includes(t));
    }
    ok(res, {
      items: list.map(publicScheme),
      total: list.length,
      categories: [...new Set((await store.activeSchemes()).flatMap((s) => s.categories))].sort(),
      worthCheckingNow: list.map(worthCheckingEntry).filter(Boolean),
    });
  });

  r.get("/:id", async (req, res) => {
    const s = await get(req.params.id);
    ok(res, {
      ...publicScheme(s),
      eligibilityRules: s.version.rules,
      documents: s.version.documents.map((d) => ({ ...d, name: DOCUMENTS[d.docType]?.name ?? d.docType, alternatives: (d.alternatives ?? []).map((a) => ({ docType: a, name: DOCUMENTS[a]?.name ?? a })), howToGet: DOCUMENTS[d.docType]?.howToGet ?? [], officialLinks: DOCUMENTS[d.docType]?.officialLinks ?? [], citationStatus: d.citation ? "OFFICIAL_SOURCE" : "GENERAL_GUIDANCE" })),
      procedure: s.version.procedure,
      compatibility: s.version.compatibility,
      caveats: s.version.caveats,
      disclaimer: "Rules are encoded from the official source shown. Final eligibility and approval are decided by the implementing authority.",
    });
  });

  // Live freshness check against the official page (cached per FRESHNESS_CACHE_MINUTES).
  r.post("/:id/freshness", limiter(60_000, 10, false), async (req, res) => {
    const s = await get(req.params.id);
    const force = req.query.force === "true" && config.NODE_ENV !== "production";
    // Default: wait at most 4 s for the live check, otherwise return reviewed local data (refreshing:true).
    const waitMs = req.query.wait === "full" ? null : 4000;
    ok(res, await sources.checkFreshness(s, { force, waitMs }));
  });

  r.get("/:id/open-data", limiter(60_000, 20, false), async (req, res) => {
    const s = await get(req.params.id);
    try {
      const short = s.name.replace(/\s*\(.*\)$/, "");
      ok(res, { source: "data.gov.in", ...(await dataGov.datasets(short, 5)) });
    } catch (e) {
      ok(res, { source: "data.gov.in", available: false, reason: e.code ?? "UNAVAILABLE", items: [] });
    }
  });

  r.get("/:id/comments", limiter(60_000, 60, false), async (req, res) => {
    const s = await get(req.params.id);
    const items = db?.schemeComment
      ? await db.schemeComment.findMany({
          where: { schemeId: s.id },
          orderBy: { createdAt: "desc" },
          take: 50,
          select: { id: true, schemeId: true, authorName: true, body: true, createdAt: true },
        })
      : [];
    ok(res, { items, total: items.length });
  });

  const requireAuth = auth ?? ((req, res, next) => next(new ApiError(401, "UNAUTHORIZED", "Authentication required")));

  r.post("/:id/comments", requireAuth, limiter(60_000, 15, true), validate(commentBody), async (req, res) => {
    const s = await get(req.params.id);
    const comment = await db.schemeComment.create({
      data: {
        schemeId: s.id,
        userId: req.user.id,
        authorName: req.user.name,
        body: req.body.body,
      },
      select: { id: true, schemeId: true, authorName: true, body: true, createdAt: true },
    });
    ok(res, { comment }, "Comment posted", 201);
  });

  r.delete("/:id/comments/:commentId", requireAuth, async (req, res) => {
    if (!commentIdSchema.safeParse(req.params.commentId).success) {
      throw new ApiError(404, "NOT_FOUND", "Comment not found");
    }
    const s = await get(req.params.id);
    const deleted = await db.schemeComment.deleteMany({
      where: { id: req.params.commentId, schemeId: s.id, userId: req.user.id },
    });
    if (!deleted.count) throw new ApiError(404, "NOT_FOUND", "Comment not found");
    ok(res, { deleted: true });
  });

  return r;
}

/** Anonymous eligibility check ("checking for someone else"). Nothing is stored. */
export function checkRoutes({ store }) {
  const r = Router();
  const body = z.strictObject({ facts: profileSchema, includeNeedsInfo: z.boolean().default(true) });
  r.post("/check", limiter(60_000, 30, false), validate(body), async (req, res) => {
    const evaluations = evaluateAll(await store.activeSchemes(), req.body.facts);
    const eligible = rankEligible(evaluations.filter((e) => classify(e.scheme, e.result) === "ELIGIBLE_CONFIRMED"));
    const toConfirm = evaluations.filter((e) => ["ELIGIBLE_TO_CONFIRM", "STALE_REVIEW"].includes(classify(e.scheme, e.result)));
    const needs = evaluations.filter((e) => e.result.status === NEEDS_INFO);
    // Schemes the person is NOT eligible for are deliberately not listed as recommendations.
    ok(res, {
      stored: false,
      eligible: eligible.map(({ scheme, result, relevance }) => ({ id: scheme.id, name: scheme.name, documentReadiness: result.documentReadiness.status, missingDocuments: result.documentReadiness.missing.map((m) => m.docType), reasons: result.rules.filter((l) => l.result === "PASS").map((l) => ({ label: l.label, citation: l.citation })), relevance })),
      eligibleToConfirm: toConfirm.map(({ scheme, result }) => ({ id: scheme.id, name: scheme.name, knownGaps: result.assurance.knownGaps, note: "Modelled rules pass; some official conditions are not modelled or the source is under review." })),
      needsMoreInformation: req.body.includeNeedsInfo ? needs.map(({ scheme, result }) => ({ id: scheme.id, name: scheme.name, questions: result.missingInformation })) : [],
      notEligibleCount: evaluations.filter((e) => e.result.status === "NOT_ELIGIBLE").length,
      disclaimer: "Policy eligibility from official rules only; approval is decided by the government office.",
    });
  });
  return r;
}
