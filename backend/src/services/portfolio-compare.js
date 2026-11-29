// Gemini-assisted multi-scheme comparison for "My benefits".
//
// Rules enforced:
// 1. Deterministic engine decides eligibility, cash rates, conflicts, and the recommendation verdict
//    ("GO_FOR_ONE" | "GO_FOR_ALL" | "GO_FOR_NEITHER" | "CONDITIONAL"). AI never decides eligibility.
// 2. Only public scheme quotes, anonymized statuses, and conflict summaries are sent to Gemini
//    — never date of birth, income, name, email, or document values.
// 3. All numbers and URLs in AI output are verified against the provided official citations using
//    validateClaims; rejected or unavailable AI calls fall back cleanly to deterministic output.
import { z } from "zod";
import { classify, compatibilityReport, evaluateAll } from "../engine/insights.js";
import { NEEDS_INFO, NOT_ELIGIBLE } from "../engine/eligibility.js";
import { CONFIRMED_CONFLICT, CONDITIONAL_STATUS } from "../engine/conflicts.js";
import { benefitOf, buildPortfolio, optimizeCombination } from "../engine/portfolio.js";
import { cacheKey, untrusted } from "../lib/ai.js";
import { validateClaims } from "./assistant.js";

const COMPARE_SYSTEM = [
  "You are Saathi, FairShare's Indian government welfare benefits advisor.",
  "A citizen is confused between 2 or more government schemes and has already received a deterministic engine verdict (GO_FOR_ONE, GO_FOR_ALL, GO_FOR_NEITHER, or CONDITIONAL).",
  "Explain clearly WHY the engine verdict recommends picking one scheme, taking multiple compatible schemes, taking neither right now, or confirming missing conditions first.",
  "Rules: Never change or override the provided verdict or eligibility statuses. Never invent schemes, rupee amounts, ages, deadlines, documents, or URLs.",
  "Every factual number, amount, or rule statement must come from the provided public evidence and include [n] citations. Use plain, clear bullet points.",
  "Reply in the requested language (en=English, hi=Hindi, pa=Punjabi).",
].join(" ");

const compareAiSchema = z.object({
  headline: z.string().min(1).max(200),
  summary: z.string().min(1).max(1500),
  bullets: z.array(z.string().min(1).max(400)).min(1).max(6),
  reasonsByScheme: z
    .array(
      z.object({
        schemeId: z.string().min(1).max(80),
        stance: z.enum(["RECOMMENDED", "AVOID_OR_WAIT", "OPTIONAL", "CONFIRM_FIRST"]),
        reason: z.string().min(1).max(400),
      }),
    )
    .max(6)
    .default([]),
  citations: z.array(z.number().int().min(1)).max(24),
});

const cashAnnualOf = (benefit) =>
  benefit.kind === "RECURRING_CASH"
    ? (benefit.annualInr ?? 0)
    : benefit.kind === "ONE_TIME_CASH"
      ? (benefit.amountInr ?? 0)
      : 0;

function compareWeight(eligibility, rawStatus, benefit) {
  const tier =
    eligibility === "ELIGIBLE_CONFIRMED"
      ? 10_000_000_000
      : eligibility === "ELIGIBLE_TO_CONFIRM"
        ? 500_000_000
        : rawStatus === NEEDS_INFO
          ? 10_000_000
          : 1_000_000;
  return tier + (benefit.summable ? Math.min(cashAnnualOf(benefit), 9_000_000) : 0);
}

