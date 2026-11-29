// Offline ingestion pipeline (nightly + on demand). Steps:
//  1 sources: curated scheme sources + admin-submitted official URLs
//  2 fetch via the allowlisted safe fetcher (bounded concurrency, cached by content hash)
//  3 extract text (HTML / PDF)
//  4 Gemini extracts STRUCTURED rules (strict schema, field/op enums from the catalog)
//  5 validate structure (zod + rule-tree validator)
//  6 cross-check: every condition must quote a sentence that exists verbatim in the source
//  7 detect conflicts vs. the active approved version
//  8 store as PENDING_REVIEW with confidence + notes (never auto-approved)
// Content is untrusted data: it is wrapped and the model is told never to follow it.
import { z } from "zod";
import { FIELDS } from "../engine/fields.js";
import { validateRuleTree } from "../engine/eligibility.js";
import { untrusted } from "../lib/ai.js";
import { normalizeText } from "../lib/fetcher.js";

const FIELD_ENUM = ["age", ...Object.keys(FIELDS).filter((f) => !["documents", "dateOfBirth", "district"].includes(f))];
const OP_ENUM = ["eq", "neq", "in", "notIn", "gte", "lte", "gt", "lt", "between", "isTrue", "isFalse", "includes"];

const EXTRACTION_SCHEMA = {
  type: "OBJECT",
  properties: {
    isSchemePage: { type: "BOOLEAN" },
    schemeName: { type: "STRING" },
    ministry: { type: "STRING" },
    summary: { type: "STRING" },
    requirements: {
      type: "ARRAY",
      description: "All requirements must hold (AND). Each requirement lists alternative conditions (OR).",
      items: {
        type: "OBJECT",
        properties: {
          anyOf: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                field: { type: "STRING", enum: FIELD_ENUM },
                op: { type: "STRING", enum: OP_ENUM },
                value: { type: "STRING", description: "Single value, or comma-separated list for in/notIn, or 'min,max' for between. Empty for isTrue/isFalse." },
                label: { type: "STRING", description: "Plain-language requirement" },
                quote: { type: "STRING", description: "EXACT sentence copied from the page that states this condition" },
                confidence: { type: "NUMBER" },
              },
              required: ["field", "op", "label", "quote", "confidence"],
            },
          },
        },
        required: ["anyOf"],
      },
    },
    benefits: { type: "ARRAY", items: { type: "OBJECT", properties: { text: { type: "STRING" }, quote: { type: "STRING" } }, required: ["text", "quote"] } },
    documents: { type: "ARRAY", items: { type: "OBJECT", properties: { name: { type: "STRING" }, quote: { type: "STRING" } }, required: ["name", "quote"] } },
    procedure: { type: "ARRAY", description: "Application instructions in the order stated, each with an exact source quotation", items: { type: "OBJECT", properties: { quote: { type: "STRING" } }, required: ["quote"] } },
    unmappedConditions: { type: "ARRAY", items: { type: "STRING" }, description: "Eligibility conditions on the page that cannot be expressed with the given fields" },
  },
  required: ["isSchemePage", "requirements", "unmappedConditions"],
};

const extractionValidator = z.object({
  isSchemePage: z.boolean(),
  schemeName: z.string().max(300).optional(),
  ministry: z.string().max(300).optional(),
  summary: z.string().max(2000).optional(),
  requirements: z.array(z.object({ anyOf: z.array(z.object({ field: z.enum(FIELD_ENUM), op: z.enum(OP_ENUM), value: z.string().max(200).optional(), label: z.string().min(3).max(300), quote: z.string().min(10).max(1500), confidence: z.number().min(0).max(1) })).min(1).max(12) })).max(25),
  benefits: z.array(z.object({ text: z.string().max(500), quote: z.string().max(1500) })).max(15).optional(),
  documents: z.array(z.object({ name: z.string().max(200), quote: z.string().max(1500) })).max(20).optional(),
  procedure: z.array(z.object({ quote: z.string().min(10).max(1500) })).max(15).optional(),
  unmappedConditions: z.array(z.string().max(500)).max(30),
});

