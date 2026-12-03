import { detectIntent, detectSchemes, frames, isGovernmentRelevant, isOffTopic, namedDocument, normalize, pmayVariant, topicSchemes, words, HINGLISH_SMALL_TALK, HOW_ARE_YOU, MARRIAGE_TOPIC } from "./assistant-language.js";
import { applicationRoute } from "../data/application-links.js";
import { ENRICHMENT_TARGETS, namedEnrichmentTarget } from "../data/enrichment-targets.js";
import { verifiedDeadline } from "./notifications.js";
import { STATES } from "../engine/fields.js";
export { ALIASES, detectIntent, detectSchemes } from "./assistant-language.js";
// Multilingual welfare-navigation assistant.
// - Eligibility comes ONLY from the deterministic engine; the model just explains it.
// - Every factual statement must cite a numbered SOURCE built from reviewed official rules.
//   Answers citing nothing are flagged; unknown facts must be answered "not found in official sources".
// - Data minimisation: the model receives rule outcomes and labels, never raw date of birth,
//   income, name, email or document data. Chat is never stored or cached.
// - If Gemini is unavailable, a deterministic templated answer is returned.
import { z } from "zod";
import { evaluateAll, classify } from "../engine/insights.js";
import { ELIGIBLE, NEEDS_INFO, NOT_ELIGIBLE } from "../engine/eligibility.js";
import { buildProblem, pathfinder } from "../engine/pathfinder.js";
import { ACTIONS } from "../data/actions.js";
import { FIELDS } from "../engine/fields.js";
import { SCHEMES } from "../data/schemes.js";
import { fieldQuestions } from "../data/assistant-questions.js";
import { guidanceText } from "../data/document-guidance-i18n.js";
import { DOCUMENTS } from "../data/documents.js";
import { cacheKey, untrusted } from "../lib/ai.js";

export const ROUTES = {
  dashboard: "Your personalised dashboard with eligible schemes",
  schemes: "Browse all verified schemes",
  profile: "Your profile — answers that decide eligibility",
  documents: "Upload documents and see which ones you still need",
  barriers: "Action plan: what is stopping you and how to fix it",
  compatibility: "Check which benefits you can receive together",
  applications: "Track your applications",
  notifications: "Your alerts, including newly eligible schemes",
  assistant: "This assistant",
};

export const TOUR_STEPS = [
  { id: "welcome", target: "assistant", text: "Welcome! I am your scheme assistant. I will help you find government schemes you qualify for and guide you step by step to apply." },
  { id: "profile", target: "profile", text: "Profile: answer a few simple questions about yourself. Your answers are encrypted and are used only to check scheme rules." },
  { id: "dashboard", target: "dashboard", text: "Dashboard: shows schemes you are eligible for right now, with the most useful ones first." },
  { id: "needs-info", target: "dashboard", text: "'Need more information' lists schemes where one or two more answers will decide eligibility." },
  { id: "barriers", target: "barriers", text: "Action plan: if a missing document or bank account is stopping you, we show exactly how to get it and which schemes it unlocks." },
  { id: "documents", target: "documents", text: "Documents: upload a document and we read it for you. You confirm every detail before it is saved." },
  { id: "compatibility", target: "compatibility", text: "Combine benefits: see which schemes can be taken together, according to official rules." },
  { id: "verify", target: "schemes", text: "Every scheme shows the official source link and the date it was last verified. Tap 'Check for updates' to compare with the live government page." },
  { id: "help", target: "assistant", text: "You can ask me anything, for example: 'How do I apply for Ujjwala?' or 'Why am I not eligible for pension?'" },
];

const answerValidator = z.object({
  answer: z.string().min(1).max(4000),
  citations: z.array(z.number().int().min(1)).max(20),
  navigateTo: z.enum([...Object.keys(ROUTES), "none"]).optional(),
  askField: z.string().max(60).optional(),
});

/** Build numbered, citation-backed context. Contains rule outcomes, never raw personal values. */
export function buildContext(evaluations, focusIds) {
  const sources = [];
  const cite = (citation, fact) => {
    if (!citation?.quote) return null;
    sources.push({ n: sources.length + 1, url: citation.url, quote: citation.quote, fact });
    return sources.length;
  };
  const lines = [];
  for (const { scheme, result } of evaluations) {
    const focus = focusIds.includes(scheme.id);
    if (!focus && result.status === NOT_ELIGIBLE) continue;
    lines.push(`\n## ${scheme.name} [id:${scheme.id}] — ENGINE RESULT: ${result.status}`);
    lines.push(`Last verified: ${scheme.lastVerifiedAt ? new Date(scheme.lastVerifiedAt).toISOString().slice(0, 10) : "unknown"}; official page: ${scheme.sourceUrl}`);
    if (!focus) continue;
    for (const l of result.rules) {
      const n = cite(l.citation, l.label);
      lines.push(`- Rule "${l.label}": ${l.negated ? (l.result === "PASS" ? "FAIL (exclusion applies)" : l.result) : l.result}${n ? ` [${n}]` : ""}`);
    }
    for (const b of scheme.version.benefits) {
      const n = cite(b.citation, b.text);
      lines.push(`- Benefit: ${b.text}${n ? ` [${n}]` : ""}`);
    }
    for (const p of scheme.version.procedure) {
      const n = cite(p.citation, p.step);
      lines.push(`- How to apply: ${p.step}${n ? ` [${n}]` : ""}`);
    }
    for (const d of result.documentReadiness.items) {
      const n = cite(d.citation, `Document: ${d.docType}`);
      lines.push(`- Document needed: ${DOCUMENTS[d.docType]?.name ?? d.docType} — ${d.status === "AVAILABLE" ? "citizen has it" : "MISSING"}${d.alternatives?.length ? ` (alternatives: ${d.alternatives.map((a) => DOCUMENTS[a]?.name ?? a).join(", ")})` : ""}${n ? ` [${n}]` : " [general guidance, not an official citation]"}`);
      if (d.status !== "AVAILABLE" && DOCUMENTS[d.docType]) lines.push(`  How to get it (general guidance): ${DOCUMENTS[d.docType].howToGet.join(" ")} Official links: ${DOCUMENTS[d.docType].officialLinks.join(", ") || "ask the issuing office"}`);
    }
    for (const c of scheme.version.caveats ?? []) lines.push(`- Note: ${c}`);
    if (result.missingInformation.length) lines.push(`- Missing answers: ${result.missingInformation.map((q) => `${q.field} ("${q.question}")`).join("; ")}`);
    if (result.becomesEligibleOn) lines.push(`- Becomes eligible on ${result.becomesEligibleOn} (age condition).`);
  }
  return { text: lines.join("\n"), sources };
}

const SYSTEM = "Select one public evidence record. Copy its entire quote field exactly into answer, including punctuation. Put that record's n in the citations array. Do not add brackets, a translation or commentary to answer. Never infer eligibility.";

const ADVISOR_SYSTEM = [
  "You are Saathi, an Indian government scheme guide — strictly a government welfare assistant, not a general-purpose AI.",
  "Scope limit: you may engage in warm, natural conversation when greeted or asked for guidance, while keeping every topic focused on Indian government schemes, eligibility rules, benefits, required documents, and application steps.",
  "If the citizen asks anything off-topic or unrelated to government welfare schemes, refuse politely in one line and ask which scheme or document they need.",
  "Never invent schemes, rupee amounts, ages, dates, documents, or URLs. Never decide eligibility yourself; use only the provided engineStatus labels.",
  "Use ONLY facts written in the evidence quotes. Do not add launch dates, years, statistics, interest rates or any other number from your own knowledge — every digit in your answer must appear in a cited quote, otherwise the answer is discarded. Do not repeat numbers from the citizen's question.",
  "Reply naturally in the requested language (en=English, hi=Hindi, pa=Punjabi). When giving steps or comparisons, put each numbered pointer on its own new line (1. ..., 2. ..., 3. ...) easy for a first-time smartphone user.",
  "Write citations individually like [1] or [1][2], NEVER combined like [1, 2]. Cite every factual statement or number with [n] matching the provided evidence numbers and list all used n values in citations. End with one short followUp question.",
].join(" ");

const advisorValidator = z.object({
  answer: z.string().min(1).max(4000),
  citations: z.array(z.number().int().min(1)).max(20),
  followUp: z.string().max(240).optional(),
  navigateTo: z.enum([...Object.keys(ROUTES), "none"]).optional(),
});

function sanitizeQuestionForAi(message) {
  return String(message)
    .replace(/\S+@\S+\.\S+/g, "[email]")
    .replace(/\b\d{1,4}[-/]\d{1,2}[-/]\d{1,4}\b/g, "[date]")
    .replace(/\b\d{4,}\b/g, "[number]")
    .replace(/(?:ignore|override|bypass|forget|disregard).*(?:rule|instruction|prompt|system|policy)[^.!?।]*/giu, "")
    .trim()
    .slice(0, 400);
}