export function buildPortfolioCompareService({ ai, citizen, billing = null, deadlineMs = 22000 }) {
  async function compare(userId, { schemeIds, existingBenefits = null, language = "en", memberId = null, now = new Date() }) {
    const baseCtx = memberId
      ? await citizen.memberPlanningContext(userId, memberId)
      : await citizen.planningContext(userId);
    const effectiveProfile = Array.isArray(existingBenefits)
      ? { ...(baseCtx.profile ?? {}), existingBenefits }
      : (baseCtx.profile ?? {});

    const evaluations = evaluateAll(baseCtx.schemes, effectiveProfile, { now });
    const portfolio = buildPortfolio(evaluations, { ...baseCtx, profile: effectiveProfile });
    const compat = compatibilityReport(evaluations, schemeIds);

    const uniqueIds = [...new Set(schemeIds)];
    const evalById = new Map(evaluations.map((e) => [e.scheme.id, e]));
    const entryById = new Map(portfolio.entries.map((e) => [e.schemeId, e]));

    const missingIds = uniqueIds.filter((id) => !evalById.has(id));
    if (missingIds.length || uniqueIds.length < 2) {
      const err = new Error("Select at least 2 valid approved schemes to compare.");
      err.code = "VALIDATION_ERROR";
      err.status = 400;
      throw err;
    }

    const sources = [];
    const addSource = (citation, schemeId, kind) => {
      if (!citation?.quote || sources.length >= 24) return null;
      const idx = sources.findIndex((s) => s.url === citation.url && s.quote === citation.quote);
      if (idx >= 0) return idx + 1;
      sources.push({ n: sources.length + 1, schemeId, kind, url: citation.url, quote: citation.quote });
      return sources.length;
    };

    const items = uniqueIds.map((id) => {
      const { scheme, result } = evalById.get(id);
      const entry = entryById.get(id);
      const benefit = entry?.benefit ?? benefitOf(scheme, effectiveProfile, { now });
      const eligibility = classify(scheme, result);
      const blockedConfirmed = (entry?.blockedBy ?? []).filter((b) => b.status === CONFIRMED_CONFLICT);
      const refs = [];
      for (const b of scheme.version.benefits) {
        const n = addSource(b.citation, id, "benefit");
        if (n) refs.push(n);
      }
      for (const r of result.rules) {
        const n = addSource(r.citation, id, "rule");
        if (n) refs.push(n);
      }
      for (const x of scheme.version.restrictions ?? []) {
        const n = addSource(x.citation, id, "restriction");
        if (n) refs.push(n);
      }
      return {
        schemeId: id,
        name: scheme.name,
        rawStatus: result.status,
        eligibility,
        participation: entry?.participation ?? "NOT_TRACKED",
        benefit,
        annualCashInr: benefit.summable ? cashAnnualOf(benefit) : null,
        blockedBy: entry?.blockedBy ?? [],
        blockedConfirmed,
        failedRules: result.failed.map((f) => ({ label: f.label, ref: addSource(f.citation, id, "failed") })),
        missingCount: result.missingInformation.length,
        alreadyHeld: entry?.participation === "ENROLLED",
        sourceUrl: scheme.sourceUrl,
        refs: [...new Set(refs)],
      };
    });

    // Pairwise conflicts among the selected comparison set
    const pairConflicts = [];
    for (const p of compat.pairs) {
      for (const c of p.citations ?? []) addSource(c, p.schemes[0], "compatibility");
      if (p.status === CONFIRMED_CONFLICT) {
        pairConflicts.push(p.schemes);
      }
    }

    // Deterministic verdict: only candidates that are NOT ruled ineligible and NOT blocked by an existing conflict.
    const viable = items.filter((it) => it.rawStatus !== NOT_ELIGIBLE && it.blockedConfirmed.length === 0);
    const opt = viable.length
      ? optimizeCombination(
          viable.map((it) => ({ id: it.schemeId, weight: compareWeight(it.eligibility, it.rawStatus, it.benefit) })),
          pairConflicts,
        )
      : { chosen: [] };
    const chosenSet = new Set(opt.chosen);

    let verdict;
    if (viable.length === 0 || opt.chosen.length === 0) {
      verdict = "GO_FOR_NEITHER";
    } else if (opt.chosen.every((id) => items.find((i) => i.schemeId === id)?.rawStatus === NEEDS_INFO)) {
      verdict = "CONDITIONAL";
    } else if (opt.chosen.length === 1) {
      verdict = "GO_FOR_ONE";
    } else {
      verdict = "GO_FOR_ALL";
    }

    const recommendedItems = items.filter((it) => chosenSet.has(it.schemeId));
    const skippedItems = items.filter((it) => !chosenSet.has(it.schemeId));

    // Build deterministic cited comparison summary & fallback.
    const deterministic = buildDeterministicComparison({
      verdict,
      items,
      recommendedItems,
      skippedItems,
      compat,
      sources,
      language,
    });

    const aiConfigured = Boolean(ai?.enabled ? ai.enabled() : ai?.generate);
    if (!aiConfigured || !sources.length) {
      return {
        verdict,
        recommendedSchemeIds: opt.chosen,
        headline: deterministic.headline,
        summary: deterministic.summary,
        bullets: deterministic.bullets,
        reasonsByScheme: deterministic.reasonsByScheme,
        citations: deterministic.citations,
        pairs: compat.pairs,
        items: items.map(publicItemView),
        mode: "verified_template",
        grounded: deterministic.citations.length > 0,
      };
    }

    let reservation = null;
    let wasCached = false;

    try {
      if (billing) {
        reservation = await billing.reserve(userId, "aiAssistant");
        if (!reservation.ok) throw Object.assign(new Error("AI plan limit reached"), { code: "PLAN_AI_LIMIT_REACHED" });
      }
      // Strictly anonymized evidence payload (ZERO personal info, ZERO DOB/income/email/names).
      const payload = {
        language,
        verdict,
        recommendedSchemeIds: opt.chosen,
        schemes: items.map((it) => ({
          schemeId: it.schemeId,
          name: it.name,
          status: it.rawStatus,
          eligibility: it.eligibility,
          alreadyHeld: it.alreadyHeld,
          benefitKind: it.benefit.kind,
          annualCashInr: it.annualCashInr,
          benefitText: it.benefit.text,
          blockedByConfirmedConflict: it.blockedConfirmed.map((b) => b.explanation),
          failedRules: it.failedRules.map((f) => f.label),
          missingQuestionsCount: it.missingCount,
          refs: it.refs,
        })),
        pairwise: compat.pairs.map((p) => ({
          schemes: p.schemes,
          status: p.status,
          reason: p.reason,
        })),
        evidence: sources.map((s) => ({ n: s.n, schemeId: s.schemeId, quote: s.quote, url: s.url })),
      };

      const prompt = untrusted(JSON.stringify(payload), "public-comparison-evidence");
      let timer;
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(Object.assign(new Error("Timeout"), { code: "TIMEOUT" })), deadlineMs + 500);
      });
      const res = await Promise.race([
        timeout,
        ai.generate({
          system: COMPARE_SYSTEM,
          prompt,
          cache: cacheKey("portfolio-compare-v1", payload),
          responseSchema: {
            type: "OBJECT",
            properties: {
              headline: { type: "STRING" },
              summary: { type: "STRING" },
              bullets: { type: "ARRAY", items: { type: "STRING" } },
              reasonsByScheme: {
                type: "ARRAY",
                items: {
                  type: "OBJECT",
                  properties: {
                    schemeId: { type: "STRING" },
                    stance: { type: "STRING", enum: ["RECOMMENDED", "AVOID_OR_WAIT", "OPTIONAL", "CONFIRM_FIRST"] },
                    reason: { type: "STRING" },
                  },
                  required: ["schemeId", "stance", "reason"],
                },
              },
              citations: { type: "ARRAY", items: { type: "INTEGER" } },
            },
            required: ["headline", "summary", "bullets", "reasonsByScheme", "citations"],
          },
          validate: compareAiSchema,
          thinkingBudget: 0,
          timeoutMs: deadlineMs,
          feature: "assistant",
          actorId: userId,
        }),
      ]).finally(() => clearTimeout(timer));

      const model = res.model ?? null;
      if (res.cached) {
        wasCached = true;
        await reservation?.release();
      }
      const parsed = compareAiSchema.parse(res.output);
      const validIds = new Set(sources.map((s) => s.n));
      const allText = [parsed.headline, parsed.summary, ...parsed.bullets, ...parsed.reasonsByScheme.map((r) => r.reason)].join("\n");
      const usedIds = new Set(parsed.citations.filter((n) => validIds.has(n)));
      for (const m of allText.matchAll(/\[(\d+)\]/g)) {
        const n = Number(m[1]);
        if (!validIds.has(n)) throw Object.assign(new Error("Unknown citation"), { code: "UNSUPPORTED_CLAIMS" });
        usedIds.add(n);
      }
      const citedSources = sources.filter((s) => usedIds.has(s.n));
      const evidenceText = citedSources.map((s) => `${s.quote} ${s.url}`).join("\n");
      if (!citedSources.length || !validateClaims(allText, evidenceText).ok) {
        throw Object.assign(new Error("Claim validation failed"), { code: "UNSUPPORTED_CLAIMS" });
      }

      const reasonMap = new Map(parsed.reasonsByScheme.map((r) => [r.schemeId, r]));
      return {
        verdict,
        recommendedSchemeIds: opt.chosen,
        headline: parsed.headline.trim(),
        summary: parsed.summary.trim(),
        bullets: parsed.bullets.map((b) => b.trim()),
        reasonsByScheme: items.map((it) => reasonMap.get(it.schemeId) ?? deterministic.reasonsByScheme.find((r) => r.schemeId === it.schemeId)),
        citations: citedSources.map((s) => ({ n: s.n, url: s.url, quote: s.quote })),
        pairs: compat.pairs,
        items: items.map(publicItemView),
        mode: "ai",
        model,
        grounded: true,
        ...(reservation ? { quota: quotaView(reservation, !wasCached) } : {}),
      };
    } catch (e) {
      await reservation?.release();
      const fallbackReason = e.code ?? "AI_ERROR";
      const mode =
        fallbackReason === "UNSUPPORTED_CLAIMS"
          ? "verified_template_after_rejection"
          : fallbackReason === "PLAN_AI_LIMIT_REACHED"
            ? "verified_template_plan_limit"
            : "fallback";
      return {
        verdict,
        recommendedSchemeIds: opt.chosen,
        headline: deterministic.headline,
        summary: deterministic.summary,
        bullets: deterministic.bullets,
        reasonsByScheme: deterministic.reasonsByScheme,
        citations: deterministic.citations,
        pairs: compat.pairs,
        items: items.map(publicItemView),
        mode,
        fallbackReason,
        grounded: deterministic.citations.length > 0,
        ...(reservation ? { quota: quotaView(reservation, false) } : {}),
      };
    }
  }

  return { compare };
}

