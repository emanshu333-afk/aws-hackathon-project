import { z } from "zod";
const origins = z.string().transform((value, ctx) => {
  const items = value.split(",").map((s) => s.trim());
  if (
    items.some((s) => {
      try {
        return (
          !["http:", "https:"].includes(new URL(s).protocol) ||
          new URL(s).origin !== s
        );
      } catch {
        return true;
      }
    })
  )
    ctx.addIssue({ code: "custom", message: "Use exact HTTP origins" });
  return items;
});
const list = (fallback) =>
  z
    .string()
    .default(fallback)
    .transform((v) =>
      v
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    );
const flag = (fallback) =>
  z
    .enum(["true", "false", "1", "0"])
    .default(fallback)
    .transform((v) => v === "true" || v === "1");
// Keys must decode to exactly 32 random bytes.
const key32 = z
  .string()
  .refine((v) => Buffer.from(v, "base64").length === 32, "Must be 32 bytes, base64-encoded");
// Comma-separated base64 keys (case-sensitive, so not `list`).
const keyList = z
  .string()
  .default("")
  .transform((v) => v.split(",").map((s) => s.trim()).filter(Boolean))
  .refine((keys) => keys.every((k) => Buffer.from(k, "base64").length === 32), "Each key must be 32 bytes, base64-encoded");
// Optional JSON object {"model": {"inputUsdPerMTok": n, "outputUsdPerMTok": n}}. Never defaulted:
// provider prices change and must come from the operator, not from code.
const pricing = z
  .string()
  .default("")
  .transform((v, ctx) => {
    if (!v.trim()) return {};
    try {
      const parsed = z.record(z.string(), z.strictObject({ inputUsdPerMTok: z.number().min(0), outputUsdPerMTok: z.number().min(0) })).parse(JSON.parse(v));
      return parsed;
    } catch {
      ctx.addIssue({ code: "custom", message: "AI_MODEL_PRICING must be a JSON object of model prices" });
      return z.NEVER;
    }
  });
const days = (fallback) =>
  z
    .string()
    .default(fallback)
    .transform((v) => [...new Set(v.split(",").map((s) => Number(s.trim())).filter((n) => Number.isInteger(n) && n > 0 && n <= 90))].sort((a, b) => b - a));
// Treat placeholder/blank optional secrets as absent.
const optionalSecret = z
  .string()
  .optional()
  .transform((v) => (!v || /^PASTE_|^\s*$/.test(v) ? undefined : v.trim()));