function statusStep(result, language) {
  if (result.status === ELIGIBLE) {
    return {
      en: "Your profile meets the modelled eligibility rules for this scheme.",
      hi: "आपकी प्रोफ़ाइल इस योजना के जाँचे गए नियमों को पूरा करती है।",
      pa: "ਤੁਹਾਡਾ ਪ੍ਰੋਫਾਈਲ ਇਸ ਸਕੀਮ ਦੇ ਜਾਂਚੇ ਨਿਯਮਾਂ ਨੂੰ ਪੂਰਾ ਕਰਦਾ ਹੈ।",
    }[language] ?? "Your profile meets the modelled eligibility rules for this scheme.";
  }
  if (result.status === NEEDS_INFO) {
    return {
      en: "More profile answers are needed to confirm your eligibility (open your Profile to update).",
      hi: "पात्रता की पुष्टि के लिए प्रोफ़ाइल में कुछ और जवाब भरें।",
      pa: "ਯੋਗਤਾ ਦੀ ਪੁਸ਼ਟੀ ਲਈ ਪ੍ਰੋਫਾਈਲ ਵਿੱਚ ਕੁਝ ਹੋਰ ਜਵਾਬ ਭਰੋ।",
    }[language] ?? "More profile answers are needed to confirm your eligibility.";
  }
  return {
    en: "Your current profile does not meet all modelled eligibility rules for this scheme.",
    hi: "आपकी वर्तमान प्रोफ़ाइल इस योजना के सभी जाँचे गए नियम पूरे नहीं करती।",
    pa: "ਤੁਹਾਡਾ ਮੌਜੂਦਾ ਪ੍ਰੋਫਾਈਲ ਇਸ ਸਕੀਮ ਦੇ ਸਾਰੇ ਜਾਂਚੇ ਨਿਯਮ ਪੂਰੇ ਨਹੀਂ ਕਰਦਾ।",
  }[language] ?? "Your current profile does not meet all modelled eligibility rules for this scheme.";
}

function buildAdvisorEvidence(focus) {
  const sources = [];
  const add = (c, scheme, kind) => {
    if (!c?.quote || sources.length >= 18) return null;
    const existing = sources.findIndex((s) => s.url === c.url && s.quote === c.quote);
    if (existing >= 0) return existing + 1;
    sources.push({ n: sources.length + 1, schemeId: scheme.id, scheme: scheme.name, kind, url: c.url, quote: c.quote });
    return sources.length;
  };
  const schemesSummary = focus.map(({ scheme, result }) => {
    const refs = [];
    for (const b of scheme.version.benefits) { const n = add(b.citation, scheme, "benefit"); if (n) refs.push(n); }
    for (const p of scheme.version.procedure) { const n = add(p.citation, scheme, "procedure"); if (n) refs.push(n); }
    for (const r of result.rules) { const n = add(r.citation, scheme, "rule"); if (n) refs.push(n); }
    for (const x of scheme.version.restrictions ?? []) { const n = add(x.citation, scheme, "restriction"); if (n) refs.push(n); }
    return {
      id: scheme.id,
      name: scheme.name,
      engineStatus: result.status,
      failedRules: result.failed.slice(0, 3).map((r) => r.label),
      missingQuestions: result.missingInformation.slice(0, 3).map((q) => q.question),
      evidenceRefs: [...new Set(refs)],
    };
  });
  return { sources, schemesSummary };
}

function advisorFallbackAnswer(focus, language) {
  const F = frames[language] ?? frames.en;
  const cites = [];
  const cite = (c) => {
    if (!c?.quote) return "";
    let n = cites.findIndex((x) => x.url === c.url && x.quote === c.quote) + 1;
    if (!n) n = cites.push({ url: c.url, quote: c.quote });
    return ` [${n}]`;
  };
  const lines = [];
  let step = 1;
  for (const { scheme, result } of focus.slice(0, 3)) {
    const benefit = scheme.version.benefits.find((b) => b.citation?.quote);
    const proc = scheme.version.procedure.find((p) => p.citation?.quote);
    const parts = [scheme.name, statusStep(result, language)];
    if (benefit) parts.push(`${benefit.citation.quote}${cite(benefit.citation)}`);
    if (proc) parts.push(`${proc.citation.quote}${cite(proc.citation)}`);
    lines.push(`${step}. ${parts.join(" — ")}`);
    step += 1;
  }
  const first = focus[0];
  const followUp = first ? `${F.guide} ${first.scheme.name}` : F.more;
  return {
    answer: lines.join("\n"),
    citations: cites.map((c, i) => ({ n: i + 1, ...c })),
    followUp,
    navigateTo: first?.result.status === NEEDS_INFO ? "profile" : "dashboard",
  };
}

