// Limited UK browse-only pilot backed by the official GOV.UK Content API.
//
// Guarantees:
//  - Non-visa, non-immigration citizen support pages only (zero visa processing or immigration rules).
//  - Uses the country-specific UK official-domain allowlist (never weakens India's .gov.in/.nic.in allowlist).
//  - Browse-only: entries live in CatalogScheme with country="GB" and linkedSchemeId=null, and are NEVER
//    fed into the deterministic eligibility engine.
//  - Normal page requests read from the stored database cache; syncs use bounded retries + polite delay.
import { createHash } from "node:crypto";
import { hostAllowed } from "../lib/fetcher.js";

const GOVUK_CONTENT_API = "https://www.gov.uk/api/content/";
const sha = (v) => createHash("sha256").update(typeof v === "string" ? v : JSON.stringify(v)).digest("hex");

/** Curated non-visa, non-immigration UK public support & service pages. */
export const UK_PILOT_PAGES = [
  { slug: "universal-credit", categories: ["employment", "social-welfare", "housing"], ministry: "Department for Work and Pensions" },
  { slug: "child-benefit", categories: ["children", "family-support"], ministry: "HM Revenue & Customs" },
  { slug: "pension-credit", categories: ["social-welfare", "pensions"], ministry: "Department for Work and Pensions" },
  { slug: "pip", categories: ["health", "social-welfare"], ministry: "Department for Work and Pensions" },
  { slug: "attendance-allowance", categories: ["health", "social-welfare"], ministry: "Department for Work and Pensions" },
  { slug: "carers-allowance", categories: ["social-welfare", "family-support"], ministry: "Department for Work and Pensions" },
  { slug: "winter-fuel-payment", categories: ["energy", "social-welfare"], ministry: "Department for Work and Pensions" },
  { slug: "apply-free-school-meals", categories: ["education", "children"], ministry: "Department for Education" },
  { slug: "help-nhs-costs", categories: ["health"], ministry: "NHS / Department of Health and Social Care" },
  { slug: "apply-council-tax-reduction", categories: ["housing", "social-welfare"], ministry: "UK Local Councils" },
];

