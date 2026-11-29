// Resumable scheme-enrichment pipeline.
//
// Orchestrates the EXISTING ingestion path (sources.fetchSource → AI extraction → buildProposal's
// verbatim-quote validation → PENDING_REVIEW rule version) over ENRICHMENT_TARGETS in small
// batches with bounded concurrency and a JSON checkpoint, so it can be stopped and resumed.
//
// Trust levels (never collapsed):
//   1 DISCOVERED  — CatalogScheme rows (data.gov.in registers; names only)
//   2 ENRICHED    — an official scheme page fetched and an evidence-validated proposal stored
//                   (PENDING_REVIEW, origin AI_EXTRACTED). Browse/explain only — NOT used for eligibility.
//   3 EXECUTABLE  — an APPROVED active rule version (store.activeSchemes()) — only via store.approve().
//   4 HUMAN_REVIEWED — executable and humanVerifiedAt set by a team member.
//   5 CONFIRMED_OPEN — executable with an OPEN application window carrying an official citation.
// Nothing here approves or publishes rules.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { ENRICHMENT_TARGETS } from "../data/enrichment-targets.js";
import { normalizeSchemeName } from "./catalog.js";

const DONE = new Set(["PROPOSED_FOR_REVIEW", "UNCHANGED"]);

export function makeEnrichment(db, config, { ingestion, store = null, log = null, statePath, targets = ENRICHMENT_TARGETS } = {}) {
  const file = statePath ?? new URL("../../data/enrichment-state.json", import.meta.url);

  async function loadState() {
    try {
      return JSON.parse(await readFile(file, "utf8"));
    } catch {
      return { items: {} };
    }
  }
  async function saveState(state) {
    await mkdir(dirname(file instanceof URL ? file.pathname.replace(/^\/(\w:)/, "$1") : file), { recursive: true }).catch(() => {});
    await writeFile(file, JSON.stringify({ ...state, updatedAt: new Date().toISOString() }, null, 2));
  }

  /**
   * Process up to `batch` pending targets (skipping completed ones unless `force`), `concurrency`
   * at a time. Each result is checkpointed immediately. Failures are recorded and retried only
   * with `retryFailed`.
   */
  async function run({ batch = 5, concurrency = 2, only = null, force = false, retryFailed = false } = {}) {
    const state = await loadState();
    const queue = targets.filter((t) => {
      if (only && !only.includes(t.key)) return false;
      const prev = state.items[t.key];
      if (force || !prev) return true;
      if (DONE.has(prev.outcome)) return false;
      return retryFailed;
    }).slice(0, batch);
    const results = [];
    let next = 0;
    async function worker() {
      while (next < queue.length) {
        const t = queue[next++];
        const started = Date.now();
        let r;
        try {
          r = await ingestion.processSource({ url: t.sources[0], schemeId: undefined });
        } catch (e) {
          r = { url: t.sources[0], outcome: "FAILED", error: e.code ?? e.name ?? "ERROR" };
        }
        const item = { key: t.key, name: t.name, category: t.category, url: t.sources[0], outcome: r.outcome, schemeId: r.schemeId ?? null, versionId: r.versionId ?? null, confidence: r.confidence ?? null, problems: r.problems ?? null, error: r.error ?? null, ms: Date.now() - started, at: new Date().toISOString() };
        state.items[t.key] = item;
        results.push(item);
        await saveState(state); // checkpoint after every item
        log?.info?.({ key: t.key, outcome: item.outcome }, "Enrichment item processed");
      }
    }
    await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, 4)) }, worker));
    const remaining = targets.filter((t) => !DONE.has(state.items[t.key]?.outcome)).length;
    return { processed: results.length, results, remaining };
  }

  /** Counts by trust level, computed from the database (never from the checkpoint alone). */
  async function levels() {
    const [discovered, citizenFacing, enrichedVersions, active, schemesWithPending] = await Promise.all([
      db.catalogScheme.count({ where: { status: "LISTED" } }),
      db.catalogScheme.count({ where: { status: "LISTED", NOT: { categories: { has: "administrative" } } } }),
      db.schemeRuleVersion.findMany({ where: { origin: "AI_EXTRACTED", status: "PENDING_REVIEW" }, select: { schemeId: true } }),
      store ? store.activeSchemes() : [],
      null,
    ]);
    void schemesWithPending;
    const enriched = new Set(enrichedVersions.map((v) => v.schemeId));
    const open = active.filter((s) => s.version?.assurance?.applicationWindow?.status === "OPEN" && s.version.assurance.applicationWindow.citation?.quote);
    return {
      discovered,
      citizenFacingDiscovered: citizenFacing,
      enrichedPendingReview: enriched.size,
      executableRules: active.length,
      humanReviewed: active.filter((s) => s.version?.humanVerified).length,
      confirmedOpenApplications: open.length,
    };
  }

  /**
   * Enriched (pending-review) schemes whose name matches the text — for Saathi to EXPLAIN with
   * official, verbatim-validated evidence while saying eligibility is not verified.
   */
  async function lookup(text, limit = 3) {
    const q = normalizeSchemeName(text).split(" ").filter((w) => w.length >= 4);
    if (!q.length) return [];
    const rows = await db.scheme.findMany({
      where: { activeVersionId: null, versions: { some: { origin: "AI_EXTRACTED", status: "PENDING_REVIEW" } }, OR: q.slice(0, 5).map((w) => ({ name: { contains: w, mode: "insensitive" } })) },
      include: { versions: { where: { origin: "AI_EXTRACTED", status: "PENDING_REVIEW" }, orderBy: { version: "desc" }, take: 1 } },
      take: 10,
    });
    return rows
      .map((r) => ({ r, hits: q.filter((w) => normalizeSchemeName(r.name).split(" ").some((t) => t === w || (w.length >= 6 && t.startsWith(w)))).length }))
      .filter((x) => x.hits >= Math.min(2, q.length))
      .sort((a, b) => b.hits - a.hits)
      .slice(0, limit)
      .map(({ r }) => ({
        id: r.id, name: r.name, ministry: r.ministry, summary: r.description, sourceUrl: r.sourceUrl,
        benefits: (r.versions[0]?.benefits ?? []).filter((b) => b.citation?.quote).slice(0, 3),
        verification: "ENRICHED_PENDING_REVIEW",
      }));
  }

  return { run, levels, lookup, status: loadState };
}