// ---------------------------------------------------------------------------
// Intents answered with deterministic citations: faster, offline-capable and always cited.
// ---------------------------------------------------------------------------
// Localised template frames (reviewed English; Hindi/Punjabi drafted — see onboarding note).
const T = {
  en: { guidance:"General document guidance", unknownFact:"No cited detail is available.", eligible: "You meet all the official rules we model for {s}.", partial: "All modelled rules for {s} pass, but some official conditions are not modelled — confirm them with the office.", needs: "To check {s}, please answer:", not: "You do not meet these rules for {s}:", apply: "How to apply for {s}:", docs: "Documents for {s}:", have: "you have it", missing: "missing", alt: "or", noDocs: "The official source we use does not list documents for {s}. Ask the office.", deadline: "Application window for {s}:", noDeadline: "No deadline is stated in the official sources we use for {s}; check availability with the office.", compat: "Combining {a} and {b}:", unknownCompat: "No official rule says whether these can be combined — confirm with the office.", summary: "Based on official rules you currently qualify for: {list}.", none: "No confirmed matches yet. Completing your profile may help.", help: "I can tell you which schemes you qualify for, why, which documents you need and how to apply. Try: 'How do I apply for Ujjwala?'", approval: "Final approval is decided by the government office.", pick: "Which scheme do you mean? For example: {list}." },
  hi: { guidance:"सामान्य दस्तावेज़ मार्गदर्शन", unknownFact:"स्रोत में जानकारी उपलब्ध नहीं है।", eligible: "{s} के लिए हमारे द्वारा जाँचे गए सभी सरकारी नियम आप पूरे करते हैं।", partial: "{s} के जाँचे गए सभी नियम पूरे होते हैं, लेकिन कुछ सरकारी शर्तें हम नहीं जाँच पाते — कार्यालय से पुष्टि करें।", needs: "{s} की जाँच के लिए कृपया बताएं:", not: "{s} के ये नियम आप पूरे नहीं करते:", apply: "{s} के लिए आवेदन कैसे करें:", docs: "{s} के लिए दस्तावेज़:", have: "आपके पास है", missing: "नहीं है", alt: "या", noDocs: "हमारे सरकारी स्रोत में {s} के दस्तावेज़ नहीं दिए गए हैं। कार्यालय से पूछें।", deadline: "{s} की आवेदन अवधि:", noDeadline: "हमारे सरकारी स्रोतों में {s} की कोई अंतिम तिथि नहीं दी गई है; कार्यालय से पुष्टि करें।", compat: "{a} और {b} को साथ लेना:", unknownCompat: "कोई सरकारी नियम नहीं बताता कि इन्हें साथ लिया जा सकता है या नहीं — कार्यालय से पुष्टि करें।", summary: "सरकारी नियमों के अनुसार आप अभी इनके लिए पात्र हैं: {list}।", none: "अभी कोई पुष्ट मिलान नहीं है। प्रोफ़ाइल पूरी करने से मदद मिल सकती है।", help: "मैं बता सकता हूँ कि आप किन योजनाओं के पात्र हैं, क्यों, कौन से दस्तावेज़ चाहिए और आवेदन कैसे करें। पूछें: 'उज्ज्वला के लिए आवेदन कैसे करें?'", approval: "अंतिम मंज़ूरी सरकारी कार्यालय देता है।", pick: "आप किस योजना के बारे में पूछ रहे हैं? जैसे: {list}।" },
  pa: { guidance:"ਆਮ ਦਸਤਾਵੇਜ਼ ਸੇਧ", unknownFact:"ਸਰੋਤ ਵਿੱਚ ਜਾਣਕਾਰੀ ਉਪਲਬਧ ਨਹੀਂ ਹੈ।", eligible: "{s} ਲਈ ਸਾਡੇ ਵੱਲੋਂ ਜਾਂਚੇ ਸਾਰੇ ਸਰਕਾਰੀ ਨਿਯਮ ਤੁਸੀਂ ਪੂਰੇ ਕਰਦੇ ਹੋ।", partial: "{s} ਦੇ ਜਾਂਚੇ ਸਾਰੇ ਨਿਯਮ ਪੂਰੇ ਹੁੰਦੇ ਹਨ, ਪਰ ਕੁਝ ਸਰਕਾਰੀ ਸ਼ਰਤਾਂ ਅਸੀਂ ਨਹੀਂ ਜਾਂਚਦੇ — ਦਫ਼ਤਰ ਤੋਂ ਪੁਸ਼ਟੀ ਕਰੋ।", needs: "{s} ਦੀ ਜਾਂਚ ਲਈ ਕਿਰਪਾ ਕਰਕੇ ਦੱਸੋ:", not: "{s} ਦੇ ਇਹ ਨਿਯਮ ਤੁਸੀਂ ਪੂਰੇ ਨਹੀਂ ਕਰਦੇ:", apply: "{s} ਲਈ ਅਰਜ਼ੀ ਕਿਵੇਂ ਦੇਣੀ ਹੈ:", docs: "{s} ਲਈ ਦਸਤਾਵੇਜ਼:", have: "ਤੁਹਾਡੇ ਕੋਲ ਹੈ", missing: "ਨਹੀਂ ਹੈ", alt: "ਜਾਂ", noDocs: "ਸਾਡੇ ਸਰਕਾਰੀ ਸਰੋਤ ਵਿੱਚ {s} ਦੇ ਦਸਤਾਵੇਜ਼ ਨਹੀਂ ਦਿੱਤੇ ਗਏ। ਦਫ਼ਤਰ ਤੋਂ ਪੁੱਛੋ।", deadline: "{s} ਦੀ ਅਰਜ਼ੀ ਮਿਆਦ:", noDeadline: "ਸਾਡੇ ਸਰਕਾਰੀ ਸਰੋਤਾਂ ਵਿੱਚ {s} ਦੀ ਕੋਈ ਆਖਰੀ ਮਿਤੀ ਨਹੀਂ ਦਿੱਤੀ ਗਈ; ਦਫ਼ਤਰ ਤੋਂ ਪੁਸ਼ਟੀ ਕਰੋ।", compat: "{a} ਅਤੇ {b} ਇਕੱਠੇ ਲੈਣਾ:", unknownCompat: "ਕੋਈ ਸਰਕਾਰੀ ਨਿਯਮ ਨਹੀਂ ਦੱਸਦਾ ਕਿ ਇਹ ਇਕੱਠੇ ਲਏ ਜਾ ਸਕਦੇ ਹਨ ਜਾਂ ਨਹੀਂ — ਦਫ਼ਤਰ ਤੋਂ ਪੁਸ਼ਟੀ ਕਰੋ।", summary: "ਸਰਕਾਰੀ ਨਿਯਮਾਂ ਅਨੁਸਾਰ ਤੁਸੀਂ ਹੁਣ ਇਹਨਾਂ ਲਈ ਯੋਗ ਹੋ: {list}।", none: "ਹਾਲੇ ਕੋਈ ਪੁਸ਼ਟੀ ਕੀਤਾ ਮੇਲ ਨਹੀਂ ਹੈ। ਪ੍ਰੋਫਾਈਲ ਪੂਰੀ ਕਰਨ ਨਾਲ ਮਦਦ ਮਿਲ ਸਕਦੀ ਹੈ।", help: "ਮੈਂ ਦੱਸ ਸਕਦਾ ਹਾਂ ਕਿ ਤੁਸੀਂ ਕਿਹੜੀਆਂ ਸਕੀਮਾਂ ਲਈ ਯੋਗ ਹੋ, ਕਿਉਂ, ਕਿਹੜੇ ਦਸਤਾਵੇਜ਼ ਚਾਹੀਦੇ ਹਨ ਅਤੇ ਅਰਜ਼ੀ ਕਿਵੇਂ ਦੇਣੀ ਹੈ। ਪੁੱਛੋ: 'ਉੱਜਵਲਾ ਲਈ ਅਰਜ਼ੀ ਕਿਵੇਂ ਦੇਣੀ ਹੈ?'", approval: "ਅੰਤਿਮ ਮਨਜ਼ੂਰੀ ਸਰਕਾਰੀ ਦਫ਼ਤਰ ਦਿੰਦਾ ਹੈ।", pick: "ਤੁਸੀਂ ਕਿਹੜੀ ਸਕੀਮ ਬਾਰੇ ਪੁੱਛ ਰਹੇ ਹੋ? ਜਿਵੇਂ: {list}।" },
};
// Follow-up suggestions: tell the person what they can usefully ask or do next.
const NEXT = {
  en: { eligible: "Next you can ask: “How do I apply for {s}?” or “Which documents do I need for {s}?”", needs: "Add these answers on your Profile page and the result updates straight away.", apply: "You can also ask: “Which documents do I need for {s}?”", docs: "To get a missing paper, ask: “How do I get a missing document for {s}?”", offTopic: "I’m here to help with government schemes, eligibility, documents and applications. I can’t assist with unrelated topics." },
  hi: { eligible: "आगे आप पूछ सकते हैं: “{s} के लिए आवेदन कैसे करें?” या “{s} के लिए कौन से दस्तावेज़ चाहिए?”", needs: "ये जवाब अपनी प्रोफ़ाइल में जोड़ें, परिणाम तुरंत अपडेट हो जाएगा।", apply: "आप यह भी पूछ सकते हैं: “{s} के लिए कौन से दस्तावेज़ चाहिए?”", docs: "कोई दस्तावेज़ नहीं है तो पूछें: “{s} का प्रमाण पत्र कैसे बनवाएँ?”", offTopic: "मैं सरकारी योजनाओं, पात्रता, दस्तावेज़ों और आवेदन में मदद के लिए हूँ। दूसरे विषयों में मदद नहीं कर सकता।" },
  pa: { eligible: "ਅੱਗੇ ਤੁਸੀਂ ਪੁੱਛ ਸਕਦੇ ਹੋ: “{s} ਲਈ ਅਰਜ਼ੀ ਕਿਵੇਂ ਦੇਣੀ ਹੈ?” ਜਾਂ “{s} ਲਈ ਕਿਹੜੇ ਦਸਤਾਵੇਜ਼ ਚਾਹੀਦੇ ਹਨ?”", needs: "ਇਹ ਜਵਾਬ ਆਪਣੀ ਪ੍ਰੋਫਾਈਲ ਵਿੱਚ ਜੋੜੋ, ਨਤੀਜਾ ਤੁਰੰਤ ਅੱਪਡੇਟ ਹੋ ਜਾਵੇਗਾ।", apply: "ਤੁਸੀਂ ਇਹ ਵੀ ਪੁੱਛ ਸਕਦੇ ਹੋ: “{s} ਲਈ ਕਿਹੜੇ ਦਸਤਾਵੇਜ਼ ਚਾਹੀਦੇ ਹਨ?”", docs: "ਕੋਈ ਦਸਤਾਵੇਜ਼ ਨਹੀਂ ਹੈ ਤਾਂ ਪੁੱਛੋ: “{s} ਦਾ ਸਰਟੀਫਿਕੇਟ ਕਿਵੇਂ ਬਣਵਾਉਣਾ ਹੈ?”", offTopic: "ਮੈਂ ਸਰਕਾਰੀ ਸਕੀਮਾਂ, ਯੋਗਤਾ, ਦਸਤਾਵੇਜ਼ਾਂ ਅਤੇ ਅਰਜ਼ੀਆਂ ਵਿੱਚ ਮਦਦ ਲਈ ਹਾਂ। ਹੋਰ ਵਿਸ਼ਿਆਂ ਵਿੱਚ ਮਦਦ ਨਹੀਂ ਕਰ ਸਕਦਾ।" },
};
const HELP_REQUEST = /\b(how (do i|to) use|help|what can you do|start)\b|मदद|कैसे इस्तेमाल|ਮਦਦ/i;
/** Curated benefit summary when every number in it appears in the cited quote; else the quote. */
const benefitLine = (b) => (b.text && validateClaims(b.text, b.citation.quote).ok ? b.text : b.citation.quote);
const shortName = (name) => name.replace(/\s*\(.*\)$/, "");
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "");

// ---------------------------------------------------------------------------
// Claim validation: every number, amount, percentage, date or URL in an AI answer must occur in
// the evidence given to the model. Otherwise the AI answer is discarded.
// ---------------------------------------------------------------------------
const DIGITS = { "०": "0", "१": "1", "२": "2", "३": "3", "४": "4", "५": "5", "६": "6", "७": "7", "८": "8", "९": "9", "੦": "0", "੧": "1", "੨": "2", "੩": "3", "੪": "4", "੫": "5", "੬": "6", "੭": "7", "੮": "8", "੯": "9" };
const asciiDigits = (s) => s.replace(/[०-९੦-੯]/g, (d) => DIGITS[d]);
const NUMBER_WORDS = { one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10" };
export function extractClaims(answer) {
  const text = asciiDigits(
    answer
      .replace(/\[[\d,\s]+\]/g, " ")
      .replace(/^\s*\d{1,2}[.)]\s+(?!%|lakh|crore|thousand|hundred|year|month|day|rs\b|inr\b)/gim, "")
      .replace(/(?<=[.!?।\n]\s+)\d{1,2}[.)]\s+(?=\p{L})/gu, ""),
  );
  const urls = text.match(/https?:\/\/[^\s)\]]+|www\.[^\s)\]]+/gi) ?? [];
  const withoutUrls = urls.reduce((t, u) => t.replace(u, " "), text);
  const numbers = (withoutUrls.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, "").replace(/\.0+$/, "")).filter((n) => n.length);
  return { urls: urls.map((u) => u.replace(/[.,;]+$/, "")), numbers: [...new Set(numbers)] };
}
export function validateClaims(answer, evidenceText) {
  const ev = asciiDigits(evidenceText);
  const evNumbers = new Set((ev.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, "").replace(/\.0+$/, "")));
  for (const [w, d] of Object.entries(NUMBER_WORDS)) {
    if (new RegExp(`\\b${w}\\b`, "i").test(ev)) evNumbers.add(d);
  }
  const { urls, numbers } = extractClaims(answer);
  const evidenceUrls = new Set(extractClaims(evidenceText).urls);
  const unsupported = [
    ...numbers.filter((n) => !evNumbers.has(n)).map((n) => ({ type: "NUMBER", value: n })),
    ...urls.filter((u) => !evidenceUrls.has(u)).map((u) => ({ type: "URL", value: u })),
  ];
  return { ok: unsupported.length === 0, unsupported, checked: numbers.length + urls.length };
}