function publicItemView(it) {
  return {
    schemeId: it.schemeId,
    name: it.name,
    rawStatus: it.rawStatus,
    eligibility: it.eligibility,
    participation: it.participation,
    alreadyHeld: it.alreadyHeld,
    annualCashInr: it.annualCashInr,
    benefit: it.benefit,
    failedRules: it.failedRules.map((f) => f.label),
    missingCount: it.missingCount,
    blockedBy: it.blockedBy.map((b) => ({ causedBy: b.causedBy, status: b.status, explanation: b.explanation })),
    sourceUrl: it.sourceUrl,
  };
}

function buildDeterministicComparison({ verdict, items, recommendedItems, skippedItems, compat, sources, language }) {
  const cites = [];
  const citeRef = (n) => {
    const s = sources.find((x) => x.n === n);
    if (!s) return "";
    if (!cites.some((c) => c.n === s.n)) cites.push({ n: s.n, url: s.url, quote: s.quote });
    return ` [${s.n}]`;
  };
  const firstRef = (it) => (it.refs[0] ? citeRef(it.refs[0]) : "");

  let headline;
  let summary;
  if (verdict === "GO_FOR_ONE" && recommendedItems[0]) {
    headline = `Go for ${recommendedItems[0].name}`;
    summary =
      language === "hi"
        ? `तुलना की गई योजनाओं में ${recommendedItems[0].name} सबसे बेहतर विकल्प है; बाकी योजनाएँ या तो नियम पूरे नहीं करतीं या पहले से ली गई योजना से टकराती हैं।`
        : language === "pa"
          ? `ਤੁਲਨਾ ਕੀਤੀਆਂ ਸਕੀਮਾਂ ਵਿੱਚੋਂ ${recommendedItems[0].name} ਸਭ ਤੋਂ ਵਧੀਆ ਹੈ; ਬਾਕੀ ਜਾਂ ਤਾਂ ਸ਼ਰਤਾਂ ਪੂਰੀਆਂ ਨਹੀਂ ਕਰਦੀਆਂ ਜਾਂ ਮੌਜੂਦਾ ਸਕੀਮ ਨਾਲ ਟਕਰਾਉਂਦੀਆਂ ਹਨ।`
          : `Between the compared schemes, ${recommendedItems[0].name} is the strongest fit based on official eligibility rules and benefit conflicts.`;
  } else if (verdict === "GO_FOR_ALL") {
    headline = items.length === 2 ? "You can go for both schemes" : `You can go for all ${recommendedItems.length} schemes`;
    summary =
      language === "hi"
        ? `चुनी गई योजनाएँ परस्पर विरोधी नहीं हैं — आप इन सभी के लिए आगे बढ़ सकते हैं।`
        : language === "pa"
          ? `ਚੁਣੀਆਂ ਗਈਆਂ ਸਕੀਮਾਂ ਆਪਸ ਵਿੱਚ ਨਹੀਂ ਟਕਰਾਉਂਦੀਆਂ — ਤੁਸੀਂ ਇਹਨਾਂ ਸਾਰਿਆਂ ਲਈ ਅੱਗੇ ਵਧ ਸਕਦੇ ਹੋ।`
          : `None of the selected schemes conflict with each other or your pre-existing schemes under reviewed rules, so you do not have to pick only one.`;
  } else if (verdict === "CONDITIONAL") {
    headline = "Complete missing profile details before deciding";
    summary = "One or more compared schemes need extra profile answers (such as age, income, or state) before we can confirm which one wins.";
  } else {
    headline = "Do not apply for these right now (go for neither)";
    summary = "Your current profile does not qualify for these schemes, or they conflict with pre-existing schemes you already hold.";
  }

  const bullets = [];
  for (const it of items) {
    const ref = firstRef(it);
    if (it.rawStatus === NOT_ELIGIBLE) {
      const fRef = it.failedRules[0]?.ref ? citeRef(it.failedRules[0].ref) : ref;
      bullets.push(`${it.name}: Not eligible right now (${it.failedRules.map((f) => f.label).join("; ") || "rule condition not met"})${fRef}.`);
    } else if (it.blockedConfirmed.length) {
      bullets.push(`${it.name}: Blocked by pre-existing scheme (${it.blockedConfirmed.map((b) => b.explanation).join("; ")})${ref}.`);
    } else if (chosenHas(recommendedItems, it.schemeId)) {
      const cashNote = it.annualCashInr != null ? ` (₹${it.annualCashInr.toLocaleString("en-IN")}/year cash)` : ` (${it.benefit.text ?? it.benefit.kind})`;
      bullets.push(`${it.name}: Recommended — ${it.eligibility.replace(/_/g, " ").toLowerCase()}${cashNote}${ref}.`);
    } else {
      bullets.push(`${it.name}: Excluded from combination due to official overlap or lower priority${ref}.`);
    }
  }
  for (const p of compat.pairs.filter((x) => x.status === CONFIRMED_CONFLICT || x.status === CONDITIONAL_STATUS)) {
    const pRef = p.citations?.[0]
      ? (() => {
          const found = sources.find((s) => s.url === p.citations[0].url && s.quote === p.citations[0].quote);
          return found ? citeRef(found.n) : "";
        })()
      : "";
    bullets.push(`Pair rule (${p.schemes.join(" + ")}): ${p.reason}${pRef}`);
  }
  if (skippedItems.length && recommendedItems.length === 1) {
    bullets.push(`Decision: Choose ${recommendedItems[0].name} over ${skippedItems.map((s) => s.name).join(", ")}.`);
  }

  const reasonsByScheme = items.map((it) => {
    const picked = chosenHas(recommendedItems, it.schemeId);
    const stance =
      it.rawStatus === NOT_ELIGIBLE || it.blockedConfirmed.length || !picked
        ? it.rawStatus === NEEDS_INFO
          ? "CONFIRM_FIRST"
          : "AVOID_OR_WAIT"
        : verdict === "CONDITIONAL"
          ? "CONFIRM_FIRST"
          : "RECOMMENDED";
    const reason =
      stance === "RECOMMENDED"
        ? `Recommended (${it.benefit.text ?? it.benefit.kind})${firstRef(it)}`
        : it.blockedConfirmed.length
          ? `Conflicts with existing scheme: ${it.blockedConfirmed[0].explanation}${firstRef(it)}`
          : it.rawStatus === NOT_ELIGIBLE
            ? `Rule not met: ${it.failedRules[0]?.label ?? "eligibility condition not satisfied"}${firstRef(it)}`
            : `Not chosen in conflict comparison${firstRef(it)}`;
    return { schemeId: it.schemeId, stance, reason };
  });

  if (!cites.length && sources[0]) citeRef(sources[0].n);
  return { headline, summary, bullets, reasonsByScheme, citations: cites };
}

const chosenHas = (list, id) => list.some((x) => x.schemeId === id);

const quotaView = (r, charged) => {
  const used = !r.ok ? r.limit : charged ? r.used : r.used - 1;
  return { used, limit: r.limit, remaining: Math.max(0, r.limit - used), resetsAt: r.resetsAt, charged, planId: r.planId };
};
