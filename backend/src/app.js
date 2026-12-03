import express from "express";
import { z } from "zod";
import { analyzeMessage } from "./engine/scam-check.js";
import { validate } from "./http.js";
import helmet from "helmet";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import {
  ApiError,
  ok,
  requestContext,
  errorHandler,
  forbidden,
  roles,
  log,
} from "./http.js";
import { authRoutes, authenticated } from "./modules/auth/routes.js";
import { userRoutes } from "./modules/users/routes.js";
import { citizenRoutes, limiter } from "./modules/citizen/routes.js";
import { schemeRoutes, checkRoutes } from "./modules/schemes/routes.js";
import { adminRoutes } from "./modules/admin/routes.js";
import { makeVault } from "./lib/crypto.js";
import { makeAi } from "./lib/ai.js";
import { makeTranslator, LANGUAGE_NAMES } from "./lib/translate.js";
import { makeDataGov } from "./lib/datagov.js";
import { makeSchemeStore } from "./services/scheme-store.js";
import { makeSourceService } from "./services/sources.js";
import { makeCitizenService } from "./services/citizen.js";
import { makeDocumentService } from "./services/documents.js";
import { makeAssistant } from "./services/assistant.js";
import { buildPortfolioCompareService } from "./services/portfolio-compare.js";
import { makeIngestion } from "./services/ingestion.js";
import { makeReceiptService } from "./services/receipts.js";
import { FIELDS, STATES } from "./engine/fields.js";
import { makeEconomicsService } from "./services/economics.js";
import { makeNotificationService } from "./services/notifications.js";
import { makeFamilyService } from "./services/family.js";
import { makeBillingService } from "./services/billing.js";
import { makeCatalogService } from "./services/catalog.js";
import { makeUkCatalogService } from "./services/uk-catalog.js";
import { makeDocumentStorage } from "./lib/document-storage.js";
import { makeLinkAudit } from "./services/link-audit.js";
import { makeEnrichment } from "./services/enrichment.js";
import { catalogRoutes } from "./modules/catalog/routes.js";
import { familyRoutes, householdRoutes } from "./modules/family/routes.js";
import { publicBillingRoutes, citizenBillingRoutes } from "./modules/billing/routes.js";
import { labRoutes } from "./modules/lab/routes.js";
import { makeLab } from "./services/lab.js";
import { fileURLToPath } from "node:url";

/** Build the service container. Every dependency can be overridden (tests inject fakes). */
export function buildServices(db, config, overrides = {}) {
  const vault = overrides.vault ?? makeVault(config);
  const documentStorage = overrides.documentStorage ?? makeDocumentStorage(config, vault);
  const ai = overrides.ai ?? makeAi(config, { db });
  const translator = overrides.translator ?? makeTranslator(config, ai);
  const dataGov = overrides.dataGov ?? makeDataGov(config);
  // Rule changes (new curated versions, approvals, human sign-off) trigger background re-evaluation.
  let citizenRef = null;
  const onChange = (evt) => {
    if (!citizenRef || config.NODE_ENV === "test") return;
    citizenRef.reevaluateAll().then((r) => log.info({ ...r, reason: evt.reason }, "Re-evaluated after rule change")).catch(() => log.error({ reason: evt.reason }, "Re-evaluation after rule change failed"));
  };
  const store = overrides.store ?? makeSchemeStore(db, { requireHumanVerification: config.REQUIRE_HUMAN_VERIFICATION, onChange });
  const sources = overrides.sources ?? makeSourceService(db, config, { fetcher: overrides.fetcher });
  const economics = overrides.economics ?? makeEconomicsService(db, config);
  // Persist provider usage (tokens, cost estimate, outcome — never text). Best-effort.
  ai.setUsageSink?.((event) => economics.record(event));
  ai.setBudgetStore?.({ take: economics.takeProviderBudget });
  const notifications = overrides.notifications ?? makeNotificationService(db, config, { store });
  const family = overrides.family ?? makeFamilyService(db, vault);
  const citizen = overrides.citizen ?? makeCitizenService(db, vault, store, { family, notifications, storage: documentStorage });
  citizenRef = citizen;
  const billing = overrides.billing ?? makeBillingService(db, config, { notifications });
  const documents = overrides.documents ?? makeDocumentService(db, vault, { ai, citizen, storage: documentStorage, config });
  const assistant = overrides.assistant ?? makeAssistant({ ai, translator, store, deadlineMs:config.CHAT_DEADLINE_MS });
  const portfolioCompare = overrides.portfolioCompare ?? buildPortfolioCompareService({ ai, citizen, billing, deadlineMs: config.CHAT_DEADLINE_MS });
  const ingestion = overrides.ingestion ?? makeIngestion(db, config, { ai, sources, store, log });
  const receipts = overrides.receipts ?? makeReceiptService(db, { store, citizen, config });
  const catalog = overrides.catalog ?? makeCatalogService(db, config, { fetchImpl: overrides.catalogFetch, notifications, store, log });
  const ukCatalog = overrides.ukCatalog ?? makeUkCatalogService(db, config, { fetchImpl: overrides.ukFetch, log });
  assistant.attachCatalog?.(catalog);
  const enrichment = overrides.enrichment ?? makeEnrichment(db, config, { ingestion, store, log });
  assistant.attachEnrichment?.(enrichment);
  const linkAudit = overrides.linkAudit ?? makeLinkAudit(db, config, { fetchImpl: overrides.linkFetch });
  return { enrichment, linkAudit, db, config, vault, documentStorage, ai, translator, dataGov, store, sources, citizen, documents, assistant, portfolioCompare, ingestion, receipts, economics, notifications, family, billing, catalog, ukCatalog };
}

