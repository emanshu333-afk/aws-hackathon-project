// Official source access: fetch + text extraction + hashing, and the citizen-facing freshness
// check. Freshness never modifies approved rules: it only reports and flags for human review.
import { createHash } from "node:crypto";
import { safeFetch, htmlToText, normalizeText, FetchError } from "../lib/fetcher.js";

export const sha256 = (s) => createHash("sha256").update(s).digest("hex");

export async function extractPdfText(buffer) {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { text, totalPages } = await extractText(pdf, { mergePages: true });
  return { text: String(text), pages: totalPages };
}

/** Fetch an official URL and return normalized text + hash. Sends conditional headers when known. */
export async function fetchSource(url, config, { fetcher = safeFetch, validators } = {}) {
  const conditional = {};
  if (validators?.etag) conditional["if-none-match"] = validators.etag;
  if (validators?.lastModified) conditional["if-modified-since"] = validators.lastModified;
  const res = await fetcher(url, { allowedDomains: config.ALLOWED_SOURCE_DOMAINS, timeoutMs: config.FETCH_TIMEOUT_MS, maxBytes: 20 * 1024 * 1024, headers: conditional });
  if (res.status === 304) return { url: res.url, status: 304, notModified: true, fetchedAt: res.fetchedAt, etag: res.etag ?? validators?.etag ?? null, lastModified: res.lastModified ?? validators?.lastModified ?? null };
  if (res.status !== 200) throw new FetchError("HTTP_" + res.status, `Source returned HTTP ${res.status}`);
  let text;
  if (res.contentType === "application/pdf" || res.body.subarray(0, 5).toString() === "%PDF-") text = (await extractPdfText(res.body)).text;
  else text = htmlToText(res.body.toString("utf8"));
  const normalized = normalizeText(text);
  if (normalized.length < 200) throw new FetchError("NO_CONTENT", "Source has no readable text (possibly rendered by JavaScript)");
  return { url: res.url, status: res.status, text, normalized, hash: sha256(normalized), fetchedAt: res.fetchedAt, etag: res.etag ?? null, lastModified: res.lastModified ?? null };
}

/** Citations grouped by URL for a rule version. */
export function citationsOf(version) {
  const out = [];
  const walk = (o) => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === "object") {
      if (typeof o.quote === "string" && typeof o.url === "string") out.push({ url: o.url, quote: o.quote });
      Object.values(o).forEach(walk);
    }
  };
  walk([version.rules, version.documents, version.benefits, version.procedure, version.compatibility, version.assurance?.applicationWindow]);
  const byUrl = new Map();
  for (const c of out) {
    if (!byUrl.has(c.url)) byUrl.set(c.url, new Set());
    byUrl.get(c.url).add(c.quote);
  }
  return byUrl;
}