export function makeUkCatalogService(db, config, { fetchImpl = fetch, log = null, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => new Date() } = {}) {
  let running = null;
  const allowedDomains = config.UK_ALLOWED_SOURCE_DOMAINS ?? ["content-api.publishing.service.gov.uk", "www.gov.uk", "gov.uk"];
  const enabled = () => Boolean(config.UK_CATALOG_ENABLED ?? true);

  function assertAllowedUrl(rawUrl) {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:" || !hostAllowed(u.hostname, allowedDomains)) {
      throw Object.assign(new Error("UK source URL outside official allowlist"), { code: "DOMAIN_NOT_ALLOWED" });
    }
    return u.toString();
  }

  async function fetchPage(slug) {
    const apiUrl = assertAllowedUrl(`${GOVUK_CONTENT_API}${encodeURIComponent(slug)}`);
    for (let attempt = 0; attempt < 2; attempt++) {
      let res;
      try {
        res = await fetchImpl(apiUrl, {
          headers: { accept: "application/json", "user-agent": "FairShare/1.0 (uk-browse-pilot)" },
          redirect: "error",
          signal: AbortSignal.timeout(config.FETCH_TIMEOUT_MS ?? 15000),
        });
      } catch {
        if (attempt === 0) {
          await sleep(300);
          continue;
        }
        throw Object.assign(new Error("GOV.UK Content API unreachable"), { code: "UNREACHABLE" });
      }
      if ((res.status === 429 || res.status >= 500) && attempt === 0) {
        await sleep(500);
        continue;
      }
      if (!res.ok) throw Object.assign(new Error(`GOV.UK HTTP ${res.status}`), { code: "PROVIDER_ERROR", httpStatus: res.status });
      const json = await res.json().catch(() => null);
      if (!json?.title || !json?.base_path) throw Object.assign(new Error("Unexpected GOV.UK response"), { code: "INVALID_RESPONSE" });
      return json;
    }
    throw Object.assign(new Error("GOV.UK Content API failed"), { code: "PROVIDER_ERROR" });
  }

  async function sync({ trigger = "uk_manual" } = {}) {
    if (!enabled()) return { status: "SKIPPED", reason: "DISABLED" };
    if (running) return { status: "ALREADY_RUNNING" };
    const syncTrigger = trigger.startsWith("uk_") ? trigger : `uk_${trigger}`;
    running = (async () => {
      const startedAt = now();
      const run = await db.catalogSyncRun.create({ data: { trigger: syncTrigger, status: "RUNNING", startedAt } });
      const stats = { country: "GB", fetched: 0, created: 0, updated: 0, unchanged: 0, failed: 0, pages: {} };
      const syncedIds = [];
      for (const page of UK_PILOT_PAGES) {
        try {
          await sleep(150);
          const data = await fetchPage(page.slug);
          const canonicalUrl = assertAllowedUrl(`https://www.gov.uk${data.base_path}`);
          const orgTitle = data.links?.organisations?.[0]?.title ?? page.ministry;
          const published = data.public_updated_at ? new Date(data.public_updated_at) : null;
          const dedupeKey = `GB|${page.slug}`;
          const id = "uk_" + sha(dedupeKey).slice(0, 24);
          const summary = data.description
            ? `${String(data.description).trim()} (Browse-only GOV.UK guide; FairShare does not assess UK eligibility.)`
            : `Official GOV.UK service page (${orgTitle}). Browse-only; FairShare does not assess UK eligibility.`;
          const payload = {
            country: "GB",
            name: String(data.title).slice(0, 300),
            ministry: String(orgTitle).slice(0, 300),
            level: "CENTRAL",
            state: null,
            categories: page.categories,
            description: summary,
            source: "gov.uk",
            sourceDatasetId: `govuk-content-api:${page.slug}`,
            sourceTitle: "GOV.UK Content API",
            sourceOrg: String(orgTitle).slice(0, 300),
            sourceUrl: canonicalUrl,
            applicationUrl: canonicalUrl,
            applicationMode: "OFFICIAL_INSTRUCTIONS",
            sourcePublishedAt: published && !Number.isNaN(published.getTime()) ? published : null,
            registers: [{ datasetId: page.slug, title: "GOV.UK Content API", updatedDate: data.public_updated_at ?? null }],
            linkedSchemeId: null,
            status: "LISTED",
          };
          const contentHash = sha({ ...payload, sourcePublishedAt: payload.sourcePublishedAt?.toISOString() ?? null });
          const existing = await db.catalogScheme.findUnique({ where: { id }, select: { id: true, contentHash: true } });
          const ts = now();
          if (!existing) {
            await db.catalogScheme.create({ data: { id, dedupeKey, ...payload, contentHash, firstSeenRunId: run.id, firstSeenAt: ts, lastSeenAt: ts, lastChangedAt: ts } });
            stats.created++;
          } else if (existing.contentHash !== contentHash) {
            await db.catalogScheme.update({ where: { id }, data: { ...payload, contentHash, lastSeenAt: ts, lastChangedAt: ts } });
            stats.updated++;
          } else {
            await db.catalogScheme.update({ where: { id }, data: { lastSeenAt: ts, status: "LISTED" } });
            stats.unchanged++;
          }
          syncedIds.push(id);
          stats.fetched++;
          stats.pages[page.slug] = { status: "FETCHED", url: canonicalUrl };
        } catch (e) {
          stats.failed++;
          stats.pages[page.slug] = { status: "FAILED", error: e.code ?? "ERROR" };
          log?.warn?.({ slug: page.slug, code: e.code }, "UK GOV.UK pilot page sync failed");
        }
      }
      const status = stats.failed === 0 ? "SUCCEEDED" : stats.fetched > 0 ? "PARTIAL" : "FAILED";
      const finished = await db.catalogSyncRun.update({
        where: { id: run.id },
        data: { status, stats, finishedAt: now(), error: status === "FAILED" ? "GOV.UK Content API unavailable; cached pages preserved." : null },
      });
      return { runId: run.id, status, startedAt, finishedAt: finished.finishedAt, stats };
    })();
    try {
      return await running;
    } catch (e) {
      await db.catalogSyncRun.updateMany({ where: { trigger: syncTrigger, status: "RUNNING" }, data: { status: "FAILED", finishedAt: now(), error: "UK sync failed" } }).catch(() => {});
      throw e;
    } finally {
      running = null;
    }
  }

  async function status() {
    const [lastOk, lastAttempt, listed] = await Promise.all([
      db.catalogSyncRun.findFirst({ where: { trigger: { startsWith: "uk_" }, status: { in: ["SUCCEEDED", "PARTIAL"] } }, orderBy: { startedAt: "desc" } }),
      db.catalogSyncRun.findFirst({ where: { trigger: { startsWith: "uk_" } }, orderBy: { startedAt: "desc" } }),
      db.catalogScheme.count({ where: { country: "GB", status: "LISTED" } }),
    ]);
    return {
      country: "GB",
      mode: "BROWSE_ONLY",
      source: { name: "GOV.UK Content API (www.gov.uk/api/content)", api: "https://www.gov.uk/api/content", keyRequired: false, enabled: enabled() },
      lastSuccessfulSyncAt: lastOk?.finishedAt ?? null,
      lastSuccessfulStatus: lastOk?.status ?? null,
      lastAttempt: lastAttempt ? { status: lastAttempt.status, startedAt: lastAttempt.startedAt, finishedAt: lastAttempt.finishedAt, error: lastAttempt.error } : null,
      refreshing: Boolean(running) || lastAttempt?.status === "RUNNING",
      servedFrom: "DATABASE_CACHE",
      counts: { listed, verifiedEligibilityRules: 0 },
    };
  }

  return { sync, status, enabled, isRunning: () => Boolean(running) };
}