export function settings(input = process.env) {
  const parsed = z
    .object({
      NODE_ENV: z
        .enum(["production", "development", "test"])
        .default("development"),
      HOST: z.string().default("127.0.0.1"),
      PORT: z.coerce.number().int().min(1).max(65535).default(5000),
      DATABASE_URL: z.url().regex(/^postgres(?:ql)?:\/\//),
      JWT_SECRET: z.string().min(32),
      CORS_ORIGINS: origins,
      FIELD_ENCRYPTION_KEY: key32,
      HASH_PEPPER: z.string().min(32),
      GOOGLE_CLIENT_ID: optionalSecret,
      GROQ_API_KEY: optionalSecret,
      GROQ_MODEL: z.string().regex(/^[a-zA-Z0-9./_-]+$/).optional(),
      AI_ATTEMPT_MS:z.coerce.number().int().min(250).max(60000).default(9000),
      CHAT_DEADLINE_MS:z.coerce.number().int().min(1000).max(60000).default(22000),
      GEMINI_API_KEY: optionalSecret,
      // Unset → same as GEMINI_MODEL (so one model setting controls chat and extraction).
      GEMINI_CHAT_MODEL: z.string().regex(/^[a-z0-9.-]+$/).optional(),
      GEMINI_MODEL: z.string().regex(/^[a-z0-9.-]+$/).default("gemini-4-hydrogen"),
      GEMINI_FALLBACK_MODELS: list("gemini-3.8-flash,gemini-3.5-flash,gemini-3.1-flash-lite"),
      AI_ENABLED: flag("true"),
      AI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(20000),
      AI_CACHE_TTL_HOURS: z.coerce.number().min(0).max(720).default(24),
      EXTRACTION_MIN_CONFIDENCE: z.coerce.number().min(0).max(1).default(0.85),
      DATA_GOV_API_KEY: optionalSecret,
      GOVERNMENT_API_ENABLED: flag("true"),
      ALLOWED_SOURCE_DOMAINS: list("gov.in,nic.in"),
      FETCH_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(15000),
      FETCH_MAX_CONCURRENCY: z.coerce.number().int().min(1).max(8).default(2),
      FRESHNESS_CACHE_MINUTES: z.coerce.number().min(0).max(10080).default(360),
      INGEST_CRON: z.string().default("0 3 * * *"),
      INGEST_ENABLED: flag("true"),
      BHASHINI_USER_ID: optionalSecret,
      BHASHINI_API_KEY: optionalSecret,
      DEFAULT_LANGUAGE: z.string().default("en"),
      SUPPORTED_LANGUAGES: list("en,hi,bn,ta,te,mr,gu,kn,ml,pa"),
      UPLOAD_MAX_MB: z.coerce.number().min(1).max(20).default(5),
      DELETE_UPLOADS_AFTER_EXTRACTION: flag("true"),
      REQUIRE_HUMAN_VERIFICATION: flag("false"),
      // Provider-side ceiling (all users combined, per process, per IST day). 0 blocks provider calls.
      AI_DAILY_REQUEST_BUDGET: z.coerce.number().int().min(0).max(1_000_000).default(1500),
      AI_MAX_RETRIES: z.coerce.number().int().min(0).max(3).default(1),
      AI_MODEL_PRICING: pricing,
      USD_INR_RATE: z.coerce.number().positive().optional(),
      FIELD_ENCRYPTION_KEYS_PREVIOUS: keyList,
      // Freemium plans (pricing is an unvalidated product hypothesis; everything is configurable).
      PLAN_FREE_AI_DAILY: z.coerce.number().int().min(0).max(10_000).default(5),
      PLAN_PLUS_AI_DAILY: z.coerce.number().int().min(0).max(10_000).default(100),
      PLAN_FREE_FAMILY_MEMBERS: z.coerce.number().int().min(0).max(20).default(1),
      PLAN_PLUS_FAMILY_MEMBERS: z.coerce.number().int().min(0).max(20).default(6),
      PLAN_PLUS_PRICE_INR: z.coerce.number().int().min(1).max(100_000).default(49),
      PLAN_PLUS_YEARLY_PRICE_INR: z.coerce.number().int().min(1).max(1_000_000).default(499),
      PLAN_PLUS_YEARLY_DAYS: z.coerce.number().int().min(1).max(400).default(365),
      PLAN_PLUS_PERIOD_DAYS: z.coerce.number().int().min(1).max(366).default(30),
      // "sandbox" = clearly labelled simulated payments (refused in production); "none" = billing off.
      PAYMENTS_PROVIDER: z.enum(["sandbox", "none"]).default("sandbox"),
      PAYMENT_WEBHOOK_SECRET: optionalSecret,
      // System Lab / Judge Demo Mode: admin-only fault injection on synthetic fixtures. Never in production.
      DEMO_LAB_ENABLED: flag("false"),
      NOTIFICATION_DAILY_CAP: z.coerce.number().int().min(1).max(100).default(10),
      // Live catalogue synchronisation (authorised data.gov.in OGD API registers).
      CATALOG_SYNC_ENABLED: flag("true"),
      CATALOG_SYNC_CRON: z.string().default("20 */6 * * *"),
      // Minimum gap between two requests to the source (politeness / rate limits).
      CATALOG_REQUEST_DELAY_MS: z.coerce.number().int().min(0).max(30000).default(1100),
      // Fractional usage credits: cost in half-credit units (1 credit = 2 units).
      CREDIT_UNITS_SMALL_TALK: z.coerce.number().int().min(0).max(20).default(1),
      CREDIT_UNITS_STANDARD: z.coerce.number().int().min(0).max(20).default(2),
      DEADLINE_REMINDER_DAYS: days("14,3"),
      FEATURE_ONBOARDING_TOUR: flag("true"),
      FEATURE_ELIGIBILITY_POPUP: flag("true"),
      FEATURE_FRESHNESS_CHECK: flag("true"),
      FEATURE_DOCUMENT_PATHFINDER: flag("true"),
      // Private encrypted document storage (local development directory or private AWS S3 bucket).
      DOCUMENT_STORAGE_PROVIDER: z.enum(["local", "s3", "none"]).default("local"),
      DOCUMENT_STORAGE_LOCAL_DIR: z.string().trim().optional(),
      DOCUMENT_S3_BUCKET: optionalSecret,
      DOCUMENT_S3_REGION: z.string().trim().regex(/^[a-z0-9-]+$/).default("ap-south-1"),
      DOCUMENT_S3_PREFIX: z.string().trim().default("private-documents/"),
      DOCUMENT_RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(365),
      DOCUMENT_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(15).max(300).default(60),
      AWS_ACCESS_KEY_ID: optionalSecret,
      AWS_SECRET_ACCESS_KEY: optionalSecret,
      AWS_SESSION_TOKEN: optionalSecret,
      // Limited UK GOV.UK Content API browse-only pilot.
      UK_CATALOG_ENABLED: flag("true"),
      UK_ALLOWED_SOURCE_DOMAINS: list("content-api.publishing.service.gov.uk,www.gov.uk,gov.uk"),
    })
    .safeParse(input);
  if (!parsed.success)
    throw Error(
      "Invalid environment variables: " +
        parsed.error.issues.map((i) => i.path.join(".")).join(", "),
    );
  if (
    parsed.data.NODE_ENV === "production" &&
    parsed.data.CORS_ORIGINS.some((s) => !s.startsWith("https://"))
  )
    throw Error("Production requires HTTPS frontend origins");
  if (parsed.data.NODE_ENV === "production" && parsed.data.DEMO_LAB_ENABLED)
    throw Error("DEMO_LAB_ENABLED must not be set in production");
  if (!parsed.data.SUPPORTED_LANGUAGES.includes(parsed.data.DEFAULT_LANGUAGE))
    throw Error("DEFAULT_LANGUAGE must be one of SUPPORTED_LANGUAGES");
  parsed.data.GEMINI_CHAT_MODEL ??= parsed.data.GEMINI_MODEL;
  return parsed.data;
}