/** Convert the model's string value to the field's type. Returns undefined if impossible. */
function coerce(field, op, raw) {
  if (op === "isTrue" || op === "isFalse") return null;
  const def = field === "age" ? { type: "number" } : FIELDS[field];
  const one = (v) => {
    v = String(v).trim();
    if (def.type === "number") {
      const n = Number(v.replace(/[,₹\s]/g, "").replace(/lakhs?$/i, "e5"));
      return Number.isFinite(n) ? n : undefined;
    }
    if (def.type === "boolean") return v === "true" ? true : v === "false" ? false : undefined;
    if (def.values && !def.values.includes(v.toLowerCase())) return undefined;
    return v.toLowerCase();
  };
  if (op === "between") {
    const [a, b] = String(raw ?? "").split(",").map(one);
    return a !== undefined && b !== undefined ? [a, b] : undefined;
  }
  if (op === "in" || op === "notIn") {
    const vals = String(raw ?? "").split(",").map(one);
    return vals.every((v) => v !== undefined) ? vals : undefined;
  }
  return one(raw);
}

/** Pure: turn a validated extraction into a rule tree + review notes (testable without AI). */
export function buildProposal(extraction, sourceText, sourceUrl, { slug = "x" } = {}) {
  const normalized = normalizeText(sourceText);
  const dropped = [];
  let n = 0;
  const groups = [];
  for (const req of extraction.requirements) {
    const alts = [];
    for (const c of req.anyOf) {
      const value = coerce(c.field, c.op, c.value);
      const quoteFound = normalized.includes(normalizeText(c.quote));
      if (value === undefined) {
        dropped.push({ reason: "UNPARSEABLE_VALUE", condition: c });
        continue;
      }
      if (!quoteFound) {
        dropped.push({ reason: "QUOTE_NOT_IN_SOURCE", condition: c });
        continue;
      }
      alts.push({ id: `${slug}-ai-${++n}`, field: c.field, op: c.op, ...(value === null ? {} : { value }), label: c.label, citation: { url: sourceUrl, quote: c.quote }, aiConfidence: c.confidence });
    }
    if (alts.length === 1) groups.push(alts[0]);
    else if (alts.length > 1) groups.push({ any: alts });
    else dropped.push({ reason: "REQUIREMENT_EMPTY_AFTER_CHECKS", requirement: req });
  }
  const rules = groups.length ? { all: groups } : null;
  const problems = rules ? validateRuleTree(rules) : ["No verifiable conditions extracted"];
  const leaves = (node) => (node.all || node.any ? (node.all ?? node.any).flatMap(leaves) : [node]);
  const confs = rules ? leaves(rules).map((l) => l.aiConfidence) : [0];
  const total = extraction.requirements.reduce((s, r) => s + r.anyOf.length, 0) || 1;
  // Confidence = weakest condition, penalised for dropped conditions and unmapped criteria.
  const confidence = Math.max(0, Math.min(...confs) - (dropped.length / total) * 0.5 - Math.min(0.3, extraction.unmappedConditions.length * 0.1));
  const grounded = (items) => (items ?? []).filter(({ quote }) => quote.trim().length >= 10 && normalized.includes(normalizeText(quote)));
  const citation = (item) => ({ url: sourceUrl, quote: item.quote });
  const benefits = grounded(extraction.benefits).map((b) => ({ text: b.quote, citation: citation(b) }));
  const procedure = grounded(extraction.procedure).map((p) => ({ step: p.quote, citation: citation(p) }));
  const documentsMentioned = grounded(extraction.documents);
  return { rules, problems, confidence: Number(confidence.toFixed(2)), dropped, benefits, procedure, documentsMentioned, unmapped: extraction.unmappedConditions };
}

/** Diff two rule trees by their (field, op, value) leaves. */
export function diffRules(oldRules, newRules) {
  const sig = (l) => `${l.field} ${l.op} ${JSON.stringify(l.value ?? null)}`;
  const leaves = (node) => (!node ? [] : node.all || node.any ? (node.all ?? node.any).flatMap(leaves) : node.not ? leaves(node.not) : [node]);
  const a = new Set(leaves(oldRules).map(sig));
  const b = new Set(leaves(newRules).map(sig));
  return { added: [...b].filter((x) => !a.has(x)), removed: [...a].filter((x) => !b.has(x)) };
}

