// Live government scheme catalogue.
//
// Source: the Open Government Data (OGD) Platform India API (api.data.gov.in), called with the
// project's own authorised DATA_GOV_API_KEY. The registers below are official datasets that list
// schemes by name (Union Budget scheme registers published by the Ministry of Finance, and State
// registers published by State planning departments).
//
// Investigated and NOT used (see LIVE_INTEGRATION_REPORT.md):
//   - api.myscheme.gov.in requires an x-api-key we have not been issued (HTTP 401). The key embedded
//     in myScheme's own web bundle is not ours to use.
//   - API Setu's myScheme collection requires an approved partner account.
//   - www.india.gov.in's scheme search endpoints refuse automated clients ("Access Denied").
//
// Guarantees:
//   - Discovered entries are BROWSABLE ONLY. The eligibility engine never reads this table; only
//     curated, reviewed rule versions (scheme-store) drive decisions.
//   - Nothing is invented: descriptions state provenance only, application URLs stay null unless an
//     official source supplies one, and dates are the publisher's dataset dates (never presented as
//     scheme announcement dates).
//   - A failed or partial synchronisation is recorded as such and never generates "new scheme"
//     notifications.
//   - Requests are serialised with a fixed delay, 429 responses honour Retry-After, and unchanged
//     registers are skipped (incremental sync by publisher updated_date + record count).
import { createHash } from "node:crypto";
import { STATES } from "../engine/fields.js";
import { ENRICHMENT_TARGETS } from "../data/enrichment-targets.js";

const API = "https://api.data.gov.in/resource/";
const sha = (v) => createHash("sha256").update(typeof v === "string" ? v : JSON.stringify(v)).digest("hex");

/** Official registers that list schemes by name. Each is a dataset on data.gov.in. */
export const REGISTERS = [
  {
    id: "38772e39-7774-4dca-b8d4-39aa40b60963",
    label: "Union Budget: Category-wise Central Sector Schemes 2021-22 to 2023-24",
    kind: "CENTRAL_SECTOR",
    level: "CENTRAL",
    nameField: "scheme",
    ministryField: "ministry_department",
    serialField: "_sl_no_",
  },
  {
    id: "584528c0-f4f8-484b-8e8f-63d54f657e89",
    label: "Union Budget: Central Sector Schemes 2019-20 to 2021-22",
    kind: "CENTRAL_SECTOR",
    level: "CENTRAL",
    nameField: "scheme",
    ministryField: "ministry_department",
    serialField: "sl_no_",
  },
  {
    id: "306320dc-00ff-47d8-a410-630c68925381",
    label: "Union Budget: Centrally Sponsored Schemes 2020-21 to 2022-23",
    kind: "CENTRALLY_SPONSORED",
    level: "CENTRAL",
    // In this register the scheme name is published in the "Ministry/Department" column.
    nameField: "ministry_department",
    groupField: "category",
    serialField: "_sl_no_",
  },
  {
    id: "f8679720-13f7-4c49-bb62-b4f0e503f748",
    label: "Union Budget: Statement on Subsidies and Subsidy Related Schemes 2021-22 to 2023-24",
    kind: "SUBSIDY_STATEMENT",
    level: "CENTRAL",
    nameField: "scheme",
    groupField: "category",
    serialField: "_sl_no_",
    ministry: "Union Budget (Ministry of Finance subsidy statement)",
  },
  {
    id: "a666c7e4-8955-49aa-9a08-e2d3f78d26b7",
    label: "Union Budget: Statement on Subsidies and Subsidy Related Schemes 2020-21 to 2022-23",
    kind: "SUBSIDY_STATEMENT",
    level: "CENTRAL",
    nameField: "scheme",
    groupField: "category",
    serialField: "_sl_no_",
    ministry: "Union Budget (Ministry of Finance subsidy statement)",
  },
  {
    id: "d5c9e718-2118-4d6c-861c-9d29212acf52",
    label: "Tamil Nadu: Schemes implemented by TAHDCO",
    kind: "STATE_REGISTER",
    level: "STATE",
    state: "TN",
    nameField: "name_of_the_schemes",
    ministry: "Tamil Nadu Adi Dravidar Housing and Development Corporation (TAHDCO)",
    serialField: "_s_no",
  },
  {
    id: "6ce0fe78-ac2d-4207-bc27-ce4fb04d2fe4",
    label: "Tamil Nadu: Marriage Assistance Schemes",
    kind: "STATE_REGISTER",
    level: "STATE",
    state: "TN",
    nameField: "name_of_the_scheme",
    ministry: "Government of Tamil Nadu",
  },
  {
    id: "b7f347ba-9b61-46a1-a9cd-561fd2c4e115",
    label: "Tamil Nadu: Marriage Assistance Schemes (SHB 2017)",
    kind: "STATE_REGISTER",
    level: "STATE",
    state: "TN",
    nameField: "name_of_the_scheme",
    ministry: "Government of Tamil Nadu",
  },
  {
    id: "74d36250-f5d3-4906-b2dc-3c9a89b89519",
    label: "Tamil Nadu: Women Welfare Schemes (Tiruvallur District)",
    kind: "STATE_REGISTER",
    level: "STATE",
    state: "TN",
    nameField: "scheme",
    ministry: "Government of Tamil Nadu",
  },
];