export function makeSourceService(db, config, { fetcher } = {}) {
  const inflight = new Map(); // schemeId -> Promise (dedupe simultaneous checks)
  const limit = config.FETCH_MAX_CONCURRENCY ?? 2;
  let running = 0;
  const queue = [];
  const slot = async (fn) => {
    if (running >= limit) await new Promise((r) => queue.push(r));
    running++;
    try {
      return await fn();
    } finally {
      running--;
      queue.shift()?.();
    }
  };

  /**
   * Freshness check for a scheme. Status values:
   *  UNCHANGED            content identical to the verified baseline
   *  CHANGED_RULES_INTACT page changed but every cited sentence is still present
   *  REVIEW_REQUIRED      a cited sentence disappeared — rules may be outdated (flagged for review)
   *  UNREACHABLE          official site unavailable; last verified data is shown
   */
  async function checkFreshness(scheme, { force = false, waitMs = null } = {}) {
    if (!config.FEATURE_FRESHNESS_CHECK) return { status: "DISABLED", lastVerifiedAt: scheme.lastVerifiedAt };
    const cacheMs = (config.FRESHNESS_CACHE_MINUTES ?? 360) * 60e3;
    if (!force && scheme.sourceCheckedAt && Date.now() - new Date(scheme.sourceCheckedAt).getTime() < cacheMs)
      return summarize(scheme, { cached: true });
    if (!config.GOVERNMENT_API_ENABLED) return summarize(scheme, { cached: true, note: "Live checks are disabled; showing last verified data." });
    let p = inflight.get(scheme.id);
    if (!p) {
      p = slot(() => runCheck(scheme)).finally(() => inflight.delete(scheme.id));
      inflight.set(scheme.id, p);
      p.catch(() => {});
    }
    if (waitMs == null) return p;
    // Non-blocking mode: answer with reviewed local data if the live check takes longer.
    const timeout = new Promise((resolve) => setTimeout(() => resolve(null), waitMs).unref?.());
    const done = await Promise.race([p, timeout]);
    return done ?? summarize(scheme, { cached: true, refreshing: true, note: "Checking the official page in the background; showing reviewed local data meanwhile. Ask again shortly for the live result." });
  }

  async function runCheck(scheme) {
    const byUrl = citationsOf(scheme.version ?? {});
    const urls = [...new Set([scheme.sourceUrl, ...byUrl.keys()])];
    const results = [];
    for (const url of urls) {
      try {
        const last = await db.sourceSnapshot.findFirst({ where: { url }, orderBy: { fetchedAt: "desc" }, select: { contentHash: true, etag: true, lastModified: true, text: true } });
        let src = await fetchSource(url, config, { fetcher, validators: last ? { etag: last.etag, lastModified: last.lastModified } : undefined });
        // 304 Not Modified: reuse the stored snapshot (same content, no download).
        if (src.notModified) src = { ...src, normalized: normalizeText(last.text), hash: last.contentHash, status: 304 };
        const quotes = [...(byUrl.get(url) ?? [])];
        const missing = quotes.filter((q) => !src.normalized.includes(normalizeText(q)));
        if (!src.notModified && (!last || last.contentHash !== src.hash))
          await db.sourceSnapshot.create({ data: { schemeId: scheme.id, url, contentHash: src.hash, text: src.text.slice(0, 300_000), httpStatus: src.status, etag: src.etag ?? null, lastModified: src.lastModified ?? null } });
        results.push({ url, reachable: true, notModified: Boolean(src.notModified), changedSinceLastSnapshot: Boolean(last && last.contentHash !== src.hash), firstSnapshot: !last, quotesChecked: quotes.length, missingQuotes: missing });
      } catch (e) {
        results.push({ url, reachable: false, error: e.code ?? "FETCH_FAILED", message: e instanceof FetchError ? e.message : "Source unreachable" });
      }
    }
    const reachable = results.filter((r) => r.reachable);
    const missingQuotes = reachable.flatMap((r) => r.missingQuotes.map((q) => ({ url: r.url, quote: q })));
    let status;
    if (missingQuotes.length || (scheme.sourceStatus === "REVIEW_REQUIRED" && reachable.length !== results.length)) status = "REVIEW_REQUIRED";
    else if (reachable.length !== results.length) status = "UNREACHABLE";
    else if (reachable.some((r) => r.changedSinceLastSnapshot)) status = "CHANGED_RULES_INTACT";
    else status = "UNCHANGED";
    const now = new Date();
    const prev = scheme.sourceStatus;
    const data = { sourceCheckedAt: now, sourceStatus: status };
    if (status === "CHANGED_RULES_INTACT" || status === "REVIEW_REQUIRED") data.sourceChangedAt = now;
    // All cited sentences re-confirmed on the live official page => re-verified today.
    if (status === "UNCHANGED" || status === "CHANGED_RULES_INTACT") data.lastVerifiedAt = now;
    await db.scheme.update({ where: { id: scheme.id }, data });
    if (status === "REVIEW_REQUIRED" && prev !== "REVIEW_REQUIRED")
      await db.auditLog.create({ data: { action: "SOURCE_CHANGE_DETECTED", target: scheme.id, meta: { missingQuotes: missingQuotes.length } } });
    return summarize({ ...scheme, ...data }, { cached: false, sources: results, missingQuotes });
  }

  function summarize(scheme, extra = {}) {
    const status = scheme.sourceStatus ?? "UNCHECKED";
    const message = {
      UNCHECKED: "Not yet checked against the live official page.",
      UNCHANGED: "Official page checked: no changes since the rules were verified.",
      CHANGED_RULES_INTACT: `Fairshare detected a change on the official page on ${fmt(scheme.sourceChangedAt)} (detection date, not an official update date). Every rule we use is still stated there.`,
      REVIEW_REQUIRED: `Fairshare detected a change on the official page on ${fmt(scheme.sourceChangedAt)} (detection date). Some text our rules rely on is no longer there — verify on the official site before applying. A review task was created; the rules have not been changed automatically.`,
      UNREACHABLE: `The official website could not be reached right now. Showing information last verified on ${fmt(scheme.lastVerifiedAt)}.`,
    }[status];
    return {
      schemeId: scheme.id, status, message, warn: status === "REVIEW_REQUIRED" || status === "UNREACHABLE",
      lastVerifiedAt: scheme.lastVerifiedAt, checkedAt: scheme.sourceCheckedAt ?? null, sourceChangedAt: scheme.sourceChangedAt ?? null,
      sourceUrl: scheme.sourceUrl, dataOrigin: extra.cached ? "CACHED" : "LIVE", ...extra,
    };
  }

  return { checkFreshness, fetchSource: (url) => fetchSource(url, config, { fetcher }), slot };
}

const fmt = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "an earlier date");
