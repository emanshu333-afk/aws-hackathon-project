// Application-link audit. Every curated application URL (and the official source URL) is fetched
// through safeFetch — HTTPS only, official-domain allowlist checked on every redirect hop, private
// addresses refused — and the real destination is recorded. Results are stored on the scheme
// (applicationLinkCheck) so the UI never presents a broken link as a working application link.
//
// The audit only records facts (HTTP status, final URL, page title). Whether a page is a direct
// application form, a registration entry or instructions is a human classification recorded in
// data/application-links.js together with the evidence used.
import { safeFetch, htmlToText } from "../lib/fetcher.js";
import { SCHEMES } from "../data/schemes.js";
import { APPLICATION_LINKS } from "../data/application-links.js";

const titleOf = (html) => {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return m ? htmlToText(m[1]).slice(0, 160) : null;
};

export async function checkUrl(url, { allowedDomains, timeoutMs = 15000, fetchImpl = safeFetch } = {}) {
  const trace = [];
  const started = Date.now();
  try {
    const res = await fetchImpl(url, { allowedDomains, timeoutMs, maxBytes: 2 * 1024 * 1024, maxRedirects: 6, trace });
    const html = /html/i.test(res.contentType) ? res.body.toString("utf8") : "";
    const ok = res.status >= 200 && res.status < 400;
    return { url, ok, httpStatus: res.status, finalUrl: res.url, redirects: trace, title: html ? titleOf(html) : null, contentType: res.contentType, latencyMs: Date.now() - started, checkedAt: new Date().toISOString(), error: ok ? null : `HTTP_${res.status}` };
  } catch (e) {
    // A response larger than the audit limit still proves the server answered on an official domain.
    if (e.code === "TOO_LARGE") return { url, ok: true, httpStatus: null, finalUrl: trace.at(-1)?.to ?? url, redirects: trace, title: null, latencyMs: Date.now() - started, checkedAt: new Date().toISOString(), error: null, note: "Responded; body larger than the 2 MB audit limit (typically a PDF)" };
    return { url, ok: false, httpStatus: null, finalUrl: trace.at(-1)?.to ?? null, redirects: trace, title: null, latencyMs: Date.now() - started, checkedAt: new Date().toISOString(), error: e.code ?? "NETWORK_ERROR" };
  }
}

export function makeLinkAudit(db, config, { fetchImpl } = {}) {
  async function run({ schemes = SCHEMES } = {}) {
    const allowedDomains = config.ALLOWED_SOURCE_DOMAINS;
    const report = [];
    for (const s of schemes) {
      const meta = APPLICATION_LINKS[s.id] ?? null;
      const urls = [...new Set([meta?.url, s.applicationUrl, s.sourceUrl].filter(Boolean))];
      const checks = [];
      for (const u of urls) checks.push({ role: u === meta?.url ? "APPLICATION_ENTRY" : u === s.applicationUrl ? "LEGACY_APPLICATION_URL" : "OFFICIAL_SOURCE", ...(await checkUrl(u, { allowedDomains, timeoutMs: config.FETCH_TIMEOUT_MS, fetchImpl })) });
      const entry = checks.find((c) => c.role === "APPLICATION_ENTRY") ?? checks.find((c) => c.role === "LEGACY_APPLICATION_URL") ?? null;
      const record = { schemeId: s.id, name: s.name, classification: meta?.mode ?? "UNKNOWN", checkedAt: new Date().toISOString(), entryOk: entry?.ok ?? false, checks };
      report.push(record);
      await db.scheme.updateMany({ where: { id: s.id }, data: { applicationLinkCheck: { checkedAt: record.checkedAt, ok: record.entryOk, httpStatus: entry?.httpStatus ?? null, finalUrl: entry?.finalUrl ?? null, redirects: entry?.redirects ?? [], title: entry?.title ?? null, error: entry?.error ?? null } } });
    }
    return { checkedAt: new Date().toISOString(), schemes: report.length, urlsChecked: report.reduce((n, r) => n + r.checks.length, 0), working: report.filter((r) => r.entryOk).length, report };
  }
  return { run };
}