const SYSTEM = `You extract eligibility rules for Indian government welfare schemes from official web pages for a deterministic rules engine.
Rules:
- Use ONLY what the page explicitly states. Never use outside knowledge. Never guess.
- Every condition MUST include "quote": the exact sentence copied character-for-character from the page.
- Map conditions to the allowed fields/ops only. If a condition cannot be mapped, list it in unmappedConditions instead.
- Ages use field "age". Income amounts are annual rupees as plain numbers (e.g. 300000).
- confidence: 1.0 only if the page states the condition unambiguously.
- If the page is not about a specific scheme's eligibility, set isSchemePage=false and return empty requirements.`;

export function makeIngestion(db, config, { ai, sources, store, log }) {
  let running = null;

  async function extractRules(text, url) {
    const { output, model } = await ai.generate({
      system: SYSTEM,
      prompt: `Source URL: ${url}\nAllowed fields: ${FIELD_ENUM.join(", ")}\n\n${untrusted(text.slice(0, 60_000), "official-page")}`,
      responseSchema: EXTRACTION_SCHEMA,
      validate: extractionValidator,
      thinkingBudget: 2048,
      timeoutMs: 90_000,
      temperature: 0,
    });
    return { extraction: output, model };
  }

  async function findExisting(url, name) {
    const byUrl = await db.scheme.findFirst({ where: { sourceUrl: url }, select: { id: true } });
    if (byUrl) return byUrl.id;
    // One ministry host can publish many schemes.
    if (!name) return null;
    const all = await db.scheme.findMany({ select: { id: true, name: true } });
    const key = nameKey(name);
    return all.find((s) => nameKey(s.name) === key)?.id ?? null;
  }

  async function processSource({ url, schemeId }) {
    const src = await sources.fetchSource(url);
    const last = await db.sourceSnapshot.findFirst({ where: { url }, orderBy: { fetchedAt: "desc" }, select: { contentHash: true } });
    const changed = !last || last.contentHash !== src.hash;
    if (changed) await db.sourceSnapshot.create({ data: { schemeId: schemeId ?? null, url, contentHash: src.hash, text: src.text.slice(0, 300_000), httpStatus: src.status } });
    // Skip AI when content is unchanged and a version for this exact content already exists.
    const existing = await db.schemeRuleVersion.findFirst({ where: { sourceUrl: url, sourceHash: src.hash } });
    if (existing) return { url, outcome: "UNCHANGED", schemeId: existing.schemeId, versionId: existing.id };
    schemeId ??= await findExisting(url, null);
    let scheme = schemeId ? await db.scheme.findUnique({ where: { id: schemeId }, include: { activeVersion: true } }) : null;
    // Curated schemes whose cited sentences are all still present need no new proposal.
    if (scheme?.activeVersion) {
      const quotes = JSON.stringify(scheme.activeVersion.rules).match(/"quote":"((?:[^"\\]|\\.)*)"/g)?.map((m) => JSON.parse(m.slice(8))) ?? [];
      const ownQuotes = quotes.length && scheme.sourceUrl === url;
      if (ownQuotes && quotes.every((q) => src.normalized.includes(normalizeText(q))) && !changed)
        return { url, outcome: "UNCHANGED", schemeId };
    }
    if (!ai.enabled()) return { url, outcome: "SKIPPED_AI_UNAVAILABLE", schemeId, changed };
    const { extraction, model } = await extractRules(src.text, src.url);
    if (!extraction.isSchemePage) return { url, outcome: "NOT_A_SCHEME_PAGE" };
    // De-duplicate: attach to an existing scheme with the same source URL or the same name.
    if (!schemeId) schemeId = await findExisting(src.url, extraction.schemeName);
    const slug = schemeId ?? slugify(extraction.schemeName ?? new URL(url).hostname);
    const proposal = buildProposal(extraction, src.text, src.url, { slug });
    if (!proposal.rules || proposal.problems.length)
      return { url, outcome: "EXTRACTION_REJECTED", problems: proposal.problems, dropped: proposal.dropped.length };
    if (!scheme && schemeId) scheme = await db.scheme.findUnique({ where: { id: schemeId }, include: { activeVersion: true } });
    const diff = scheme?.activeVersion ? diffRules(scheme.activeVersion.rules, proposal.rules) : null;
    const low = proposal.confidence < config.EXTRACTION_MIN_CONFIDENCE;
    const v = await db.$transaction(async (tx) => {
      const target = await tx.scheme.findUnique({ where: { id: slug } });
      if (!target)
        await tx.scheme.create({ data: { id: slug, name: (extraction.schemeName ?? slug).slice(0, 200), description: (extraction.summary ?? "").slice(0, 2000) || "Pending review", ministry: (extraction.ministry ?? "Unknown (pending review)").slice(0, 200), sourceUrl: src.url, categories: [] } });
      const latest = await tx.schemeRuleVersion.findFirst({ where: { schemeId: slug }, orderBy: { version: "desc" }, select: { version: true } });
      return tx.schemeRuleVersion.create({
        data: {
          schemeId: slug, version: (latest?.version ?? 0) + 1, status: "PENDING_REVIEW", origin: "AI_EXTRACTED",
          rules: proposal.rules, benefits: proposal.benefits, procedure: proposal.procedure, confidence: proposal.confidence, sourceUrl: src.url, sourceHash: src.hash,
          reviewNotes: [low ? `LOW CONFIDENCE (${proposal.confidence} < ${config.EXTRACTION_MIN_CONFIDENCE})` : null, diff && (diff.added.length || diff.removed.length) ? "DIFFERS FROM APPROVED RULES" : null, proposal.unmapped.length ? `${proposal.unmapped.length} condition(s) could not be encoded` : null].filter(Boolean).join("; ") || "Ready for review",
          extractionNotes: { model, dropped: proposal.dropped, unmapped: proposal.unmapped, diffFromActive: diff, documentsMentioned: proposal.documentsMentioned },
        },
      });
    });
    log?.info({ schemeId: slug, versionId: v.id, confidence: proposal.confidence }, "Rule proposal stored for review");
    return { url, outcome: "PROPOSED_FOR_REVIEW", schemeId: slug, versionId: v.id, confidence: proposal.confidence, lowConfidence: low, diff };
  }

  /** Run the pipeline. Only one run at a time. */
  async function run({ trigger = "manual", urls } = {}) {
    if (running) return { alreadyRunning: true, runId: running };
    const runRow = await db.ingestionRun.create({ data: { trigger, status: "RUNNING" } });
    running = runRow.id;
    const stats = { sources: 0, unchanged: 0, proposed: 0, failed: 0, skipped: 0, results: [] };
    try {
      let targets = urls?.map((url) => ({ url, schemeId: null }));
      if (!targets) {
        const schemes = await db.scheme.findMany({ select: { id: true, sourceUrl: true } });
        targets = schemes.map((s) => ({ url: s.sourceUrl, schemeId: s.id }));
      }
      await Promise.all(
        targets.map((t) =>
          sources.slot(async () => {
            stats.sources++;
            try {
              const r = await processSource(t);
              if (r.outcome === "UNCHANGED") stats.unchanged++;
              else if (r.outcome === "PROPOSED_FOR_REVIEW") stats.proposed++;
              else stats.skipped++;
              stats.results.push(r);
            } catch (e) {
              stats.failed++;
              stats.results.push({ url: t.url, outcome: "FAILED", error: e.code ?? "ERROR", message: String(e.message).slice(0, 200) });
            }
          }),
        ),
      );
      await db.ingestionRun.update({ where: { id: runRow.id }, data: { status: "COMPLETED", stats, finishedAt: new Date() } });
      store.invalidate();
      return { runId: runRow.id, ...stats };
    } catch (e) {
      await db.ingestionRun.update({ where: { id: runRow.id }, data: { status: "FAILED", stats: { ...stats, error: String(e.message).slice(0, 200) }, finishedAt: new Date() } });
      throw e;
    } finally {
      running = null;
    }
  }

  return { run, processSource, isRunning: () => Boolean(running) };
}

export const nameKey = (n) => String(n).toLowerCase().replace(/\([^)]*\)/g, "").replace(/[^a-z0-9]+/g, "");
const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 60) || "scheme";
