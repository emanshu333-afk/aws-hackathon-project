// Authenticated citizen endpoints. Every query is scoped to req.user.id (ownership by construction).
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import { ApiError, ok, validate } from "../../http.js";
import { profileSchema, FIELDS } from "../../engine/fields.js";
import { evaluateAll, compatibilityReport, barrierReport } from "../../engine/insights.js";
import { simulate } from "../../engine/eligibility.js";
import { DOCUMENTS, DOCUMENT_TYPES } from "../../data/documents.js";
import { normalizePhone } from "../../lib/crypto.js";
import { pathfinder } from "../../engine/pathfinder.js";
import { onboardingSteps, ONBOARDING_VERSION } from "../../services/onboarding.js";
import { findDiscrepancies } from "../../engine/discrepancy.js";
import { ACTIONS } from "../../data/actions.js";
import { conflictReport } from "../../engine/conflicts.js";
import { buildPortfolio } from "../../engine/portfolio.js";
import { NOTIFICATION_TYPES } from "../../services/notifications.js";

export const limiter = (windowMs, limit, keyByUser = true) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: keyByUser
      ? (req) => req.user?.id ?? (req.ip || String(req.headers["x-forwarded-for"] || "anonymous").split(",")[0].trim())
      : (req) => req.ip || String(req.headers["x-forwarded-for"] || "anonymous").split(",")[0].trim(),
    validate: { ip: false, trustProxy: false, xForwardedForHeader: false, keyGeneratorIpFallback: false },
    handler: (req, res, next) => next(new ApiError(429, "RATE_LIMITED", "Too many requests, please slow down")),
  });

const schemeId = z.string().regex(/^[a-z0-9_]{2,60}$/);
const lang = (config) => z.enum(config.SUPPORTED_LANGUAGES);