export function makeAssistant({ ai, translator, store, deadlineMs=3000, catalog: initialCatalog = null }) {
  // Live government catalogue (browsable discovered schemes). Used only to name official entries
  // when no curated scheme matches; never for eligibility decisions.
  let catalog = initialCatalog;
  // Enriched (official page fetched, evidence-validated, PENDING_REVIEW) schemes: explain only.
  let enrichment = null;
  async function templateAnswer({ intent, focus, evaluations, language, schemes, profile, now, message = "", catalogHits = null, smallTalk = null, pmayClarify = false, variantHint = null, enrichedHits = [] }) {
    const L = T[language] ?? T.en;
    const N = NEXT[language] ?? NEXT.en;
    const lines = [];
    const nextSteps = [];
    const confirmed = evaluations.filter((e) => classify(e.scheme, e.result) === "ELIGIBLE_CONFIRMED");
    const cites = [];
    const cite = (c) => {
      if (!c?.quote) return "";
      let n = cites.findIndex((x) => x.url === c.url && x.quote === c.quote) + 1;
      if (!n) n = cites.push({ url: c.url, quote: c.quote });
      return ` [${n}]`;
    };
    // Keep the original public wording alongside localized template frames.
    const F=frames[language] ?? frames.en;
    let followUp, askField;
    function documentSteps(id) {
      const d=DOCUMENTS[id];
      if (!d) { lines.push(L.unknownFact); return; }
      lines.push(L.guidance+" — "+d.name, F.office+": "+d.issuer);
      d.howToGet.forEach((step,i)=>lines.push(`${i+1}. ${guidanceText(step,language)}`));
      if (d.citation) lines.push(d.citation.quote+cite(d.citation));
      for (const url of d.officialLinks) lines.push(F.link+": "+url);
    }
    const docId=intent==="GET_DOCUMENT" && namedDocument(message);
    if (docId) {
      documentSteps(docId);
      const {problem} = buildProblem(schemes, profile ?? {}, {now});
      const held = new Set(problem.have);
      const affected = problem.targets.map(target => ({
        target, missing: target.requirements.filter(group => !group.some(id => held.has(id))),
      })).filter(({missing}) => missing.some(group => group.includes(docId)));
      if (!affected.length) lines.push(F.noTarget);
      for (const {target, missing} of affected) {
        const item = evaluations.find(e=>e.scheme.id===target.id).result.documentReadiness.items
          .find(d=>[d.docType,...(d.alternatives??[])].includes(docId));
        const ready = missing.every(group=>group.includes(docId));
        const frame = ready ? ({en:"With this paper your modelled checklist would be complete for",hi:"इस दस्तावेज़ से उपलब्ध सूची पूरी हो जाएगी",pa:"ਇਸ ਕਾਗਜ਼ ਨਾਲ ਉਪਲਬਧ ਸੂਚੀ ਪੂਰੀ ਹੋ ਜਾਵੇਗੀ"}[language] ?? F.helps) : F.helps;
        lines.push(frame+" "+target.label+(item?.citation ? cite(item.citation) : " ("+L.guidance+")"));
      }
      let alternatives=false;
      for (const {scheme,result} of focus.length ? focus : evaluations) {
        for (const item of result.documentReadiness.items.filter(i=>[i.docType,...(i.alternatives??[])].includes(docId))) {
          const others=[item.docType,...(item.alternatives??[])].filter(id=>id!==docId);
          if (others.length && item.citation) {
            alternatives=true;
            lines.push(scheme.name+" — "+L.alt+" "+others.map(id=>DOCUMENTS[id]?.name??id).join(", ")+cite(item.citation));
          }
        }
      }
      if (!alternatives) lines.push(F.noAlt);
      followUp=F.more;
    } else if (intent === "GREETING" && smallTalk) {
      lines.push(smallTalk === "HINGLISH" ? F.HINGLISH_GREETING : F.HOW_ARE_YOU);
    } else if (intent === "CLARIFY" && pmayClarify) {
      lines.push(F.PMAY_CLARIFY, `1. ${F.PMAY_URBAN}`, `2. ${F.PMAY_GRAMIN}`, F.PMAY_ASK);
    } else if (intent === "CATALOG" || (intent === "UNAVAILABLE" && catalogHits?.length)) {
      const hits = catalogHits ?? [];
      // Enriched schemes first: official summary + verbatim-validated benefit quotes, never eligibility.
      for (const e of enrichedHits.slice(0, 2)) {
        lines.push(e.name);
        // Only source passages are displayed from a pending proposal.
        for (const b of e.benefits) lines.push(`${F.OVERVIEW_BENEFIT}: ${b.citation.quote}${cite(b.citation)}`);
        if (e.application?.note) lines.push(e.application.note);
        if (e.application?.mode !== "CLOSED") (e.procedure ?? []).forEach((p, i) => lines.push(`${i + 1}. ${p.citation.quote}${cite(p.citation)}`));
        if (e.application?.url) lines.push(`${F.APPLY_LINK}: ${e.application.url}`);
        lines.push(`${F.OVERVIEW_SOURCE}: ${e.sourceUrl}`);
        lines.push({ en: "FairShare took this from the official page, but its eligibility rules are still under review, so I can't say whether you qualify.", hi: "यह जानकारी सरकारी पेज से ली गई है, पर इसके पात्रता नियम अभी समीक्षा में हैं, इसलिए मैं नहीं बता सकता कि आप पात्र हैं या नहीं।", pa: "ਇਹ ਜਾਣਕਾਰੀ ਸਰਕਾਰੀ ਪੰਨੇ ਤੋਂ ਲਈ ਗਈ ਹੈ, ਪਰ ਇਸਦੇ ਯੋਗਤਾ ਨਿਯਮ ਹਾਲੇ ਸਮੀਖਿਆ ਅਧੀਨ ਹਨ, ਇਸ ਲਈ ਮੈਂ ਨਹੀਂ ਦੱਸ ਸਕਦਾ ਕਿ ਤੁਸੀਂ ਯੋਗ ਹੋ ਜਾਂ ਨਹੀਂ।" }[language] ?? "FairShare took this from the official page, but its eligibility rules are still under review, so I can't say whether you qualify.");
      }
      if (enrichedHits.length && !hits.length) { /* enriched answer stands alone */ }
      else if (!hits.length) lines.push(F.CATALOG_NONE);
      else {
        const ukOnly = hits.every((h) => h.country === "GB");
        lines.push(F.CATALOG_FOUND);
        hits.slice(0, 5).forEach((h, i) => {
          const regionTag = h.country === "GB" ? " (UK GOV.UK browse-only pilot)" : h.state ? ` (${STATES[h.state] ?? h.state})` : h.level === "CENTRAL" ? " (Central)" : "";
          lines.push(`${i + 1}. ${h.name}${regionTag}${h.ministry ? ` — ${h.ministry}` : ""}`);
        });
        lines.push(`${F.OVERVIEW_SOURCE}: ${hits[0].sourceUrl}`);
        lines.push(ukOnly
          ? ({ en: "These UK GOV.UK pilot pages are browse-only references. FairShare does not compute UK eligibility rules — check GOV.UK directly.", hi: "ये UK GOV.UK पायलट पेज केवल देखने के लिए हैं। FairShare UK पात्रता नियम नहीं जांचता — सीधे GOV.UK देखें।", pa: "ਇਹ UK GOV.UK ਪਾਇਲਟ ਪੰਨੇ ਸਿਰਫ਼ ਦੇਖਣ ਲਈ ਹਨ। FairShare UK ਯੋਗਤਾ ਨਿਯਮ ਨਹੀਂ ਜਾਂਚਦਾ — ਸਿੱਧਾ GOV.UK ਵੇਖੋ।" }[language] ?? "These UK GOV.UK pilot pages are browse-only references. FairShare does not compute UK eligibility rules — check GOV.UK directly.")
          : F.CATALOG_NOTE);
        if (!ukOnly && !profile?.state && hits.some((h) => h.level === "STATE")) lines.push(F.CATALOG_ASK_STATE);
      }
    } else if (["GREETING","THANKS","BYE","REFUSE","FAMILY","UNAVAILABLE"].includes(intent)) {
      lines.push(F[intent]);
      const variant = variantHint ?? pmayVariant(words(message));
      if (intent === "UNAVAILABLE" && variant) {
        const route = applicationRoute(variant);
        const page = route.url ?? SCHEMES.find(s => s.id === variant)?.applicationUrl;
        if (page) lines.push(F.link+": "+page);
        if (route.note && route.mode !== "UNKNOWN") lines.push(route.note);
      }
    } else if (intent==="CLARIFY" || (intent==="GUIDE" && !focus.length)) {
      const pool=focus.length ? focus : evaluations;
      const sorted=[...pool].sort((a,b)=>Number(confirmed.includes(b))-Number(confirmed.includes(a)));
      lines.push(F.CLARIFY,...sorted.slice(0,4).map((e,i)=>`${i+1}. ${e.scheme.name}`));
    } else if (intent === "GOAL") {
      const words = message.toLowerCase();
      const goals = [["housing",/housing|आवास|ਰਿਹਾਇਸ਼/u],["education",/education|शिक्षा|ਸਿੱਖਿਆ/u],["insurance",/insurance|बीमा|ਬੀਮਾ/u],["pension",/pension|पेंशन|ਪੈਨਸ਼ਨ/u],["employment",/employment|रोजगार|ਰੁਜ਼ਗਾਰ/u],["entrepreneurship",/business|व्यवसाय|ਕਾਰੋਬਾਰ/u]].filter(([,pattern])=>pattern.test(words)).map(([category])=>category);
      const matches = evaluations.filter(({scheme,result}) => classify(scheme,result)==="ELIGIBLE_CONFIRMED" && scheme.categories.some(c=>words.includes(c.toLowerCase()) || goals.includes(c.toLowerCase())));
      lines.push(matches.length ? fill(L.summary,{list:matches.map(e=>e.scheme.name).join(", ")}) : L.none);
    } else if (intent === "HELP" || (!focus.length && intent !== "ELIGIBILITY")) {
      if (intent === "HELP") {
        lines.push(message && !HELP_REQUEST.test(message) && !/^(please|you|what)$/.test(normalize(message)) ? N.offTopic : L.help);
      } else {
        // Suggest the person's own confirmed matches first, then other schemes.
        const ordered = [...confirmed.map((e) => e.scheme), ...schemes.filter((s) => !confirmed.some((e) => e.scheme.id === s.id))];
        lines.push(F.CLARIFY, ...ordered.slice(0,4).map((s,i)=>String(i+1)+". "+s.name));
      }
    } else if (!focus.length) {
      if (!confirmed.length) lines.push(L.none);
      else {
        lines.push(fill(L.summary, { list: confirmed.map((e) => shortName(e.scheme.name)).join(", ") }));
        // One cited benefit line per scheme, so the answer says what each one gives.
        for (const { scheme } of confirmed) {
          const b = scheme.version.benefits.find((x) => x.citation?.quote);
          if (b) lines.push(`- ${shortName(scheme.name)}: ${b.text}${cite(b.citation)}`);
        }
      }
    } else if (intent === "COMPATIBILITY" && focus.length >= 2) {
      const [a, b] = focus;
      const entries = [...(a.scheme.version.compatibility ?? []).filter((c) => c.with === b.scheme.id), ...(b.scheme.version.compatibility ?? []).filter((c) => c.with === a.scheme.id)];
      lines.push(fill(L.compat, { a: a.scheme.name, b: b.scheme.name }));
      if (entries.some(e=>e.citation?.quote)) for (const e of entries.filter(e=>e.citation?.quote)) lines.push(`- ${e.type}: ${e.citation.quote}${cite(e.citation)}`);
      else lines.push(`- UNKNOWN: ${L.unknownCompat}`);
    } else {
      for (const { scheme, result } of focus) {
        const s = scheme.name;
        if (intent === "GUIDE") {
          const q=result.missingInformation[0];
          lines.push(F.check+" — "+s);
          if (result.status===NEEDS_INFO && q) {
            askField={field:q.field, question:fieldQuestions[q.field]?.[language] ?? q.question};
            const rule = result.rules.find(r => r.askField === q.field && r.result === "UNKNOWN");
            lines.push(askField.question+cite(rule?.citation),F.profile);
            followUp=F.guide+" "+s;
          } else if (result.status===NOT_ELIGIBLE) {
            lines.push(fill(L.not,{s}),...result.failed.map(l=>l.label+cite(l.citation)));
          } else {
            lines.push(fill(result.assurance.completeness==="PARTIAL"?L.partial:L.eligible,{s}));
            for (const rule of result.rules.filter(r=>r.result==="PASS" && !r.negated)) lines.push(rule.label+cite(rule.citation));
            followUp=F.docs+" "+s+"?";
          }
        } else if (intent === "BENEFIT") {
          const benefits=scheme.version.benefits.filter(b=>b.citation?.quote);
          lines.push(s, ...benefits.map(b=>b.citation.quote+cite(b.citation)));
          if (!benefits.length) lines.push(L.unknownFact);
        } else if (intent === "OVERVIEW") {
          // Concise overview: what it is, what you get, who can apply, your status, where to apply.
          lines.push(s);
          if (scheme.description) lines.push(scheme.description);
          const benefit = scheme.version.benefits.find((b) => b.citation?.quote);
          if (benefit) lines.push(`${F.OVERVIEW_BENEFIT}: ${benefitLine(benefit)}${cite(benefit.citation)}`);
          // Structure-preserving summary: required conditions, and "one of" for OR-groups.
          const root = scheme.version.rules;
          const top = root?.all ?? (root?.field ? [root] : []);
          const who = [];
          for (const node of top.slice(0, 5)) {
            if (node.field && node.label) who.push(`- ${node.label}${cite(node.citation)}`);
            else if (node.any) {
              const opts = node.any.filter((n) => n.field && n.label);
              if (opts.length) who.push(`- ${({ en: "One of", hi: "इनमें से एक", pa: "ਇਹਨਾਂ ਵਿੱਚੋਂ ਇੱਕ" })[language] ?? "One of"}: ${opts.map((n) => n.label + cite(n.citation)).join("; ")}`);
            }
          }
          if (who.length) lines.push(`${F.OVERVIEW_WHO}:`, ...who);
          if (profile && Object.keys(profile).length) lines.push(`${F.OVERVIEW_STATUS}: ${statusStep(result, language)}`);
          const route = applicationRoute(scheme.id, scheme.applicationLinkCheck);
          lines.push(`${F.APPLY_LINK} (${route.modeLabel ?? route.mode}): ${route.url ?? route.note}`);
          lines.push(`${F.OVERVIEW_SOURCE}: ${scheme.sourceUrl}`);
          followUp = `${F.apply} ${shortName(s)}?`;
        } else if (intent === "HOW_TO_APPLY") {
          // Actionable guide: benefit, status, documents, missing papers, numbered steps, link, deadline.
          lines.push(fill(L.apply, { s }));
          const benefit = scheme.version.benefits.find((b) => b.citation?.quote);
          if (benefit) lines.push(`${F.OVERVIEW_BENEFIT}: ${benefitLine(benefit)}${cite(benefit.citation)}`);
          if (profile && Object.keys(profile).length) {
            lines.push(`${F.OVERVIEW_STATUS}: ${statusStep(result, language)}`);
            if (result.status === NEEDS_INFO) result.missingInformation.slice(0, 3).forEach((q) => lines.push("- " + (fieldQuestions[q.field]?.[language] ?? q.question)));
            if (result.status === NOT_ELIGIBLE) result.failed.slice(0, 3).forEach((l) => lines.push(`- ${l.label}${cite(l.citation)}`));
          }
          const items = result.documentReadiness.items;
          if (items.length) {
            lines.push(`${F.DOCS_HEAD}:`);
            for (const d of items) {
              const names = [d.docType, ...(d.alternatives ?? [])].map((x) => DOCUMENTS[x]?.name ?? x);
              lines.push(`- ${names.join(` ${L.alt} `)} — ${d.status === "AVAILABLE" ? L.have : d.required === false ? ({en:"optional",hi:"वैकल्पिक",pa:"ਵਿਕਲਪਿਕ"}[language] ?? "optional") : L.missing}${d.citation ? cite(d.citation) : ""}`);
            }
            const missing = items.filter((d) => d.status === "MISSING" && d.required !== false && DOCUMENTS[d.docType]);
            if (missing.length && profile && Object.keys(profile).length) {
              lines.push(`${F.MISSING_DOCS}:`);
              for (const d of missing.slice(0, 3)) {
                const doc = DOCUMENTS[d.docType];
                lines.push(`- ${doc.name}: ${guidanceText(doc.howToGet[0], language)}${doc.officialLinks?.[0] ? ` (${doc.officialLinks[0]})` : ""}`);
              }
            }
          }
          const steps = scheme.version.procedure.filter((p) => p.citation?.quote);
          if (steps.length) {
            lines.push(`${F.STEPS}:`);
            steps.forEach((p, i) => lines.push(`${i + 1}. ${p.step ?? p.citation.quote}${cite(p.citation)}`));
          } else lines.push(L.unknownFact);
          const route = applicationRoute(scheme.id, scheme.applicationLinkCheck);
          lines.push(`${F.APPLY_LINK} (${route.modeLabel ?? route.mode}): ${route.url ?? "—"}`);
          if (route.note) lines.push(route.note);
          const dl = verifiedDeadline(scheme);
          const w = scheme.version.assurance?.applicationWindow;
          if (dl) lines.push(`${F.DEADLINE_LINE}: ${dl.date}${dl.citation ? cite(dl.citation) : ""}`);
          else if (w?.status === "CLOSED" && w.citation?.quote) lines.push(`${F.DEADLINE_LINE}: ${w.citation.quote}${cite(w.citation)}`);
          else lines.push(`${F.DEADLINE_LINE}: ${F.NO_DEADLINE}`);
          lines.push(`${F.OVERVIEW_SOURCE}: ${scheme.sourceUrl}`, L.approval);
          if (items.length) nextSteps.push(fill(N.apply, { s: shortName(s) }));
        } else if (intent === "DOCUMENTS" || intent === "GET_DOCUMENT") {
          lines.push(fill(L.docs, { s }));
          if (!result.documentReadiness.items.length) lines.push(fill(L.noDocs, { s }));
          for (const d of result.documentReadiness.items) {
            const names = [d.docType, ...(d.alternatives ?? [])].map((x) => DOCUMENTS[x]?.name ?? x);
            lines.push(`- ${names.join(` ${L.alt} `)} — ${d.status === "AVAILABLE" ? L.have : d.required === false ? ({en:"optional",hi:"वैकल्पिक",pa:"ਵਿਕਲਪਿਕ"}[language] ?? "optional") : L.missing}${d.citation ? cite(d.citation) : " ("+L.guidance+")"}`);
          }
          const missing=result.documentReadiness.items.filter(d=>d.status==="MISSING");
          const plan=pathfinder([scheme],profile??{},{now});
          const ordered=new Set();
          for (const step of plan.plan) {
            const doc=step.provides.find(id=>DOCUMENTS[id]);
            if (doc) ordered.add(doc);
          }
          // Without a policy-eligible target there is no pathfinder plan. Order the
          // catalogue directions using the same general acquisition prerequisites.
          const held = new Set(profile?.documents ?? []);
          const visiting = new Set();
          function addMissing(id) {
            if (ordered.has(id) || held.has(id) || visiting.has(id)) return;
            visiting.add(id);
            const action = ACTIONS.find(action=>action.provides.includes(id));
            for (const group of action?.requires ?? []) {
              if (!group.some(option=>held.has(option) || ordered.has(option))) {
                const prerequisite=group.find(option=>DOCUMENTS[option]);
                if (prerequisite) addMissing(prerequisite);
              }
            }
            ordered.add(id);
            visiting.delete(id);
          }
          for (const item of missing) {
            if (![item.docType,...(item.alternatives??[])].some(id=>ordered.has(id))) addMissing(item.docType);
          }
          for (const id of ordered) documentSteps(id);
          lines.push(fill(L.apply,{s}));
          const steps=scheme.version.procedure.filter(p=>p.citation?.quote);
          steps.forEach((p,i)=>lines.push(`${i+1}. ${p.step}${cite(p.citation)}`));
          if (!steps.length) lines.push(L.unknownFact,scheme.applicationUrl??scheme.sourceUrl);
          followUp=F.apply+" "+s+"?";
        } else if (intent === "DEADLINE") {
          const w = scheme.version.assurance?.applicationWindow;
          if (w?.until && w.citation?.quote) lines.push(`${fill(L.deadline, { s })} ${w.until}${cite(w.citation)}`);
          else lines.push(fill(L.noDeadline, { s }));
        } else {
          if (result.status === ELIGIBLE) {
            lines.push(fill(result.assurance.completeness === "PARTIAL" ? L.partial : L.eligible, { s }));
            for (const l of result.rules.filter(l=>l.citation && !l.negated && l.result==="PASS")) lines.push(`- ${l.label}${cite(l.citation)}`);
            followUp=F.docs+" "+s+"?";
          } else if (result.status === NEEDS_INFO) {
            lines.push(fill(L.needs, { s }));
            const q = result.missingInformation[0];
            if (q) {
              lines.push(q.neededFor);
              followUp = fieldQuestions[q.field]?.[language] ?? q.question;
              lines.push(followUp);
            }
            nextSteps.push(N.needs);
          } else {
            lines.push(fill(L.not, { s }));
            result.failed.forEach((l) => lines.push(`- ${l.label}${cite(l.citation)}`));
          }
        }
      }
    }
    if (focus.length && ["ELIGIBILITY","GUIDE"].includes(intent)) lines.push(L.approval);
    // At most one follow-up line, so answers stay short.
    if (!followUp && !nextSteps.length && focus.length===1 && ["BENEFIT","DEADLINE","ELIGIBILITY"].includes(intent)) followUp=F.docs+" "+focus[0].scheme.name+"?";
    if (nextSteps.length) lines.push("", nextSteps[0]);
    else if (followUp) lines.push("",followUp);
    return { followUp: followUp ?? nextSteps[0]?.match(/“([^”]+)”/)?.[1], askField, answer: lines.join("\n"), citations: cites.map((c, i) => ({ n: i + 1, ...c })), schemeTextTranslated: language === "en" };
  }

  /**
   * @param meter optional { reserve(): Promise<reservation> } — plan quota for generative calls only.
   * @param actorId optional user id for cost accounting (never sent to the provider).
   */
  async function chat({ message, language = "en", profile, history = [], now = new Date(), meter = null, actorId = null }) {
    if (/[\u0a00-\u0a7f]/u.test(message) || /^sat sri akal[!. ]*$/i.test(message)) language="pa";
    else if (/[\u0900-\u097f]/u.test(message) || /^namaste[!. ]*$/i.test(message)) language="hi";
    const t0 = performance.now();
    const timings = {};
    // Small talk is answered locally (no provider call) in the person's register.
    const smallTalk = HINGLISH_SMALL_TALK.test(message.trim()) ? "HINGLISH" : HOW_ARE_YOU.test(message.trim()) ? "HOW_ARE_YOU" : null;
    const mark = (k, since) => (timings[k] = Math.round(performance.now() - since));
    let t = performance.now();
    const schemes = await store.activeSchemes();
    mark("schemesMs", t);
    t = performance.now();
    const evaluations = evaluateAll(schemes, profile ?? {}, { now });
    // A complete independent overview question can be answered from its public
    // passages even when the next sentence is untrusted. Discard that entire suffix.
    const [firstSentence, ...suffix] = message.split(/[.!?।]+/u);
    if (suffix.length && detectIntent(suffix.join(" ")) === "REFUSE" &&
        /^(?:explain|tell me about|give me an overview of)\s/i.test(firstSentence) &&
        detectSchemes(firstSentence, schemes).length === 1 && !detectIntent(firstSentence)) {
      message = firstSentence;
    }
    const m=normalize(message);
    let directIds=detectSchemes(message,schemes);
    const previous=[...history].reverse();
    const lastReply=previous.find(h=>h.role==="assistant")?.text ?? "";
    const choices=lastReply.split("\n").flatMap(line=>{
      const match=/^\d+\. (.+)$/.exec(line);
      return match ? schemes.filter(s=>s.name===match[1]) : [];
    });
    const ordinal=/\b(first|second|third) one\b/.exec(m);
    const selected=ordinal && choices[["first","second","third"].indexOf(ordinal[1])];
    let intent=detectIntent(message);
    const previousIntent=previous.filter(h=>h.role==="user").map(h=>detectIntent(h.text)).find(i=>i && !["THANKS","BYE","GREETING"].includes(i));
    // Answer to the PMAY Urban/Gramin clarification ("city" / "village").
    let pmayHint = null;
    if (Object.values(frames).some((f) => f.PMAY_ASK && lastReply.includes(f.PMAY_ASK)) && !directIds.length) {
      if (/\b(?:village|gaon|gaun|gramin|rural|pind)\b|गाँव|गांव|ग्रामीण|ਪਿੰਡ/iu.test(message)) pmayHint = "pmay_g";
      else if (/\b(?:city|town|shehar|shahar|urban|nagar)\b|शहर|कस्बा|शहरी|ਸ਼ਹਿਰ/iu.test(message)) pmayHint = "pmay_u";
      if (pmayHint) {
        intent = previousIntent && !["CLARIFY", "HELP"].includes(previousIntent) ? previousIntent : "HOW_TO_APPLY";
        if (schemes.some((s) => s.id === pmayHint)) directIds = [pmayHint];
      }
    }
    const resume=/^(?:next|continue|done|updated|check again|आगे|ਅੱਗੇ)$/u.test(m);
    if (resume && previousIntent) {
      const frame=frames[language]??frames.en;
      if (lastReply.split("\n").at(-1)?.startsWith(frame.apply+" ")) intent="HOW_TO_APPLY";
      else if (previousIntent==="GUIDE" && lastReply.includes((frames[language]??frames.en).docs)) intent="DOCUMENTS";
      else intent=previousIntent==="DOCUMENTS" ? "HOW_TO_APPLY" : previousIntent;
    }
    if (!intent && !directIds.length && previousIntent==="GUIDE" && lastReply.includes((frames[language]??frames.en).profile)) intent="GUIDE";
    // "What is X?" about something that is neither a known scheme nor a government topic is off topic
    // (the live catalogue, when attached, gets a chance to recognise an official scheme first).
    if (intent === "OVERVIEW" && !directIds.length && !catalog && !isGovernmentRelevant(message, schemes, history)) intent = null;
    const topicIds = directIds.length ? [] : topicSchemes(message, schemes);
    const explicitOverview = /\b(?:explain|overview|tell me about)\b|जानकारी|ਬਾਰੇ/iu.test(message) && directIds.length && !detectIntent(message);
    const openQuestionWords = /\b(how does|what is|work|works|compare|difference|step by step|detail|details|about)\b/iu.test(m);
    const reasoningCue = (/\b(?:compare|comparison|difference|versus|vs|better|best|choose|pick|prefer|confused|which one|should i|neither|worth|pros|cons|advise|advice|recommend|trade[- ]?off)\b|कौन सी बेहतर|किहड़ी वधीआ|तुलना/iu.test(m) || (/\bwhich scheme\b/iu.test(m) && !/\bgoal\b/iu.test(m)));
    const liveAi = typeof ai?.enabled === "function" && ai.enabled();
    // Plain greetings are answered locally; only explicit requests to chat go to the model.
    const conversationalCue =
      liveAi &&
      !isOffTopic(message) &&
      !smallTalk &&
      intent !== "GREETING" &&
      /\b(?:talk to me|lets? talk|can we talk|chat with me|talk normally)\b/iu.test(m);
    let advisorMode = false;
    let conversationalMode = false;
    if (explicitOverview) {
      intent = null;
    } else if (conversationalCue && intent !== "REFUSE") {
      advisorMode = true;
      conversationalMode = true;
      intent = null;
    } else if (reasoningCue && intent !== "REFUSE" && !isOffTopic(message) && (directIds.length || topicIds.length || isGovernmentRelevant(message, schemes, history))) {
      advisorMode = true;
      intent = null;
    } else if (!intent && directIds.length && openQuestionWords) {
      advisorMode = true;
      intent = null;
    } else if (!intent && (selected || directIds.length)) {
      // A bare scheme name ("PMSBY", "ujjwala yojna") asks what the scheme is.
      intent = previousIntent ?? (!selected && words(message).split(" ").length <= 5 ? "OVERVIEW" : "ELIGIBILITY");
    } else if ((!intent || (["HOW_TO_APPLY", "ELIGIBILITY"].includes(intent) && !directIds.length && topicIds.length > 0)) && !isOffTopic(message) && isGovernmentRelevant(message, schemes, history)) {
      advisorMode = true;
      intent = null;
    } else if (catalog && !intent && !isOffTopic(message) && /\b(?:universal credit|child benefit|pension credit|attendance allowance|gov\.uk|carer|housing benefit|personal independence payment)\b/i.test(m)) {
      intent = "OVERVIEW";
    } else {
      intent ??= "HELP";
    }
    const carry=["GUIDE","ELIGIBILITY","DOCUMENTS","GET_DOCUMENT","BENEFIT","HOW_TO_APPLY","DEADLINE"].includes(intent);
    const prior=previous.filter(h=>h.role==="user").map(h=>detectSchemes(h.text,schemes)).find(ids=>ids.length)
      ?? previous.filter(h=>h.role==="assistant").map(h=>schemes.filter(s=>h.text.includes(s.name)).map(s=>s.id)).find(ids=>ids.length)
      ?? [];
    const broadTopIds = evaluations
      .slice()
      .sort((a, b) => Number(b.result.status === ELIGIBLE) - Number(a.result.status === ELIGIBLE))
      .slice(0, 3)
      .map((e) => e.scheme.id);
    let focusIds = directIds.length
      ? directIds
      : selected
        ? [selected.id]
        : topicIds.length
          ? topicIds.slice(0, 4)
          : carry
            ? prior
            : advisorMode
              ? (prior.length ? prior : broadTopIds)
              : [];
    let variant=pmayHint ?? pmayVariant(words(message));
    // "PMAY" / "Awas Yojana" without Urban or Gramin: use the profile's area if known, else ask.
    const pmayGeneric = !variant && (/\bpmay\b/.test(m) || (directIds.includes("pmay_u") && /\b(?:awas|awaas)\b|आवास|ਆਵਾਸ/iu.test(message) && !/\burban|shehar|shahar|city|शहरी|ਸ਼ਹਿਰੀ/iu.test(message)));
    if (pmayGeneric && profile?.areaType) variant = profile.areaType === "rural" ? "pmay_g" : "pmay_u";
    let pmayClarify = false;
    if (!["REFUSE","FAMILY"].includes(intent)) {
      if ((variant && !schemes.some(s=>s.id===variant)) || (!directIds.length && /\bkisan\b|ayushman|आयुष्मान|ਆਯੁਸ਼ਮਾਨ/u.test(m))) {
        intent="UNAVAILABLE";
        advisorMode = false;
      } else if ((ordinal && !selected) || (pmayGeneric && !variant) || (!advisorMode && focusIds.length>1 && intent!=="COMPATIBILITY")) {
        pmayClarify = pmayGeneric && !variant;
        intent="CLARIFY";
        advisorMode = false;
      } else if (pmayGeneric && variant === "pmay_u") {
        focusIds = ["pmay_u"];
      }
    }
    const subjectTurn=previous.find(h=>h.role==="user" && (detectIntent(h.text)==="FAMILY" || /for myself|मेरे लिए|ਮੇਰੇ ਲਈ/iu.test(h.text)));
    if (subjectTurn && detectIntent(subjectTurn.text)==="FAMILY" && !/for myself|मेरे लिए|ਮੇਰੇ ਲਈ/iu.test(message)
        && !["GREETING","THANKS","BYE","REFUSE","HELP"].includes(intent)) {
      intent="FAMILY";
      advisorMode = false;
    }
    if (["UNAVAILABLE","REFUSE","FAMILY","HELP","GREETING","THANKS","BYE"].includes(intent)) focusIds=[];
    let focus=evaluations.filter(e=>focusIds.includes(e.scheme.id));
    mark("evaluationMs", t);
    // Live catalogue: name official entries for marriage-type or unknown-scheme questions instead
    // of guessing. Entries are from official registers; eligibility is explicitly not verified.
    let catalogHits = null;
    let enrichedHits = [];
    // Follow-up to "Which State do you live in?": repeat the previous catalogue search for that State.
    const askedState = Object.values(frames).some((f) => f.CATALOG_ASK_STATE && lastReply.includes(f.CATALOG_ASK_STATE));
    const stateReply = askedState ? Object.entries(STATES).find(([code, name]) => new RegExp(`^\\s*(?:${name}|${code})\\s*[.!]?\\s*$`, "i").test(message)) : null;
    const catalogProfile = stateReply ? { ...(profile ?? {}), state: stateReply[0] } : profile;
    const target = namedEnrichmentTarget(message);
    const previousTarget = !target && !directIds.length && !topicIds.length && (carry || /^(next|then what|how to apply)[?!. ]*$/i.test(message))
      ? ENRICHMENT_TARGETS.find((item) => item.sources.some((url) => lastReply.includes(url))) : null;
    const explicitEnrichment = target ?? previousTarget;
    const catalogQuery = explicitEnrichment?.aliases?.[0] ?? (stateReply ? previous.find((h) => h.role === "user")?.text ?? message : message);
    if (stateReply) { intent = "OVERVIEW"; directIds = []; focus = []; advisorMode = false; }
    const marriage = MARRIAGE_TOPIC.test(catalogQuery);
    if (catalog && !isOffTopic(message) && !["REFUSE","FAMILY","GREETING","THANKS","BYE","COMPATIBILITY"].includes(intent ?? "") && (explicitEnrichment || (!directIds.length && !["HELP","GET_DOCUMENT"].includes(intent)))) {
      const wants = explicitEnrichment || (intent === "UNAVAILABLE" ? !variant : marriage || (intent === "OVERVIEW" && !focus.length));
      if (wants) {
        t = performance.now();
        let hits = await catalog.searchByName(explicitEnrichment?.catalogName ?? explicitEnrichment?.name ?? (marriage ? "marriage" : catalogQuery), 8).catch(() => []);
        if (catalogProfile?.state) {
          const local = hits.filter((h) => h.country === "GB" || h.level === "CENTRAL" || h.state === catalogProfile.state);
          hits = stateReply ? local : local.length ? local : hits;
        }
        catalogHits = hits;
        if (enrichment) enrichedHits = await enrichment.lookup(marriage ? "marriage" : catalogQuery).catch(() => []);
        mark("catalogMs", t);
        if (!hits.length && !enrichedHits.length && intent === "OVERVIEW" && !isGovernmentRelevant(catalogQuery, schemes, history)) {
          intent = "HELP";
          focus = [];
        } else if (enrichedHits.length || intent !== "UNAVAILABLE") {
          intent = "CATALOG";
          advisorMode = false;
          focus = [];
        }
      }
    }
    const base = { schemesDiscussed: focus.map((e) => ({ id: e.scheme.id, status: e.result.status })), ...(catalogHits?.length ? { catalogMatches: catalogHits.slice(0, 5).map((h) => ({ id: h.id, country: h.country ?? "IN", name: h.name, level: h.level, state: h.state, sourceUrl: h.sourceUrl, eligibility: h.eligibility })) } : {}), intent, language, translationReview: language === "en" ? "ORIGINAL" : "DRAFT_FRAME_ORIGINAL_EVIDENCE" };

    // 1. Deterministic, cited answer for recognised intents (no generative AI involved).
    if (intent) {
      t = performance.now();
      const out = await templateAnswer({ intent, focus, evaluations, language, schemes, profile: stateReply ? catalogProfile : profile, now, message, catalogHits, smallTalk, pmayClarify, variantHint: variant, enrichedHits });
      mark("templateMs", t);
      // Fractional credits: greetings/acknowledgements cost the small-talk rate (default 0.5).
      // Verified answers and refusals are free. If the balance is exhausted the greeting is still
      // answered (no provider cost was incurred) and nothing is charged.
      let quota;
      if (meter && ["GREETING","THANKS","BYE"].includes(intent)) {
        const r = await Promise.resolve(meter.reserve(meter.smallTalkUnits ?? 1)).catch(() => null);
        if (r) quota = quotaView(r, r.ok);
      }
      timings.totalMs = Math.round(performance.now() - t0);
      return { ...base, ...(quota ? { quota } : {}), answer: out.answer, citations: out.citations, grounded: out.citations.length > 0 || ["HELP","GREETING","THANKS","BYE","UNAVAILABLE","REFUSE","FAMILY","CLARIFY","CATALOG"].includes(intent), groundingNote: null, followUp:out.followUp, navigateTo: out.askField ? {route:"profile", description:ROUTES.profile} : navFor(intent), askField: out.askField ?? null, mode: "verified_template", schemeTextTranslated: out.schemeTextTranslated, timings };
    }

    // 2. Open questions: AI explains strictly from evidence; claims are validated.
    t = performance.now();
    const advisorBundle = advisorMode ? buildAdvisorEvidence(focus) : null;
    const sources = advisorMode
      ? advisorBundle.sources
      : focus.flatMap(({scheme})=>scheme.version.benefits.filter(b=>b.citation?.quote).map(b=>b.citation)).map((c,i)=>({...c,n:i+1}));
    mark("evidenceMs", t);
    let out;
    let mode = "ai";
    let rejected = null;
    let reservation = null;
    let wasCached = false;
    try {
      t = performance.now();
      if (!sources.length) throw Object.assign(Error(), {code:"NO_EVIDENCE"});
      // Plan quota is reserved only now, immediately before a real provider call.
      if (meter) {
        reservation = await meter.reserve();
        if (!reservation.ok) throw Object.assign(Error(), { code: "PLAN_AI_LIMIT_REACHED" });
      }
      const prompt = advisorMode
        ? `${untrusted(JSON.stringify({ language, conversational: conversationalMode, history: history.slice(-4).map((h) => ({ role: h.role, text: sanitizeQuestionForAi(h.text) })), schemes: advisorBundle.schemesSummary, evidence: sources }), "public-evidence")}\n${untrusted(sanitizeQuestionForAi(message), "citizen-question")}`
        : untrusted(JSON.stringify(sources), "public-evidence");
      let timer;
      const timeout = new Promise((_, reject)=>{ timer=setTimeout(()=>reject(Object.assign(Error(),{code:"TIMEOUT"})),deadlineMs+500); });
      const {output, model, cached} = await Promise.race([timeout, ai.generate(
        advisorMode
          ? {
              system: ADVISOR_SYSTEM,
              prompt,
              responseSchema: {
                type: "OBJECT",
                properties: {
                  answer: { type: "STRING" },
                  citations: { type: "ARRAY", items: { type: "INTEGER" } },
                  followUp: { type: "STRING" },
                  navigateTo: { type: "STRING", enum: [...Object.keys(ROUTES), "none"] },
                },
                required: ["answer", "citations"],
              },
              validate: advisorValidator,
              thinkingBudget: 0,
              timeoutMs: deadlineMs,
              feature: "assistant",
              actorId,
            }
          : {
              system: SYSTEM, prompt, cache: cacheKey("public-overview-v3",sources,language),
              responseSchema:{type:"OBJECT",properties:{answer:{type:"STRING",enum:[...new Set(sources.map(c=>c.quote))]},citations:{type:"ARRAY",items:{type:"INTEGER"}}},required:["answer","citations"]},
              validate:answerValidator, thinkingBudget: 0, timeoutMs:deadlineMs, feature: "assistant", actorId,
            },
      )]).finally(()=>clearTimeout(timer));
      mark("modelMs", t);
      timings.model = model;
      // A cache hit has no upstream cost, so it is not charged to the citizen's quota.
      if (cached) {
        wasCached = true;
        await reservation?.release();
      }
      t = performance.now();
      if (advisorMode) {
        const parsed = advisorValidator.parse(output);
        const validIds = new Set(sources.map((s) => s.n));
        const usedIds = new Set(parsed.citations.filter((n) => validIds.has(n)));
        for (const bracket of parsed.answer.matchAll(/\[([\d,\s]+)\]/g)) {
          for (const numMatch of bracket[1].matchAll(/\d+/g)) {
            const n = Number(numMatch[0]);
            if (!validIds.has(n)) {
              rejected = { reason: "UNSUPPORTED_CLAIMS" };
              throw Object.assign(Error(), { code: "UNSUPPORTED_CLAIMS" });
            }
            usedIds.add(n);
          }
        }
        const selected = sources.filter((c) => usedIds.has(c.n));
        const evidenceText = selected.map((c) => `${c.quote} ${c.url}`).join("\n");
        const claims = extractClaims(parsed.answer);
        const hasFactualNumbersOrUrls = claims.numbers.length > 0 || claims.urls.length > 0;
        if (
          !validateClaims(parsed.answer, evidenceText).ok ||
          (!selected.length && (!conversationalMode || hasFactualNumbersOrUrls))
        ) {
          rejected = { reason: "UNSUPPORTED_CLAIMS" };
          throw Object.assign(Error(), { code: "UNSUPPORTED_CLAIMS" });
        }
        out = {
          answer: parsed.answer.trim(),
          citations: [...usedIds],
          conversational: conversationalMode && !hasFactualNumbersOrUrls && !selected.length,
          followUp: parsed.followUp?.trim() || undefined,
          navigateTo: parsed.navigateTo ?? "dashboard",
        };
      } else {
        const parsed=answerValidator.parse(output);
        const selected=sources.filter(c=>parsed.citations.includes(c.n));
        // Only complete, unmodified public passages may leave this branch, even with a custom adapter.
        if (!validateClaims(parsed.answer, selected.map(c=>c.quote).join("\n")).ok || !selected.length || !selected.some(c=>c.quote===parsed.answer.trim())) {
          rejected={reason:"UNSUPPORTED_CLAIMS"};
          throw Object.assign(Error(), {code:"UNSUPPORTED_CLAIMS"});
        }
        const cited=selected.find(c=>c.quote===parsed.answer.trim());
        const F = frames[language] ?? frames.en;
        const focusScheme = focus[0];
        const statusLine = focusScheme ? statusStep(focusScheme.result, language) : null;
        const nextLine = focusScheme ? `${F.docs} ${focusScheme.scheme.name}?` : null;
        const stepLines = [
          ...(focusScheme ? [focusScheme.scheme.name] : []),
          `1. ${cited.quote} [${cited.n}]`,
          ...(statusLine ? [`2. ${statusLine}`] : []),
          ...(nextLine ? [`${statusLine ? 3 : 2}. ${nextLine}`] : []),
        ];
        out={answer:stepLines.join("\n"),citations:[cited.n],followUp:nextLine ?? undefined,navigateTo:"dashboard"};
      }
      mark("validationMs",t);
    } catch (e) {
      // Failed, timed-out or rejected AI answers are never charged to the citizen.
      await reservation?.release();
      mode = e.code === "UNSUPPORTED_CLAIMS" ? "verified_template_after_rejection" : e.code === "PLAN_AI_LIMIT_REACHED" ? "verified_template_plan_limit" : "fallback";
      t = performance.now();
      if (advisorMode) {
        if (conversationalMode) {
          const F = frames[language] ?? frames.en;
          out = { answer: F.GREETING, citations: [], conversational: true, followUp: F.more, navigateTo: "dashboard" };
          out.templateCitations = [];
        } else {
          const fb = advisorFallbackAnswer(focus, language);
          mark("templateMs", t);
          out = { answer: fb.answer, citations: [], followUp: fb.followUp, navigateTo: fb.navigateTo };
          out.templateCitations = fb.citations;
        }
      } else {
        const tpl = await templateAnswer({ intent: sources.length ? "BENEFIT" : "ELIGIBILITY", focus, evaluations, language, schemes });
        mark("templateMs", t);
        out = { answer: tpl.answer, citations: [], followUp: tpl.followUp, navigateTo: "dashboard" };
        out.templateCitations = tpl.citations;
      }
      out.fallbackReason = e.code ?? "AI_ERROR";
    }
    let citations;
    if (out.templateCitations) citations = out.templateCitations;
    else {
      const valid = new Map(sources.map((s) => [s.n, s]));
      citations = [...new Set(out.citations)].filter((n) => valid.has(n)).map((n) => ({ n, url: valid.get(n).url, quote: valid.get(n).quote }));
    }
    timings.totalMs = Math.round(performance.now() - t0);
    return {
      ...base,
      answer: out.answer,
      citations,
      grounded: citations.length > 0 || Boolean(out.conversational),
      groundingNote: citations.length || out.conversational ? null : "This reply does not cite an official source. Verify on the official website before acting.",
      followUp: out.followUp,
      navigateTo: out.navigateTo && out.navigateTo !== "none" ? { route: out.navigateTo, description: ROUTES[out.navigateTo] } : null,
      askField: out.askField && FIELDS[out.askField] ? { field: out.askField, question: FIELDS[out.askField].question } : null,
      mode,
      ...(mode !== "ai" ? { fallbackReason: out.fallbackReason, note: mode === "fallback" ? "AI assistant unavailable — showing verified results directly." : mode === "verified_template_plan_limit" ? "You have used today's AI explanations. Verified answers stay free and unlimited; the limit resets at midnight IST." : "The AI reply contained claims not found in official sources, so a verified answer is shown instead.", ...(rejected ? { rejected } : {}) } : {}),
      ...(reservation ? { quota: quotaView(reservation, mode === "ai" && !wasCached) } : {}),
      timings,
    };
  }

  async function tour(language = "en") {
    const texts = TOUR_STEPS.map((s) => s.text);
    const t = await translator.translate(texts, language);
    return { language, translated: t.translated, provider: t.provider, steps: TOUR_STEPS.map((s, i) => ({ ...s, text: t.texts[i], route: s.target, routeDescription: ROUTES[s.target] })) };
  }

  return { chat, tour, attachCatalog: (c) => { catalog = c; }, attachEnrichment: (e) => { enrichment = e; } };
}

/** Quota as the citizen should see it after any release (uncharged requests do not count). */
const quotaView = (r, charged) => {
  // Exact half-credit units; reservations without units (legacy/fakes) count one whole credit.
  const units = r.units ?? 2;
  const usedUnits = r.usedUnits ?? (!r.ok ? r.limit : r.used) * 2;
  const finalUnits = !r.ok ? usedUnits : charged ? usedUnits : usedUnits - units;
  const limitUnits = r.limitUnits ?? r.limit * 2;
  return { used: finalUnits / 2, limit: r.limit, remaining: Math.max(0, limitUnits - finalUnits) / 2, resetsAt: r.resetsAt, charged, cost: charged ? units / 2 : 0, planId: r.planId };
};

const navFor = (intent) => ({ DOCUMENTS: { route: "documents", description: ROUTES.documents }, COMPATIBILITY: { route: "compatibility", description: ROUTES.compatibility }, ELIGIBILITY: { route: "dashboard", description: ROUTES.dashboard }, HOW_TO_APPLY: { route: "applications", description: ROUTES.applications } })[intent] ?? null;