export function createApp(db, config, overrides = {}) {
  const services = overrides.services ?? buildServices(db, config, overrides);
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.NODE_ENV === "production" || Boolean(process.env.VERCEL) ? 1 : false);
  app.use(requestContext, helmet());
  // System Lab: explicit opt-in, never in production (settings() also refuses the flag there).
  const labEnabled = config.DEMO_LAB_ENABLED === true && config.NODE_ENV !== "production";
  // The lab page is served by this server, so its requests are same-origin. Only in lab mode is the
  // server's own origin accepted in addition to CORS_ORIGINS; production behaviour is unchanged.
  const originAllowed = (req, origin) => config.CORS_ORIGINS.includes(origin) || (labEnabled && origin === `${req.protocol}://${req.get("host")}`);
  app.use(
    cors((req, callback) => {
      const origin = req.get("Origin");
      callback(origin && !originAllowed(req, origin) ? forbidden() : null, {
        origin: Boolean(origin),
        credentials: true,
        allowedHeaders: ["Authorization", "Content-Type", "X-Requested-With", "Idempotency-Key"],
        exposedHeaders: ["X-Request-Id", "Retry-After"],
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      });
    }),
  );
  // Payment webhooks are verified against the exact bytes received, so keep them for that path only.
  app.use(express.json({ limit: "16kb", verify: (req, res, buf) => { if (req.originalUrl.startsWith("/api/v1/billing/webhooks/")) req.rawBody = Buffer.from(buf); } }));
  const live = (req, res) => ok(res, { status: "up" });
  app.get("/health", live);
  app.get("/ready", async (req, res) => {
    try {
      await db.$queryRaw`SELECT 1`;
    } catch {
      throw new ApiError(503, "DATABASE_UNAVAILABLE", "Database unavailable");
    }
    ok(res, { status: "ready" });
  });
  const api = express.Router();
  api.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  // Coarse per-IP ceiling for the whole API; stricter per-route limits exist where needed.
  api.use(
    rateLimit({
      windowMs: 60_000,
      limit: config.NODE_ENV === "test" ? 10_000 : 600,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      keyGenerator: (req) => req.ip || String(req.headers["x-forwarded-for"] || "anonymous").split(",")[0].trim(),
      validate: { ip: false, trustProxy: false, xForwardedForHeader: false, keyGeneratorIpFallback: false },
      handler: (req, res, next) => next(new ApiError(429, "RATE_LIMITED", "Too many requests")),
    }),
  );
  api.get("/health", live);
  // Friendly entry point for developers: what this API is and where to go next. No configuration
  // or secrets are exposed; the lab link appears only when demo mode is enabled.
  api.get("/", (req, res) =>
    ok(res, {
      name: "FairShare API",
      version: "v1",
      health: "/api/v1/health",
      readiness: "/ready",
      meta: "/api/v1/meta",
      docs: config.NODE_ENV === "development" ? { swaggerUi: "/docs", openapi: "/openapi.json" } : null,
      systemLab: labEnabled ? "/lab/" : null,
    }),
  );
  api.get("/meta", (req, res) =>
    ok(res, {
      languages: config.SUPPORTED_LANGUAGES.map((code) => ({ code, name: LANGUAGE_NAMES[code] ?? code })),
      defaultLanguage: config.DEFAULT_LANGUAGE,
      features: {
        onboardingTour: config.FEATURE_ONBOARDING_TOUR,
        eligibilityPopup: config.FEATURE_ELIGIBILITY_POPUP,
        freshnessCheck: config.FEATURE_FRESHNESS_CHECK,
        documentPathfinder: config.FEATURE_DOCUMENT_PATHFINDER,
      },
      integrations: {
        ai: services.ai.enabled(),
        governmentData: services.dataGov.enabled(),
        translation: services.translator.providers(),
      },
      billing: { provider: config.PAYMENTS_PROVIDER, sandbox: services.billing.sandboxAllowed(), currency: "INR" },
      uploadMaxMb: config.UPLOAD_MAX_MB,
      states: STATES,
      fields: Object.fromEntries(Object.entries(FIELDS).map(([k, d]) => [k, { type: d.type, label: d.label, question: d.question, values: d.values, correctable: Boolean(d.correctable) }])),
    }),
  );
  api.post("/tools/scam-check", limiter(60000,30,false), validate(z.strictObject({
    message:z.string().trim().min(1).max(4000), language:z.enum(["en","hi","pa"]).default("en"),
    schemeId:z.string().regex(/^[a-z0-9_]{2,60}$/).optional(),
  })), async(req,res)=>ok(res,analyzeMessage(req.body,await services.store.activeSchemes())));
  // Short-lived signed URL preview endpoint for private stored documents (strictly token + ownership verified).
  api.get("/documents/content/:docType", limiter(60_000, 60, false), async (req, res) => {
    const token = String(req.query.token || "");
    if (!token) throw new ApiError(401, "UNAUTHORIZED", "Missing document preview token");
    const out = await services.documents.getContentByToken(token, String(req.params.docType));
    if (out.error === "EXPIRED_TOKEN") throw new ApiError(403, "TOKEN_EXPIRED", "Preview link expired. Request a fresh link.");
    if (out.error === "INVALID_TOKEN") throw new ApiError(403, "FORBIDDEN", "Invalid preview link.");
    if (out.error || !out.buffer) throw new ApiError(404, "NOT_FOUND", "Stored document file unavailable");
    res.set("Content-Type", out.mimeType)
      .set("Content-Disposition", "inline")
      .set("X-Content-Type-Options", "nosniff")
      .set("Cache-Control", "no-store")
      .set("Cross-Origin-Resource-Policy", "cross-origin")
      .set("Content-Security-Policy", `sandbox; frame-ancestors 'self' ${config.CORS_ORIGINS.join(" ")}`)
      .send(out.buffer);
  });
  api.use("/auth", authRoutes(db, config, { originAllowed, googleVerifier: overrides.googleVerifier }));
  const auth = authenticated(db, config);
  api.use("/users", userRoutes(db, auth));
  api.use("/schemes", schemeRoutes({ ...services, db, auth }));
  api.use("/catalog", catalogRoutes(services));
  api.use("/eligibility", checkRoutes(services));
  api.use("/billing", publicBillingRoutes(services));
  api.use("/me/billing", auth, citizenBillingRoutes(services));
  api.use("/me/family", auth, familyRoutes(services));
  api.use("/me/household", auth, householdRoutes(services));
  api.use("/me", auth, citizenRoutes(services));
  api.use("/admin", auth, roles("ADMIN"), adminRoutes(services));
  if (labEnabled) api.use("/lab", auth, roles("ADMIN"), labRoutes(makeLab(services, { getApp: () => app })));
  app.use("/api/v1", api);
  if (labEnabled) app.use("/lab", express.static(fileURLToPath(new URL("../public/lab/", import.meta.url)), { index: "index.html" }));
  if (config.NODE_ENV === "development") {
    const require = createRequire(import.meta.url);
    const swagger = require("swagger-ui-express");
    const spec = JSON.parse(readFileSync(new URL("../docs/openapi.json", import.meta.url), "utf8"));
    app.get("/openapi.json", (req, res) => res.json(spec));
    app.use("/docs", swagger.serve, swagger.setup(spec));
  }
  app.use((req, res, next) =>
    next(new ApiError(404, "NOT_FOUND", "Route not found")),
  );
  app.use(errorHandler);
  app.locals.services = services;
  return app;
}