export function citizenRoutes({ db, config, vault, store, citizen, documents, assistant, portfolioCompare = null, translator, receipts, billing = null, economics = null, notifications }) {
  const r = Router();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.UPLOAD_MAX_MB * 1024 * 1024, files: 1, fields: 4 },
  });
  // Replaced with entitlement gating when billing is wired (see services/billing.js).
  const gatePortfolio = async (userId, portfolio) => (billing ? billing.gatePortfolio(userId, portfolio) : portfolio);
  const getSchemeOr404 = async (id) => {
    if (!schemeId.safeParse(id).success) throw new ApiError(404, "NOT_FOUND", "Scheme not found");
    const s = await store.getScheme(id);
    if (!s?.version) throw new ApiError(404, "NOT_FOUND", "Scheme not found or not yet verified");
    return s;
  };

  // ---------------- Profile ----------------
  r.get("/profile", async (req, res) => {
    const p = await citizen.getProfile(req.user.id);
    ok(res, { ...p, fields: Object.fromEntries(Object.entries(FIELDS).map(([k, d]) => [k, { type: d.type, label: d.label, question: d.question, values: d.values, correctable: Boolean(d.correctable) }])) });
  });
  const profileBody = z.strictObject({
    facts: profileSchema,
    language: z.string().optional(),
    onboardingCompleted: z.boolean().optional(),
    phone: z.string().max(20).nullable().optional(),
  });
  const saveHandler = (replace) => async (req, res) => {
    const { facts, language, onboardingCompleted, phone } = req.body;
    if (language && !config.SUPPORTED_LANGUAGES.includes(language)) throw new ApiError(400, "VALIDATION_ERROR", "Unsupported language");
    if (phone !== undefined) {
      const normalized = phone === null ? null : normalizePhone(phone);
      if (phone !== null && !normalized) throw new ApiError(400, "VALIDATION_ERROR", "Invalid Indian mobile number");
      try {
        await db.user.update({ where: { id: req.user.id }, data: { phoneHash: normalized ? vault.blindIndex(normalized) : null } });
      } catch (e) {
        if (e.code === "P2002") throw new ApiError(409, "CONFLICT", "This mobile number is already linked to another account");
        throw e;
      }
    }
    const result = await citizen.saveProfile(req.user.id, facts, { replace, language, onboardingCompleted });
    ok(res, { profile: result.profile, clarifications: result.clarifications, newlyEligible: result.newlyEligible, popup: config.FEATURE_ELIGIBILITY_POPUP && result.newlyEligible.length > 0 }, "Profile saved");
  };
  r.patch("/profile", limiter(60_000, 60), validate(profileBody), saveHandler(false));
  r.put("/profile", limiter(60_000, 60), validate(profileBody), saveHandler(true));
  r.delete("/profile", async (req, res) => {
    await citizen.deleteCitizenData(req.user.id);
    ok(res, null, "All your citizen data has been deleted");
  });
  r.get("/profile/questions", async (req, res) => {
    const { profile } = await citizen.getProfile(req.user.id);
    const rep = barrierReport(await store.activeSchemes(), profile);
    ok(res, { questions: rep.questionsToAnswer.map((q) => ({ ...q, ...FIELDS[q.field] && { type: FIELDS[q.field].type, values: FIELDS[q.field].values } })) });
  });

  // ---------------- Dashboard & eligibility ----------------
  r.get("/dashboard", async (req, res) => ok(res, await citizen.dashboard(req.user.id)));

  r.get("/eligibility", async (req, res) => {
    const { profile } = await citizen.getProfile(req.user.id);
    const evaluations = evaluateAll(await store.activeSchemes(), profile);
    ok(res, evaluations.map(({ scheme, result }) => ({ schemeId: scheme.id, name: scheme.name, status: result.status, documentReadiness: result.documentReadiness.status, becomesEligibleOn: result.becomesEligibleOn })));
  });
  r.get("/eligibility/:schemeId", async (req, res) => {
    const scheme = await getSchemeOr404(req.params.schemeId);
    const { profile } = await citizen.getProfile(req.user.id);
    const [result] = evaluateAll([scheme], profile);
    ok(res, { scheme: { id: scheme.id, name: scheme.name, sourceUrl: scheme.sourceUrl, lastVerifiedAt: scheme.lastVerifiedAt, ruleVersion: scheme.version.version }, ...result.result, caveats: scheme.version.caveats });
  });
  const simBody = z.strictObject({ changes: z.record(z.string(), z.unknown()) });
  r.post("/eligibility/:schemeId/simulate", validate(simBody), async (req, res) => {
    const scheme = await getSchemeOr404(req.params.schemeId);
    const parsed = profileSchema.safeParse(req.body.changes);
    if (!parsed.success) throw new ApiError(400, "VALIDATION_ERROR", "Invalid changes");
    const { profile } = await citizen.getProfile(req.user.id);
    try {
      const sim = simulate(scheme, scheme.version, profile, parsed.data);
      ok(res, { ...sim, label: "HYPOTHETICAL RESULT — not your current eligibility", actual: undefined, result: { status: sim.result.status, failed: sim.result.failed, documentReadiness: sim.result.documentReadiness } });
    } catch (e) {
      if (e.code === "NOT_CORRECTABLE") throw new ApiError(422, "NOT_CORRECTABLE", "Only facts you can legitimately change (documents, bank account, registrations) can be simulated", e.fields.map((f) => ({ field: f, message: "Cannot be changed to qualify" })));
      throw e;
    }
  });

  // ---------------- Barriers & compatibility ----------------
  r.get("/barriers", async (req, res) => {
    const { profile } = await citizen.getProfile(req.user.id);
    ok(res, barrierReport(await store.activeSchemes(), profile));
  });
  const compatQuery = z.object({ schemes: z.string().max(800).optional() });
  r.get("/compatibility", async (req, res) => {
    const q = compatQuery.safeParse(req.query);
    if (!q.success) throw new ApiError(400, "VALIDATION_ERROR", "Invalid query");
    const ids = q.data.schemes?.split(",").map((s) => s.trim()).filter(Boolean);
    if (ids && (ids.length < 2 || ids.length > 15 || !ids.every((i) => schemeId.safeParse(i).success))) throw new ApiError(400, "VALIDATION_ERROR", "Provide 2-15 scheme ids");
    const { profile } = await citizen.getProfile(req.user.id);
    const evaluations = evaluateAll(await store.activeSchemes(), profile);
    ok(res, compatibilityReport(evaluations, ids));
  });

  // ---------------- Conflict engine & benefit portfolio ----------------
  r.get("/conflicts", async (req, res) => {
    const ctx = await citizen.planningContext(req.user.id);
    ok(res, conflictReport(evaluateAll(ctx.schemes, ctx.profile), ctx));
  });
  r.get("/portfolio", async (req, res) => {
    const ctx = await citizen.planningContext(req.user.id);
    ok(res, await gatePortfolio(req.user.id, buildPortfolio(evaluateAll(ctx.schemes, ctx.profile), ctx)));
  });

  const compareBody = z.strictObject({
    schemeIds: z.array(schemeId).min(2).max(6),
    existingBenefits: z.array(z.string().max(60)).max(20).optional(),
    language: lang(config).default("en"),
    memberId: z.uuid().optional(),
  });
  r.post("/portfolio/compare", limiter(60_000, 15), validate(compareBody), async (req, res) => {
    if (!portfolioCompare) throw new ApiError(503, "FEATURE_DISABLED", "Scheme comparison service unavailable");
    try {
      ok(res, await portfolioCompare.compare(req.user.id, req.body));
    } catch (e) {
      if (e.code === "VALIDATION_ERROR") throw new ApiError(400, "VALIDATION_ERROR", e.message);
      throw e;
    }
  });

  // Plus: downloadable portfolio report (Markdown). Contains scheme names, statuses and official
  // links — no profile facts, names or identifiers.
  r.get("/portfolio/report", limiter(60_000, 10), async (req, res) => {
    const ent = billing ? await billing.entitlements(req.user.id) : { entitlements: { reportExport: true } };
    if (!ent.entitlements.reportExport) throw new ApiError(402, "PLUS_REQUIRED", "Downloadable reports are part of FairShare Plus. Your portfolio stays free to view.");
    const ctx = await citizen.planningContext(req.user.id);
    const p = buildPortfolio(evaluateAll(ctx.schemes, ctx.profile), ctx);
    const money = (t) => (t.minInr === t.maxInr ? `₹${t.minInr.toLocaleString("en-IN")}` : `₹${t.minInr.toLocaleString("en-IN")}–₹${t.maxInr.toLocaleString("en-IN")}`);
    const lines = [
      `# FairShare benefit report`, ``, `Generated ${new Date().toISOString().slice(0, 10)}. Estimated from official rules — not a guarantee of approval or payment.`, ``,
      `## Recommended combination`, ...p.recommendation.selected.map((id) => `- ${p.entries.find((e) => e.schemeId === id)?.name ?? id}`),
      ...(p.recommendation.excluded.length ? [``, `## Not recommended`, ...p.recommendation.excluded.map((e) => `- ${e.schemeId}: ${e.reason}`)] : []),
      ``, `## Cash totals per year (separate groups, never added together)`,
      `- Reported by you: ${money(p.totals.userReported.recurringCashPerYear)}`, `- Potential (confirmed): ${money(p.totals.potentialConfirmed.recurringCashPerYear)}`, `- Potential (to confirm): ${money(p.totals.potentialToConfirm.recurringCashPerYear)}`,
      ``, `## Schemes`, ...p.entries.map((e) => `- **${e.name}** — ${e.benefitStatus}, ${e.benefit.kind}. Next: ${e.nextActions[0]?.text ?? "—"} Source: ${e.evidence.sourceUrl}`),
      ...(p.conflicts.enrolmentConflicts.length ? [``, `## Conflicts`, ...p.conflicts.enrolmentConflicts.map((c) => `- ${c.schemeName}: ${c.status}. Official rule: “${c.restriction.citation.quote}”`)] : []),
    ];
    res.set("Content-Type", "text/markdown; charset=utf-8").set("Content-Disposition", 'attachment; filename="fairshare-benefit-report.md"').send(lines.join("\n"));
  });

  // ---------------- Saved schemes ----------------
  r.get("/saved", async (req, res) => ok(res, await db.savedScheme.findMany({ where: { userId: req.user.id }, select: { schemeId: true, createdAt: true } })));
  r.put("/saved/:schemeId", async (req, res) => {
    await getSchemeOr404(req.params.schemeId);
    await db.savedScheme.upsert({ where: { userId_schemeId: { userId: req.user.id, schemeId: req.params.schemeId } }, create: { userId: req.user.id, schemeId: req.params.schemeId }, update: {} });
    ok(res, null, "Saved");
  });
  r.delete("/saved/:schemeId", async (req, res) => {
    await db.savedScheme.deleteMany({ where: { userId: req.user.id, schemeId: String(req.params.schemeId) } });
    ok(res, null, "Removed");
  });

  // ---------------- Applications ----------------
  const appStatus = z.enum(["PLANNING", "DOCUMENTS_READY", "SUBMITTED", "APPROVED", "REJECTED", "WITHDRAWN"]);
  const appBody = z.strictObject({ schemeId, status: appStatus.default("PLANNING"), notes: z.string().max(1000).optional() });
  const appPatch = z.strictObject({ status: appStatus.optional(), notes: z.string().max(1000).nullable().optional() });
  const showApp = (a) => ({ id: a.id, schemeId: a.schemeId, status: a.status, notes: a.notesEnc ? vault.open(a.notesEnc, `app:${a.userId}`) : null, submittedAt: a.submittedAt, createdAt: a.createdAt, updatedAt: a.updatedAt });
  r.get("/applications", async (req, res) => ok(res, (await db.application.findMany({ where: { userId: req.user.id }, orderBy: { updatedAt: "desc" } })).map(showApp)));
  r.post("/applications", validate(appBody), async (req, res) => {
    await getSchemeOr404(req.body.schemeId);
    try {
      const a = await db.application.create({ data: { userId: req.user.id, schemeId: req.body.schemeId, status: req.body.status, notesEnc: req.body.notes ? vault.seal(req.body.notes, `app:${req.user.id}`) : null, submittedAt: req.body.status === "SUBMITTED" ? new Date() : null } });
      ok(res, showApp(a), "Application tracked", 201);
    } catch (e) {
      if (e.code === "P2002") throw new ApiError(409, "CONFLICT", "You are already tracking this scheme");
      throw e;
    }
  });
  r.patch("/applications/:id", validate(appPatch), async (req, res) => {
    if (!z.uuid().safeParse(req.params.id).success) throw new ApiError(404, "NOT_FOUND", "Application not found");
    const data = {};
    if (req.body.status) Object.assign(data, { status: req.body.status }, req.body.status === "SUBMITTED" ? { submittedAt: new Date() } : {});
    if (req.body.notes !== undefined) data.notesEnc = req.body.notes ? vault.seal(req.body.notes, `app:${req.user.id}`) : null;
    const changed = await db.application.updateManyAndReturn({ where: { id: req.params.id, userId: req.user.id }, data });
    if (!changed.length) throw new ApiError(404, "NOT_FOUND", "Application not found");
    ok(res, showApp(changed[0]));
  });

  // ---------------- Notifications (incl. newly-eligible popup) ----------------
  const notifQuery = z.object({ unread: z.enum(["true", "false"]).optional(), type: z.string().regex(/^[A-Z_]{3,40}$/).optional(), limit: z.coerce.number().int().min(1).max(100).default(50) });
  r.get("/notifications", async (req, res) => {
    const q = notifQuery.safeParse(req.query);
    if (!q.success) throw new ApiError(400, "VALIDATION_ERROR", "Invalid query");
    ok(res, await db.notification.findMany({ where: { userId: req.user.id, ...(q.data.unread === "true" ? { readAt: null } : {}), ...(q.data.type ? { type: q.data.type } : {}) }, orderBy: { createdAt: "desc" }, take: q.data.limit }));
  });
  r.get("/notifications/unread-count", async (req, res) => ok(res, { unread: await db.notification.count({ where: { userId: req.user.id, readAt: null } }) }));
  r.get("/notification-preferences", async (req, res) => ok(res, await notifications.getPreferences(req.user.id)));
  const prefBody = z.strictObject({ disabledTypes: z.array(z.enum(Object.keys(NOTIFICATION_TYPES))).max(20) });
  r.put("/notification-preferences", limiter(60_000, 20), validate(prefBody), async (req, res) => ok(res, await notifications.setPreferences(req.user.id, req.body.disabledTypes), "Preferences saved"));
  r.get("/notifications/popup", async (req, res) => {
    if (!config.FEATURE_ELIGIBILITY_POPUP) return ok(res, { show: false, items: [] });
    const raw = await db.notification.findMany({ where: { userId: req.user.id, type: "NEWLY_ELIGIBLE", readAt: null }, orderBy: { createdAt: "desc" }, take: 25 });
    const seenSchemes = new Set();
    const items = [];
    for (const n of raw) {
      if (n.schemeId && seenSchemes.has(n.schemeId)) continue;
      if (n.schemeId) seenSchemes.add(n.schemeId);
      items.push(n);
      if (items.length >= 10) break;
    }
    ok(res, { show: items.length > 0, items });
  });
  r.post("/notifications/:id/read", async (req, res) => {
    if (!z.uuid().safeParse(req.params.id).success) throw new ApiError(404, "NOT_FOUND", "Notification not found");
    const n = await db.notification.updateMany({ where: { id: req.params.id, userId: req.user.id, readAt: null }, data: { readAt: new Date() } });
    ok(res, { updated: n.count });
  });
  r.post("/notifications/read-all", async (req, res) => {
    const n = await db.notification.updateMany({ where: { userId: req.user.id, readAt: null }, data: { readAt: new Date() } });
    ok(res, { updated: n.count });
  });

  // ---------------- Documents ----------------
  r.get("/documents", async (req, res) => {
    const { profile } = await citizen.getProfile(req.user.id);
    ok(res, { held: profile.documents ?? [], uploaded: await documents.list(req.user.id), catalog: Object.entries(DOCUMENTS).map(([id, d]) => ({ id, name: d.name, issuer: d.issuer, officialLinks: d.officialLinks, howToGet: d.howToGet, guidanceType: d.guidanceType })) });
  });
  r.get("/documents/checklist", async (req, res) => {
    const { profile } = await citizen.getProfile(req.user.id);
    const evaluations = evaluateAll(await store.activeSchemes(), profile).filter((e) => e.result.status !== "NOT_ELIGIBLE");
    const need = new Map();
    for (const { scheme, result } of evaluations)
      for (const item of result.documentReadiness.items) {
        const k = item.docType;
        const entry = need.get(k) ?? { docType: k, name: DOCUMENTS[k]?.name ?? k, status: item.status, alternatives: item.alternatives ?? [], satisfiedBy: item.satisfiedBy, neededFor: [], howToGet: DOCUMENTS[k]?.howToGet ?? [], officialLinks: DOCUMENTS[k]?.officialLinks ?? [], guidanceType: DOCUMENTS[k]?.guidanceType ?? "general" };
        entry.neededFor.push({ schemeId: scheme.id, name: scheme.name, eligibility: result.status, purpose: item.purpose, citation: item.citation ?? null });
        need.set(k, entry);
      }
    const list = [...need.values()].sort((a, b) => (a.status === "MISSING" ? -1 : 1) - (b.status === "MISSING" ? -1 : 1) || b.neededFor.length - a.neededFor.length);
    ok(res, {
      checklist: list,
      missingCount: list.filter((d) => d.status === "MISSING").length,
      requirementsKnown: list.length > 0,
      statusNote: list.length === 0 ? "Document requirements unavailable — confirm directly with the implementing office." : null,
    });
  });
  const declareBody = z.strictObject({ docType: z.enum(DOCUMENT_TYPES), held: z.boolean() });
  r.post("/documents/declare", validate(declareBody), async (req, res) => {
    const { profile } = await citizen.getProfile(req.user.id);
    const set = new Set(profile.documents ?? []);
    if (req.body.held) set.add(req.body.docType);
    else set.delete(req.body.docType);
    const saved = await citizen.saveProfile(req.user.id, { documents: [...set] });
    ok(res, { documents: saved.profile.documents, newlyEligible: saved.newlyEligible }, "Document list updated (self-declared)");
  });
  r.post("/documents/upload", limiter(600_000, 15), (req, res, next) =>
    upload.single("file")(req, res, (err) => {
      if (err?.code === "LIMIT_FILE_SIZE") return next(new ApiError(413, "FILE_TOO_LARGE", `Maximum file size is ${config.UPLOAD_MAX_MB} MB`));
      if (err) return next(new ApiError(400, "INVALID_UPLOAD", "Invalid upload"));
      next();
    }),
  async (req, res) => {
    if (!config.FEATURE_DOCUMENT_PATHFINDER) throw new ApiError(503, "FEATURE_DISABLED", "Document processing is disabled");
    if (!req.file) throw new ApiError(400, "VALIDATION_ERROR", "Attach a file in the 'file' field");
    const meta = z.object({
      consentToAi: z.enum(["true", "false"]).optional(),
      storeFile: z.enum(["true", "false"]).optional(),
      docType: z.enum(DOCUMENT_TYPES).optional(),
    }).safeParse(req.body ?? {});
    if (!meta.success) throw new ApiError(400, "VALIDATION_ERROR", "Invalid upload fields");
    try {
      ok(res, await documents.processUpload(req.user.id, req.file, {
        consentToAi: meta.data.consentToAi === "true",
        storeFile: meta.data.storeFile === "true",
        declaredType: meta.data.docType,
      }), "Document processed. Please confirm the details.");
    } catch (e) {
      if (["UNSUPPORTED_FILE", "UNSAFE_FILE", "UNREADABLE_FILE", "ENCRYPTED_FILE"].includes(e.code)) throw new ApiError(415, e.code, e.message);
      throw e;
    } finally {
      req.file.buffer?.fill(0);
      req.file.buffer = null;
    }
  });
  r.get("/documents/:docType/view", async (req, res) => {
    const parsedType = z.enum(DOCUMENT_TYPES).safeParse(req.params.docType);
    if (!parsedType.success) throw new ApiError(404, "NOT_FOUND", "Document type not found");
    const view = await documents.getViewAccess(req.user.id, parsedType.data);
    if (!view.found) throw new ApiError(404, "NOT_FOUND", "Document not found");
    ok(res, view);
  });
  r.get("/documents/:docType/file", async (req, res) => {
    const parsedType = z.enum(DOCUMENT_TYPES).safeParse(req.params.docType);
    if (!parsedType.success) throw new ApiError(404, "NOT_FOUND", "Document type not found");
    const file = await documents.getFileForUser(req.user.id, parsedType.data);
    if (!file) throw new ApiError(404, "NOT_FOUND", "Stored document file unavailable");
    res.set("Content-Type", file.mimeType)
      .set("Content-Disposition", "inline")
      .set("X-Content-Type-Options", "nosniff")
      .set("Cache-Control", "no-store")
      .set("Content-Security-Policy", "sandbox")
      .send(file.buffer);
  });
  r.delete("/documents/:docType", async (req, res) => {
    const parsedType = z.enum(DOCUMENT_TYPES).safeParse(req.params.docType);
    if (!parsedType.success) throw new ApiError(404, "NOT_FOUND", "Document type not found");
    const out = await documents.removeDocument(req.user.id, parsedType.data);
    if (!out) throw new ApiError(404, "NOT_FOUND", "Document not found");
    ok(res, out, "Document deleted");
  });
  const confirmBody = z.strictObject({ docType: z.enum(DOCUMENT_TYPES).optional(), applyFields: z.array(z.enum(Object.keys(FIELDS))).max(10).default([]) });
  r.post("/documents/extractions/:id/confirm", validate(confirmBody), async (req, res) => {
    if (!z.uuid().safeParse(req.params.id).success) throw new ApiError(404, "NOT_FOUND", "Extraction not found");
    try {
      const out = await documents.confirm(req.user.id, req.params.id, req.body);
      if (!out) throw new ApiError(404, "NOT_FOUND", "Extraction not found or expired");
      ok(res, out, "Document saved");
    } catch (e) {
      if (e.code === "DOC_TYPE_REQUIRED") throw new ApiError(400, "VALIDATION_ERROR", e.message);
      throw e;
    }
  });
  r.delete("/documents/extractions/:id", async (req, res) => {
    if (!z.uuid().safeParse(req.params.id).success) throw new ApiError(404, "NOT_FOUND", "Extraction not found");
    await documents.discardExtraction(req.user.id, req.params.id);
    ok(res, null, "Discarded");
  });

  // ---------------- Assistant ----------------
  const chatBody = z.strictObject({
    message: z.string().trim().min(1).max(1000),
    language: z.string().optional(),
    history: z.array(z.strictObject({ role: z.enum(["user", "assistant"]), text: z.string().max(1000) })).max(6).default([]),
    memberId: z.uuid().optional(),
  });
  // Idempotency: a retried/double-submitted request (same Idempotency-Key) replays the first
  // response and is never charged twice. In-flight duplicates share one promise. Per process.
  const replays = new Map();
  const IDEMPOTENCY_TTL = 10 * 60_000;
  const remember = (key, promise) => {
    replays.set(key, { at: Date.now(), promise });
    if (replays.size > 5000) for (const [k, v] of replays) if (Date.now() - v.at > IDEMPOTENCY_TTL || replays.size > 5000) replays.delete(k);
  };
  r.post("/assistant/chat", limiter(60_000, 15), validate(chatBody), async (req, res) => {
    const idem = req.get("Idempotency-Key");
    if (idem !== undefined && !/^[A-Za-z0-9_-]{8,80}$/.test(idem)) throw new ApiError(400, "VALIDATION_ERROR", "Invalid Idempotency-Key");
    const replayKey = idem ? `${req.user.id}:${idem}` : null;
    const cached = replayKey && replays.get(replayKey);
    if (cached && Date.now() - cached.at < IDEMPOTENCY_TTL) return ok(res, { ...(await cached.promise), replayed: true });
    const p = await citizen.getProfile(req.user.id);
    const language = req.body.language ?? p.language ?? config.DEFAULT_LANGUAGE;
    if (!lang(config).safeParse(language).success) throw new ApiError(400, "VALIDATION_ERROR", "Unsupported language");
    // Questions about an authorised household member use that member's own facts.
    let profile = p.profile, subject = { type: "SELF" };
    if (req.body.memberId) {
      const ctx = await citizen.planningContext(req.user.id, { memberId: req.body.memberId });
      if (!ctx) throw new ApiError(404, "NOT_FOUND", "Family member not found");
      ({ profile, subject } = ctx);
    }
    const meter = billing ? { reserve: (units) => billing.reserve(req.user.id, "aiAssistant", undefined, units === undefined ? undefined : { units }), smallTalkUnits: config.CREDIT_UNITS_SMALL_TALK ?? 1 } : null;
    // Another request may have reserved this key while the profile or member was loading.
    const inFlight = replayKey && replays.get(replayKey);
    if (inFlight && Date.now() - inFlight.at < IDEMPOTENCY_TTL) return ok(res, { ...(await inFlight.promise), replayed: true });
    const work = assistant.chat({ message: req.body.message, language, profile, history: req.body.history, meter, actorId: req.user.id }).then((o) => ({ ...o, subject }));
    if (replayKey) {
      remember(replayKey, work);
      work.catch(() => replays.delete(replayKey));
    }
    const out = await work;
    // Answer-mode analytics (no message text): deterministic answers cost nothing upstream.
    if (economics && out.mode !== "ai") economics.record({ actorId: req.user.id, feature: "assistant", provider: "local", model: "deterministic", outcome: out.mode === "verified_template_plan_limit" ? "PLAN_LIMIT_FALLBACK" : out.mode.toUpperCase().slice(0, 40), planId: out.quota?.planId ?? null }).catch(() => {});
    ok(res, out);
  });
  r.get("/assistant/tour", limiter(60_000, 20), async (req, res) => {
    const p = await citizen.getProfile(req.user.id);
    const language = typeof req.query.lang === "string" ? req.query.lang : p.language ?? config.DEFAULT_LANGUAGE;
    if (!lang(config).safeParse(language).success) throw new ApiError(400, "VALIDATION_ERROR", "Unsupported language");
    ok(res, { show: config.FEATURE_ONBOARDING_TOUR && !p.onboardingCompletedAt, ...(await assistant.tour(language)) });
  });
  const translateBody = z.strictObject({ texts: z.array(z.string().min(1).max(500)).min(1).max(30), language: z.string() });
  r.post("/translate", limiter(60_000, 20), validate(translateBody), async (req, res) => {
    if (!lang(config).safeParse(req.body.language).success) throw new ApiError(400, "VALIDATION_ERROR", "Unsupported language");
    ok(res, await translator.translate(req.body.texts, req.body.language, {shared:false}));
  });

  // ---------------- Welfare Accessibility Optimizer (document pathfinder) ----------------
  const pathBody = z.strictObject({
    budgetInr: z.number().int().min(0).max(1_000_000).nullable().optional(),
    allowUnknownCostWithBudget: z.boolean().optional(),
    weights: z.record(z.string().regex(/^[a-z0-9_]{2,60}$/), z.number().min(0).max(10)).optional(),
    costEstimates: z.record(z.enum(ACTIONS.map((a) => a.id)), z.number().int().min(0).max(100_000)).optional(),
  });
  const runPath = async (req, res, body) => {
    const { profile, documentValidity=[] } = await citizen.getProfile(req.user.id);
    ok(res, pathfinder(await store.activeSchemes(), profile, {...body,documentValidity}));
  };
  r.get("/pathfinder", limiter(60_000, 30), (req, res) => runPath(req, res, {}));
  r.post("/pathfinder", limiter(60_000, 30), validate(pathBody), (req, res) => runPath(req, res, req.body));

  // ---------------- Decision receipts ----------------
  const receiptBody = z.strictObject({ referenceDate: z.iso.date().optional(), includeAnswers: z.boolean().default(false) });
  r.post("/eligibility/:schemeId/receipt", limiter(60_000, 20), validate(receiptBody), async (req, res) => {
    await getSchemeOr404(req.params.schemeId);
    ok(res, await receipts.issue(req.user.id, req.params.schemeId, req.body), "Receipt issued", 201);
  });
  r.get("/receipts", async (req, res) => ok(res, await receipts.list(req.user.id)));
  r.get("/receipts/:id", async (req, res) => {
    if (!z.uuid().safeParse(req.params.id).success) throw new ApiError(404, "NOT_FOUND", "Receipt not found");
    const out = await receipts.reproduce(req.user.id, req.params.id, { includeAnswers: req.query.includeAnswers === "true" });
    if (!out) throw new ApiError(404, "NOT_FOUND", "Receipt not found");
    ok(res, out);
  });

  // ---------------- First-login onboarding ----------------
  const onboardingState = async (userId, langQuery) => {
    const p = await citizen.getProfile(userId);
    const language = typeof langQuery === "string" && config.SUPPORTED_LANGUAGES.includes(langQuery) ? langQuery : p.language ?? config.DEFAULT_LANGUAGE;
    return { show: config.FEATURE_ONBOARDING_TOUR && !p.onboardingCompletedAt, completedAt: p.onboardingCompletedAt ?? null, languages: config.SUPPORTED_LANGUAGES, ...(await onboardingSteps(language, translator)) };
  };
  r.get("/onboarding", limiter(60_000, 30), async (req, res) => ok(res, await onboardingState(req.user.id, req.query.lang)));
  const obBody = z.strictObject({ language: z.string().optional() });
  for (const action of ["complete", "skip", "restart"])
    r.post(`/onboarding/${action}`, validate(obBody), async (req, res) => {
      if (req.body.language && !config.SUPPORTED_LANGUAGES.includes(req.body.language)) throw new ApiError(400, "VALIDATION_ERROR", "Unsupported language");
      await citizen.getProfile(req.user.id); // ensure decryptable
      await db.citizenProfile.upsert({
        where: { userId: req.user.id },
        create: { userId: req.user.id, dataEnc: vault.seal({}, `profile:${req.user.id}`), language: req.body.language ?? config.DEFAULT_LANGUAGE, onboardingCompletedAt: action === "restart" ? null : new Date() },
        update: { ...(req.body.language ? { language: req.body.language } : {}), onboardingCompletedAt: action === "restart" ? null : new Date() },
      });
      ok(res, { action, version: ONBOARDING_VERSION, ...(await onboardingState(req.user.id)) });
    });

  // ---------------- Cross-document discrepancies ----------------
  r.get("/documents/discrepancies", async (req, res) => {
    const rows = await db.userDocument.findMany({ where: { userId: req.user.id }, select: { docType: true, dataEnc: true } });
    const docs = rows.map((d) => ({ docType: d.docType, fields: d.dataEnc ? vault.open(d.dataEnc, `doc:${req.user.id}`) : {} }));
    const { profile } = await citizen.getProfile(req.user.id);
    ok(res, findDiscrepancies(docs, profile));
  });

  return r;
}
