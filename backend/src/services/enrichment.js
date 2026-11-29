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
import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
import { ENRICHMENT_TARGETS, namedEnrichmentTarget } from "../data/enrichment-targets.js";
import { normalizeSchemeName } from "./catalog.js";

const DONE = new Set(["PROPOSED_FOR_REVIEW", "UNCHANGED"]);

export function makeEnrichment(db, config, { ingestion, store = null, log = null, statePath, targets = ENRICHMENT_TARGETS } = {}) {
  const file = statePath ?? fileURLToPath(new URL("../../data/enrichment-state.json", import.meta.url));

  async function loadState() {
    try {
      return JSON.parse(await readFile(file, "utf8"));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      return { items: {} };
    }
  }
  async function saveState(state) {
    await mkdir(dirname(file), { recursive: true });
    const temporary = `${file}.${process.pid}.tmp`;
    await writeFile(temporary, JSON.stringify({ ...state, updatedAt: new Date().toISOString() }, null, 2));
    await rename(temporary, file);
  }

  /**
   * Process up to `batch` pending targets (skipping completed ones unless `force`), `concurrency`
   * at a time. Each result is checkpointed immediately. Failures are recorded and retried only
   * with `retryFailed`.
   */
  async function run({ batch = 5, concurrency = 2, only = null, force = false, retryFailed = false } = {}) {
    const state = await loadState();
    // A Git checkpoint may come from another database. Reuse it only when its version exists here.
    const completed = Object.values(state.items).filter((item) => DONE.has(item.outcome) && item.schemeId);
    const saved = completed.length ? await db.schemeRuleVersion.findMany({
      where: { schemeId: { in: [...new Set(completed.map((item) => item.schemeId))] } },
      select: { id: true, schemeId: true, sourceUrl: true },
    }) : [];
    const existsHere = (item) => saved.some((v) => v.schemeId === item.schemeId && (item.versionId ? v.id === item.versionId : v.sourceUrl === item.url));
    const queue = targets.filter((t) => {
      if (only && !only.includes(t.key)) return false;
      const prev = state.items[t.key];
      if (force || !prev) return true;
      if (DONE.has(prev.outcome)) return !existsHere(prev);
      return retryFailed;
    }).slice(0, batch);
    const results = [];
    let checkpoint = Promise.resolve();
    let next = 0;
    async function worker() {
      while (next < queue.length) {
        const t = queue[next++];
        const started = Date.now();
        let r;
        const attempts = [];
        for (const url of t.sources) {
          try {
            r = await ingestion.processSource({ url });
          } catch (e) {
            r = { url, outcome: "FAILED", error: e.code ?? e.name ?? "ERROR" };
          }
          attempts.push({ url, outcome: r.outcome, error: r.error ?? null });
          if (DONE.has(r.outcome) || r.outcome === "SKIPPED_AI_UNAVAILABLE" || ["QUOTA_EXHAUSTED", "INVALID_KEY", "BUDGET_EXHAUSTED"].includes(r.error)) break;
        }
        const item = { key: t.key, name: t.name, category: t.category, url: attempts.at(-1).url, attempts, outcome: r.outcome, schemeId: r.schemeId ?? null, versionId: r.versionId ?? null, confidence: r.confidence ?? null, problems: r.problems ?? null, error: r.error ?? null, ms: Date.now() - started, at: new Date().toISOString() };
        state.items[t.key] = item;
        results.push(item);
        checkpoint = checkpoint.then(() => saveState(state));
        await checkpoint;
        log?.info?.({ key: t.key, outcome: item.outcome }, "Enrichment item processed");
      }
    }
    await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, 4)) }, worker));
    const remaining = targets.filter((t) => { const current = state.items[t.key]; return !current || !DONE.has(current.outcome) || !(results.includes(current) || existsHere(current)); }).length;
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
    const target = namedEnrichmentTarget(text);
    const q = normalizeSchemeName(target?.name ?? text).split(" ").filter((w) => w.length >= 4);
    if (!q.length) return [];
    const rows = await db.scheme.findMany({
      where: { activeVersionId: null, sourceUrl: { in: (target ? [target] : targets).flatMap((t) => t.sources) }, versions: { some: { origin: "AI_EXTRACTED", status: "PENDING_REVIEW" } }, ...(target ? {} : { OR: q.slice(0, 5).map((w) => ({ name: { contains: w, mode: "insensitive" } })) }) },
      include: { versions: { where: { origin: "AI_EXTRACTED", status: "PENDING_REVIEW" }, orderBy: { version: "desc" }, take: 1 } },
      take: 10,
    });
    return rows
      .map((r) => ({ r, hits: q.filter((w) => normalizeSchemeName(r.name).split(" ").some((t) => t === w || (w.length >= 6 && t.startsWith(w)))).length }))
      .filter((x) => target || x.hits >= Math.min(2, q.length))
      .sort((a, b) => b.hits - a.hits)
      .slice(0, limit)
      .map(({ r }) => ({
        id: r.id, name: r.name, ministry: r.ministry, sourceUrl: r.versions[0].sourceUrl,
        procedure: r.versions[0].procedure.filter((p) => p.citation?.quote).slice(0, 6),
        application: targets.find((t) => t.sources.includes(r.versions[0].sourceUrl))?.route ?? null,
        benefits: (r.versions[0]?.benefits ?? []).filter((b) => b.citation?.quote).slice(0, 3),
        verification: "ENRICHED_PENDING_REVIEW",
      }));
  }

  return { run, levels, lookup, status: loadState };
}
