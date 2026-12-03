// data.gov.in Open Government Data API adapter.
// Used for (1) attaching official open datasets (e.g. beneficiary statistics) to schemes and
// (2) discovering candidate schemes for human review. It does NOT provide eligibility rules.
// Results are cached (default 24 h) and requests are serialized to stay well within rate limits.
// The API key is only ever sent server-side and never returned to clients.
export class DataGovUnavailable extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function makeDataGov(config, { fetchImpl = fetch, ttlMs = 24 * 3600e3 } = {}) {
  const cache = new Map();
  let chain = Promise.resolve();
  const stats = { calls: 0, cacheHits: 0, failures: 0, lastError: null };
  const enabled = () => config.GOVERNMENT_API_ENABLED && Boolean(config.DATA_GOV_API_KEY);

  async function call(params) {
    if (!config.GOVERNMENT_API_ENABLED) throw new DataGovUnavailable("DISABLED", "Government API access is disabled");
    if (!config.DATA_GOV_API_KEY) throw new DataGovUnavailable("NOT_CONFIGURED", "data.gov.in API key not configured");
    const key = JSON.stringify(params);
    const hit = cache.get(key);
    if (hit && hit.exp > Date.now()) {
      stats.cacheHits++;
      return hit.value;
    }
    const run = async () => {
      const qs = new URLSearchParams({ format: "json", ...params, "api-key": config.DATA_GOV_API_KEY });
      stats.calls++;
      let res;
      try {
        res = await fetchImpl(`https://api.data.gov.in/lists?${qs}`, { signal: AbortSignal.timeout(config.FETCH_TIMEOUT_MS ?? 15000) });
      } catch {
        throw new DataGovUnavailable("UNREACHABLE", "data.gov.in is unreachable");
      }
      if (res.status === 429) throw new DataGovUnavailable("RATE_LIMITED", "data.gov.in rate limit reached");
      if (res.status === 401 || res.status === 403) throw new DataGovUnavailable("INVALID_KEY", "data.gov.in rejected the API key");
      if (!res.ok) throw new DataGovUnavailable("PROVIDER_ERROR", `data.gov.in returned ${res.status}`);
      const json = await res.json().catch(() => null);
      if (!json || json.status !== "ok") throw new DataGovUnavailable("PROVIDER_ERROR", "Unexpected data.gov.in response");
      return json;
    };
    // Serialize calls (one at a time) — simple and polite.
    const p = chain.then(run, run);
    chain = p.catch(() => {});
    try {
      const value = await p;
      cache.set(key, { value, exp: Date.now() + ttlMs });
      return value;
    } catch (e) {
      stats.failures++;
      stats.lastError = e.code;
      if (hit) return hit.value; // serve stale on failure
      throw e;
    }
  }

  /** Official datasets whose title matches a query (e.g. a scheme name). */
  async function datasets(title, limit = 5) {
    const json = await call({ offset: "0", limit: String(limit), "filters[title]": title, "filters[active]": "1" });
    return {
      total: json.total,
      items: (json.records ?? []).map((r) => ({
        id: r.index_name,
        title: r.title,
        organisation: (r.org ?? []).map((o) => String(o).trim()).filter(Boolean),
        orgType: r.org_type ?? null,
        updated: r.updated_date ?? null,
        fields: (r.field ?? []).filter((f) => !["document_id", "resource_uuid"].includes(f.id)).map((f) => f.name),
        url: `https://www.data.gov.in/search?title=${encodeURIComponent(r.title)}`,
      })),
    };
  }

  async function health() {
    try {
      const json = await call({ offset: "0", limit: "1", "filters[title]": "Yojana" });
      return { ok: true, totalSchemeDatasets: json.total };
    } catch (e) {
      return { ok: false, code: e.code };
    }
  }

  return { datasets, health, enabled, stats: () => ({ ...stats, enabled: enabled(), cachedQueries: cache.size }) };
}