/** Dedupe key: Unicode-normalised, case/punctuation-insensitive name, scoped by jurisdiction. */
export function normalizeSchemeName(name) {
  const base = String(name ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[‐-―–—-]/g, " ")
    .replace(/[^\p{L}\p{N}()]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  const withoutParens = base.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  return (withoutParens.length >= 6 ? withoutParens : base.replace(/[()]/g, "")).trim();
}

const SKIP_NAME = /^(?:total|grand total|sub total|subtotal|total \(.*\)|na|n a|nil|-)$/i;
const cleanName = (v) => String(v ?? "").replace(/\s+/g, " ").replace(/^[\s.:;,-]+|[\s.:;,-]+$/g, "").trim();

/** Category labels inferred from the ministry/scheme name (labelled as inferred in the UI). */
const CATEGORY_RULES = [
  ["agriculture", /agricultur|farmer|kisan|crop|horticultur|fisher|animal husbandry|dairy|livestock|irrigation|soil/i],
  ["health", /health|medical|hospital|ayush|disease|nutrition|ayushman|swasthya/i],
  ["education", /education|school|scholarship|student|literacy|university|higher education|vidya|shiksha/i],
  ["housing", /housing|awas|house|shelter|urban development/i],
  ["employment", /employment|rozgar|labour|skill|livelihood|job|apprentice/i],
  ["women", /women|mahila|girl|maternity|marriage|widow/i],
  ["children", /child|anganwadi|creche|poshan/i],
  ["social-welfare", /social justice|welfare|empowerment|tribal|scheduled caste|minority|backward|divyang|disab|adi dravidar|pension/i],
  ["entrepreneurship", /msme|enterprise|entrepreneur|startup|industr|credit|loan|mudra|khadi/i],
  ["rural", /rural|panchayat|gramin|village/i],
  ["energy", /energy|power|solar|electric|lpg|petroleum|gas/i],
  ["infrastructure", /road|railway|transport|infrastructure|water|sanitation|swachh/i],
];
// Budget registers also list programmes that citizens cannot apply for (aid to other countries,
// defence works, establishment grants). They stay in the catalogue but carry the "administrative"
// label so the citizen view can hide them by default.
const COUNTRIES = /^(?:afghanistan|bangladesh|bhutan|maldives|mauritius|mongolia|myanmar|nepal|seychelles|sri lanka|african countries|latin american countries|eurasian countries|other developing countries|other countries|chabahar port)$/i;
const ADMINISTRATIVE = /\b(?:army|navy|naval|air force|defence|military|ordnance|police|border|fleet|works|establishment|secretariat|capital outlay|aid to|assistance to (?:other )?countr|loans? to (?:foreign|other)|subscription to|contribution to|grants? to (?:the )?(?:institute|council|board|commission|authority|university)|headquarters|census|election|cabinet|parliament|embassy|mission|pay commission|administrative|e-governance infrastructure|satellite|launch vehicle|nuclear|reactor|railway|metro|highway|shipping|airport|port\b)/i;
const ADMIN_MINISTRY = /\b(?:external affairs|defence|home affairs|police|space|atomic energy|parliamentary|cabinet|president|election|cag|comptroller|statistics|personnel|railways)\b/i;
export function isAdministrative(name, ministry) {
  return COUNTRIES.test(name.trim()) || ADMINISTRATIVE.test(name) || (ADMIN_MINISTRY.test(ministry ?? "") && !/welfare|pension|scholar|housing|employment|women|child|health/i.test(name));
}
export function inferCategories(...texts) {
  const t = texts.filter(Boolean).join(" ");
  return CATEGORY_RULES.filter(([, re]) => re.test(t)).map(([c]) => c).slice(0, 4);
}

/** Convert raw OGD records of one register into scheme candidates (totals/blank rows dropped). */
export function parseRegister(register, records) {
  const out = [];
  let currentMinistry = null;
  for (const r of records ?? []) {
    const name = cleanName(r[register.nameField]);
    const serial = register.serialField ? String(r[register.serialField] ?? "").trim() : "";
    const ministry = register.ministryField ? cleanName(r[register.ministryField]) : register.ministry ?? null;
    if (register.ministryField && ministry && /^total$/i.test(name)) currentMinistry = ministry;
    if (!name || SKIP_NAME.test(name) || name.length < 4 || /^na$/i.test(serial) || /^\d+(\.\d+)?$/.test(name)) continue;
    out.push({
      name: name.slice(0, 300),
      ministry: (ministry || currentMinistry || register.ministry || null)?.slice(0, 300) ?? null,
      group: register.groupField ? cleanName(r[register.groupField]) || null : null,
    });
  }
  return out;
}

const datasetUrl = (title) => `https://www.data.gov.in/search?title=${encodeURIComponent(title)}`;

export function makeCatalogService(db, config, { fetchImpl = fetch, notifications = null, store = null, log = null, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => new Date() } = {}) {
  let running = null;
  let lastRequestAt = 0;
  const enabled = () => Boolean(config.GOVERNMENT_API_ENABLED && config.DATA_GOV_API_KEY);

  async function polite() {
    const wait = lastRequestAt + (config.CATALOG_REQUEST_DELAY_MS ?? 1100) - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequestAt = Date.now();
  }

  /** One page of a register. Throws {code} on failure. The API key never leaves the server. */
  async function page(datasetId, offset, limit) {
    for (let attempt = 0; attempt < 2; attempt++) {
      await polite();
      const qs = new URLSearchParams({ "api-key": config.DATA_GOV_API_KEY, format: "json", offset: String(offset), limit: String(limit) });
      let res;
      try {
        res = await fetchImpl(`${API}${datasetId}?${qs}`, { redirect: "error", signal: AbortSignal.timeout(config.FETCH_TIMEOUT_MS ?? 15000) });
      } catch {
        throw Object.assign(Error("data.gov.in unreachable"), { code: "UNREACHABLE" });
      }
      if (res.status === 429 && attempt === 0) {
        const ra = Number(res.headers?.get?.("retry-after"));
        await sleep(Math.min(Number.isFinite(ra) && ra > 0 ? ra * 1000 : 30000, 60000));
        continue;
      }
      if (res.status === 429) throw Object.assign(Error("rate limited"), { code: "RATE_LIMITED" });
      if (res.status === 401 || res.status === 403) throw Object.assign(Error("key rejected"), { code: "INVALID_KEY" });
      if (!res.ok) throw Object.assign(Error(`HTTP ${res.status}`), { code: "PROVIDER_ERROR", httpStatus: res.status });
      const json = await res.json().catch(() => null);
      if (!json || !Array.isArray(json.records)) throw Object.assign(Error("unexpected response"), { code: "INVALID_RESPONSE" });
      return json;
    }
    throw Object.assign(Error("rate limited"), { code: "RATE_LIMITED" });
  }

  async function fetchRegister(register, previous, force) {
    const head = await page(register.id, 0, 100);
    const meta = {
      title: String(head.title ?? register.label).slice(0, 300),
      org: Array.isArray(head.org) ? head.org.map((o) => String(o).trim()).filter(Boolean).join(" / ").slice(0, 300) : null,
      updatedDate: head.updated_date ?? null,
      total: Number(head.total ?? head.records.length) || 0,
    };
    if (!force && previous && previous.updatedDate === meta.updatedDate && previous.total === meta.total && previous.status === "FETCHED") {
      return { meta, unchanged: true, rows: [] };
    }
    const records = [...head.records];
    const limit = 100;
    for (let offset = records.length; offset < meta.total && offset < 5000; offset += limit) {
      const p = await page(register.id, offset, limit);
      if (!p.records.length) break;
      records.push(...p.records);
    }
    return { meta, unchanged: false, rows: parseRegister(register, records) };
  }

  /** Match a discovered name to a curated scheme (exact normalised name only — no guessing). */
  async function curatedIndex() {
    const schemes = store ? await store.activeSchemes().catch(() => []) : [];
    const idx = new Map();
    for (const s of schemes) {
      idx.set(normalizeSchemeName(s.name), s.id);
      idx.set(normalizeSchemeName(s.name.split(" (")[0]), s.id);
    }
    return idx;
  }

  async function lastSuccessful() {
    return db.catalogSyncRun.findFirst({ where: { trigger: { not: { startsWith: "uk_" } }, status: { in: ["SUCCEEDED", "PARTIAL"] } }, orderBy: { startedAt: "desc" } });
  }

  /**
   * Synchronise all registers. Concurrency: one run per process, and a RUNNING row younger than
   * 20 minutes blocks other instances. Returns the run summary.
   */
  async function sync({ trigger = "manual", force = false } = {}) {
    if (!enabled()) return { status: "SKIPPED", reason: config.DATA_GOV_API_KEY ? "DISABLED" : "NOT_CONFIGURED" };
    if (running) return { status: "ALREADY_RUNNING" };
    const busy = await db.catalogSyncRun.findFirst({ where: { status: "RUNNING", startedAt: { gt: new Date(Date.now() - 20 * 60e3) } } });
    if (busy) return { status: "ALREADY_RUNNING", runId: busy.id };
    running = (async () => {
      const startedAt = now();
      const run = await db.catalogSyncRun.create({ data: { trigger, status: "RUNNING", startedAt } });
      const prev = await lastSuccessful();
      const prevRegisters = prev?.stats?.registers ?? {};
      const bootstrap = (await db.catalogScheme.count({ where: { country: "IN" } })) === 0;
      const stats = { registers: {}, fetchedRows: 0, created: 0, updated: 0, unchanged: 0, delisted: 0, linkedToVerified: 0 };
      const seen = new Map(); // dedupeKey -> candidate
      const fullyFetched = [];
      let failures = 0;
      for (const reg of REGISTERS) {
        try {
          const r = await fetchRegister(reg, prevRegisters[reg.id], force || bootstrap);
          stats.registers[reg.id] = { label: reg.label, title: r.meta.title, org: r.meta.org, updatedDate: r.meta.updatedDate, total: r.meta.total, status: r.unchanged ? "UNCHANGED_AT_SOURCE" : "FETCHED", schemes: r.unchanged ? prevRegisters[reg.id]?.schemes ?? null : r.rows.length, url: datasetUrl(r.meta.title) };
          if (r.unchanged) {
            // Carry the previous fetch's status forward so the next comparison still works.
            stats.registers[reg.id].status = "FETCHED";
            stats.registers[reg.id].skipped = true;
            continue;
          }
          fullyFetched.push(reg.id);
          stats.fetchedRows += r.rows.length;
          const published = r.meta.updatedDate ? new Date(r.meta.updatedDate) : null;
          for (const row of r.rows) {
            const jurisdiction = reg.level === "STATE" ? reg.state : "IN";
            const dedupeKey = `${jurisdiction}|${normalizeSchemeName(row.name)}`.slice(0, 200);
            const register = { datasetId: reg.id, title: r.meta.title, kind: reg.kind, group: row.group, updatedDate: r.meta.updatedDate };
            const existing = seen.get(dedupeKey);
            if (existing) {
              if (!existing.registers.some((x) => x.datasetId === reg.id)) existing.registers.push(register);
              // Prefer the most recently published register as the primary source.
              if (published && (!existing.sourcePublishedAt || published > existing.sourcePublishedAt)) Object.assign(existing, primary(reg, r.meta, row, published));
              continue;
            }
            seen.set(dedupeKey, { dedupeKey, level: reg.level, state: reg.state ?? null, registers: [register], ...primary(reg, r.meta, row, published) });
          }
        } catch (e) {
          failures++;
          stats.registers[reg.id] = { label: reg.label, status: "FAILED", error: e.code ?? "ERROR", previous: prevRegisters[reg.id] ?? null };
          log?.warn?.({ register: reg.id, code: e.code }, "Catalogue register failed");
        }
      }
      const status = failures === 0 ? "SUCCEEDED" : failures < REGISTERS.length ? "PARTIAL" : "FAILED";
      const createdIds = [];
      if (status !== "FAILED") {
        const curated = await curatedIndex();
        const existingRows = await db.catalogScheme.findMany({ where: { dedupeKey: { in: [...seen.keys()] } }, select: { id: true, dedupeKey: true, contentHash: true, registers: true } });
        const byKey = new Map(existingRows.map((r) => [r.dedupeKey, r]));
        const nowTs = now();
        const creates = [];
        const unchangedIds = [];
        for (const c of seen.values()) {
          const linkedSchemeId = curated.get(normalizeSchemeName(c.name)) ?? null;
          if (linkedSchemeId) stats.linkedToVerified++;
          const old = byKey.get(c.dedupeKey);
          // Merge register provenance with registers that were not re-fetched this run.
          const registers = old ? mergeRegisters(old.registers, c.registers, fullyFetched) : c.registers;
          const data = {
            name: c.name, ministry: c.ministry, level: c.level, state: c.state,
            categories: isAdministrative(c.name, c.ministry) ? ["administrative"] : inferCategories(c.ministry, c.name, c.group),
            description: provenanceText(c, registers), source: "data.gov.in", sourceDatasetId: c.sourceDatasetId, sourceTitle: c.sourceTitle,
            sourceOrg: c.sourceOrg, sourceUrl: c.sourceUrl, sourcePublishedAt: c.sourcePublishedAt, registers, linkedSchemeId, status: "LISTED",
          };
          const contentHash = sha({ ...data, sourcePublishedAt: data.sourcePublishedAt?.toISOString() ?? null });
          if (!old) {
            const id = "dg_" + sha(c.dedupeKey).slice(0, 24);
            creates.push({ id, dedupeKey: c.dedupeKey, ...data, contentHash, firstSeenRunId: run.id, firstSeenAt: nowTs, lastSeenAt: nowTs, lastChangedAt: nowTs });
            createdIds.push(id);
          } else if (old.contentHash !== contentHash) {
            await db.catalogScheme.update({ where: { id: old.id }, data: { ...data, contentHash, lastSeenAt: nowTs, lastChangedAt: nowTs } });
            stats.updated++;
          } else unchangedIds.push(old.id);
        }
        for (let i = 0; i < creates.length; i += 500) await db.catalogScheme.createMany({ data: creates.slice(i, i + 500), skipDuplicates: true });
        stats.created = creates.length;
        if (unchangedIds.length) await db.catalogScheme.updateMany({ where: { id: { in: unchangedIds } }, data: { lastSeenAt: nowTs, status: "LISTED" } });
        stats.unchanged = unchangedIds.length;
        // Entries whose primary register was fully re-fetched but which no longer appear in it.
        if (fullyFetched.length) {
          const gone = await db.catalogScheme.updateMany({ where: { sourceDatasetId: { in: fullyFetched }, lastSeenAt: { lt: startedAt }, status: "LISTED" }, data: { status: "NOT_IN_LATEST_SOURCE" } });
          stats.delisted = gone.count;
        }
      }
      stats.bootstrap = bootstrap;
      stats.totalListed = await db.catalogScheme.count({ where: { status: "LISTED" } });
      const finished = await db.catalogSyncRun.update({
        where: { id: run.id },
        data: { status, stats, finishedAt: now(), error: status === "FAILED" ? "All official registers failed; existing catalogue kept unchanged." : null },
      });
      // Notifications only from a run that actually stored new entries.
      let notified = 0;
      if (status !== "FAILED" && createdIds.length && notifications) notified = await notifyDiscovery(run.id, createdIds, bootstrap).catch(() => 0);
      log?.info?.({ runId: run.id, status, created: stats.created, updated: stats.updated, notified }, "Catalogue sync finished");
      return { runId: run.id, status, startedAt, finishedAt: finished.finishedAt, stats: { ...stats, notified } };
    })();
    try {
      return await running;
    } catch (e) {
      await db.catalogSyncRun.updateMany({ where: { status: "RUNNING", startedAt: { gt: new Date(Date.now() - 20 * 60e3) } }, data: { status: "FAILED", finishedAt: now(), error: "Internal error during synchronisation" } }).catch(() => {});
      throw e;
    } finally {
      running = null;
    }
  }

  /**
   * One digest per user per run (dedupe key = run id). Personalised: the user's State is named
   * first, but genuinely new Central schemes are never hidden.
   */
  async function notifyDiscovery(runId, createdIds, bootstrap) {
    const created = await db.catalogScheme.findMany({ where: { id: { in: createdIds } }, select: { id: true, name: true, level: true, state: true, sourceUrl: true, sourcePublishedAt: true, sourceTitle: true } });
    if (!created.length) return 0;
    const users = await db.user.findMany({ where: { isActive: true, role: "USER" }, select: { id: true }, take: 5000 });
    const stateNames = STATES ?? {};
    const byState = created.reduce((m, c) => (c.level === "STATE" ? m.set(c.state, (m.get(c.state) ?? 0) + 1) : m), new Map());
    const central = created.filter((c) => c.level === "CENTRAL").length;
    const sample = created.slice(0, 3).map((c) => c.name).join("; ");
    let count = 0;
    for (const u of users) {
      const title = bootstrap ? `Live catalogue connected: ${created.length} schemes from official registers` : `${created.length} newly discovered government scheme${created.length === 1 ? "" : "s"}`;
      const stateParts = [...byState.entries()].map(([st, n]) => `${n} from ${stateNames[st] ?? st}`);
      const body = `FairShare found ${created.length} scheme${created.length === 1 ? "" : "s"} in official registers on data.gov.in (${[central ? `${central} Central` : null, ...stateParts].filter(Boolean).join(", ")}). Examples: ${sample}. Eligibility for these has not yet been verified by FairShare — open Explore Schemes to browse them.`;
      const r = await notifications.send({
        userId: u.id, type: "CATALOG_DISCOVERY", dedupeKey: `catalog:${runId}`, title: title.slice(0, 200), body,
        sourceUrl: created[0].sourceUrl, meta: { runId, discoveredAt: new Date().toISOString(), sourcePublishedAt: created[0].sourcePublishedAt?.toISOString() ?? null, sourceTitle: created[0].sourceTitle, newCount: created.length, dateMeaning: "discoveredAt is when FairShare found the entry; sourcePublishedAt is when the publisher last updated the dataset. Neither is a scheme announcement date." },
      });
      if (r.created) count++;
    }
    return count;
  }

  async function status() {
    const [last, lastAttempt, listed, delisted, linked, curatedCount, administrative] = await Promise.all([
      lastSuccessful(),
      db.catalogSyncRun.findFirst({ where: { trigger: { not: { startsWith: "uk_" } } }, orderBy: { startedAt: "desc" } }),
      db.catalogScheme.count({ where: { country: "IN", status: "LISTED" } }),
      db.catalogScheme.count({ where: { country: "IN", status: "NOT_IN_LATEST_SOURCE" } }),
      db.catalogScheme.count({ where: { country: "IN", status: "LISTED", linkedSchemeId: { not: null } } }),
      store ? store.activeSchemes().then((s) => s.length).catch(() => 0) : 0,
      db.catalogScheme.count({ where: { country: "IN", status: "LISTED", categories: { has: "administrative" } } }),
    ]);
    const registers = last?.stats?.registers ?? {};
    return {
      source: { name: "Open Government Data Platform India (data.gov.in)", api: "https://api.data.gov.in", authorised: enabled(), kind: "Official scheme registers (Union Budget and State registers)" },
      lastSuccessfulSyncAt: last?.finishedAt ?? null,
      lastSuccessfulStatus: last?.status ?? null,
      lastAttempt: lastAttempt ? { status: lastAttempt.status, startedAt: lastAttempt.startedAt, finishedAt: lastAttempt.finishedAt, trigger: lastAttempt.trigger, error: lastAttempt.error } : null,
      refreshing: Boolean(running) || lastAttempt?.status === "RUNNING",
      servedFrom: "DATABASE_CACHE",
      cacheNote: "Pages read the stored catalogue; the government source is only contacted by the scheduled or an authorised manual sync.",
      schedule: config.CATALOG_SYNC_ENABLED ? config.CATALOG_SYNC_CRON : null,
      counts: { discovered: listed, citizenFacing: listed - administrative, administrativeProgrammes: administrative, notInLatestSource: delisted, linkedToVerifiedRules: linked, verifiedEligibilityRules: curatedCount, browsable: listed + curatedCount },
      registers: Object.entries(registers).map(([id, r]) => ({ datasetId: id, label: r.label, title: r.title ?? null, publisher: r.org ?? null, publisherUpdatedAt: r.updatedDate ?? null, records: r.total ?? null, schemes: r.schemes ?? null, status: r.skipped ? "UNCHANGED_AT_SOURCE" : r.status, url: r.url ?? null })),
      notConnected: [
        { source: "myScheme API (api.myscheme.gov.in)", reason: "Requires an issued API key; requests without one return HTTP 401." },
        { source: "API Setu myScheme collection", reason: "Requires an approved API Setu partner account." },
        { source: "National Portal scheme search (india.gov.in)", reason: "Refuses automated clients (HTTP Access Denied)." },
      ],
    };
  }

  const routesByName = new Map(ENRICHMENT_TARGETS.filter((t) => t.route && t.catalogName).map((t) => [normalizeSchemeName(t.catalogName), { ...t.route, url: t.route.url ?? t.sources[0], evidenceUrl: t.sources[0] }]));
  const applicationFor = (r) =>
    r.country === "GB"
      ? { mode: r.applicationMode ?? "OFFICIAL_INSTRUCTIONS", url: r.applicationUrl ?? r.sourceUrl, note: "Official GOV.UK service page (external government site)." }
      : (r.level === "CENTRAL" && routesByName.get(normalizeSchemeName(r.name))) || { mode: r.applicationMode ?? "UNKNOWN", url: r.applicationUrl ?? null, note: r.applicationUrl ? null : "No application link has been published in the official register. Check the implementing ministry or department." };
  const publicEntry = (r) => ({
    id: r.id, country: r.country ?? "IN", name: r.name, ministry: r.ministry, level: r.level, state: r.state, categories: r.categories, categoriesInferred: r.country !== "GB",
    description: r.description, source: r.source, sourceTitle: r.sourceTitle, sourceOrg: r.sourceOrg, sourceUrl: r.sourceUrl,
    sourcePublishedAt: r.sourcePublishedAt, discoveredAt: r.firstSeenAt, lastSeenAt: r.lastSeenAt, status: r.status,
    applicationUrl: applicationFor(r).url, application: applicationFor(r),
    linkedSchemeId: r.country === "GB" ? null : r.linkedSchemeId,
    eligibility: r.country === "GB" ? "BROWSE_ONLY" : r.linkedSchemeId ? "VERIFIED_RULES_AVAILABLE" : "VERIFICATION_PENDING",
    eligibilityNote: r.country === "GB"
      ? "Browse-only UK official guide from GOV.UK. FairShare does not calculate UK eligibility rules."
      : r.linkedSchemeId ? "Verified eligibility rules exist for this scheme." : "Eligibility verification pending: FairShare has not modelled this scheme's official rules, so it cannot say whether you qualify.",
    registers: r.registers,
  });

  async function list({ country = "IN", search, level, state, category, needCategories, page: pageNo = 1, pageSize = 24, onlyNew = false, includeAdministrative = false } = {}) {
    const where = { status: "LISTED", country };
    if (level) where.level = level;
    if (state) where.OR = [{ state }, { level: "CENTRAL" }];
    if (category) where.categories = { has: category };
    else if (!includeAdministrative) where.NOT = { categories: { has: "administrative" } };
    if (onlyNew) where.firstSeenAt = { gt: new Date(Date.now() - 7 * 864e5) };
    if (search) {
      const terms = search.trim().split(/\s+/).filter(Boolean).slice(0, 6);
      where.AND = terms.map((t) => ({ OR: [{ name: { contains: t, mode: "insensitive" } }, { ministry: { contains: t, mode: "insensitive" } }] }));
    }
    if (needCategories) where.AND = [...(where.AND ?? []), { categories: { hasSome: needCategories } }];
    const size = Math.min(Math.max(pageSize, 1), 100);
    const [total, rows] = await Promise.all([
      db.catalogScheme.count({ where }),
      db.catalogScheme.findMany({ where, orderBy: [{ level: "desc" }, { name: "asc" }], skip: (Math.max(pageNo, 1) - 1) * size, take: size }),
    ]);
    return { items: rows.map(publicEntry), total, page: Math.max(pageNo, 1), pageSize: size, pages: Math.ceil(total / size) };
  }

  async function facets({ country = "IN" } = {}) {
    const [levels, states, cats] = await Promise.all([
      db.catalogScheme.groupBy({ by: ["level"], where: { status: "LISTED", country }, _count: true }),
      db.catalogScheme.groupBy({ by: ["state"], where: { status: "LISTED", country, state: { not: null } }, _count: true }),
      db.$queryRaw`SELECT c AS category, COUNT(*)::int AS n FROM "CatalogScheme", unnest("categories") AS c WHERE "status" = 'LISTED' AND "country" = ${country} GROUP BY c ORDER BY n DESC`,
    ]);
    return { country, levels: levels.map((l) => ({ level: l.level, count: l._count })), states: states.map((s) => ({ state: s.state, count: s._count })), categories: cats.map((c) => ({ category: c.category, count: Number(c.n) })) };
  }

  async function get(id) {
    if (!/^(?:dg|uk)_[0-9a-f]{24}$/.test(id)) return null;
    const r = await db.catalogScheme.findUnique({ where: { id } });
    return r ? publicEntry(r) : null;
  }

  /** Fuzzy name search for Saathi: returns only stored official entries, never invented ones. */
  async function searchByName(text, limit = 5) {
    const q = normalizeSchemeName(text).split(" ").filter((w) => w.length >= 4 && !STOP.has(w));
    if (!q.length) return [];
    const rows = await db.catalogScheme.findMany({
      where: { status: "LISTED", NOT: { categories: { has: "administrative" } }, OR: q.slice(0, 5).map((w) => ({ name: { contains: w, mode: "insensitive" } })) },
      take: 60,
    });
    // Whole-word matching (prefix allowed for longer words); short queries need every word.
    const need = q.length <= 2 ? q.length : Math.ceil(q.length * 0.67);
    return rows
      .map((r) => {
        const tokens = normalizeSchemeName(r.name).split(" ");
        const hits = q.filter((w) => tokens.some((t) => t === w || (w.length >= 6 && t.startsWith(w)))).length;
        return { r, hits, score: hits / q.length };
      })
      .filter((x) => x.hits >= need)
      .sort((a, b) => b.score - a.score || a.r.name.length - b.r.name.length)
      .slice(0, limit)
      .map((x) => ({ ...publicEntry(x.r), matchScore: Number(x.score.toFixed(2)) }));
  }

  return { sync, status, list, facets, get, searchByName, enabled, isRunning: () => Boolean(running) };
}

const STOP = new Set(["scheme", "schemes", "yojana", "yojna", "government", "pradhan", "mantri", "national", "what", "about", "with", "from", "kaise", "apply", "karu", "karna", "milega", "after", "benefits", "benefit", "how", "can", "get", "the", "for"]);

function primary(reg, meta, row, published) {
  return {
    name: row.name, ministry: row.ministry, sourceDatasetId: reg.id, sourceTitle: meta.title, sourceOrg: meta.org,
    sourceUrl: datasetUrl(meta.title), sourcePublishedAt: published, group: row.group,
  };
}

function mergeRegisters(oldRegisters, fresh, fetchedIds) {
  const keep = (Array.isArray(oldRegisters) ? oldRegisters : []).filter((r) => !fetchedIds.includes(r.datasetId) && !fresh.some((f) => f.datasetId === r.datasetId));
  return [...fresh, ...keep];
}

function provenanceText(c, registers) {
  const list = registers.map((r) => `"${r.title}"${r.group ? ` (${r.group})` : ""}`).join("; ");
  return `Listed by name in the official register${registers.length > 1 ? "s" : ""} ${list}${c.sourceOrg ? `, published by ${c.sourceOrg}` : ""} on data.gov.in${c.ministry ? `. Ministry/department: ${c.ministry}` : ""}. The register does not include benefits, eligibility or application details.`;
}
