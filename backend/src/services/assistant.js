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
import { FIELDS } from "../engine/fields.js";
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

export const ALIASES = {
  pmsby: ["pmsby", "suraksha bima", "accident insurance"],
  pmjjby: ["pmjjby", "jeevan jyoti", "life insurance"],
  apy: ["apy", "atal pension"],
  pmjdy: ["pmjdy", "jan dhan", "bank account"],
  pmuy: ["pmuy", "ujjwala", "lpg", "gas connection", "उज्ज्वला", "ਉੱਜਵਲਾ"],
  stand_up_india: ["stand-up", "stand up india", "standup"],
  pmmy: ["mudra", "pmmy"],
  ignoaps: ["old age pension", "ignoaps", "वृद्धावस्था"],
  ignwps: ["widow pension", "ignwps", "विधवा"],
  igndps: ["disability pension", "igndps", "विकलांग", "दिव्यांग"],
  nfbs: ["family benefit", "nfbs"],
  pm_vishwakarma: ["vishwakarma", "artisan"],
  pmay_u: ["pmay", "awas", "housing", "आवास", "ਆਵਾਸ"],
  pm_svanidhi: ["svanidhi", "street vendor", "स्वनिधि"],
  pb_old_age_pension: ["punjab old age", "budhapa", "ਬੁਢਾਪਾ", "ਪੈਨਸ਼ਨ"],
  pb_widow_assistance: ["punjab widow", "ਵਿਧਵਾ"],
  pb_dependent_children: ["dependent children", "ਆਸ਼ਰਿਤ"],
  pb_disabled_assistance: ["punjab disab", "ਅਪਾਹਜ", "ਦਿਵਿਆਂਗ"],
  pb_acid_attack_assistance: ["acid", "ਤੇਜ਼ਾਬ"],
  pmmvy: ["matru vandana", "pmmvy", "maternity", "pregnan", "मातृ"],
};

export function detectSchemes(message, schemes) {
  const words=text=>text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu," ").trim();
  const m=" "+words(message)+" ";
  return schemes.filter(s=>[s.id,s.name.split(" (")[0],...(ALIASES[s.id]??[])].some(alias=>m.includes(" "+words(alias)+" "))).map(s=>s.id);
}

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

// ---------------------------------------------------------------------------
// Intents answered deterministically (no AI): faster, offline-capable and always cited.
// ---------------------------------------------------------------------------
const INTENTS = [
  ["GET_DOCUMENT", /(?:obtain|get|replace).*(?:certificate|missing document)|प्रमाण पत्र कैसे|ਸਰਟੀਫਿਕੇਟ ਕਿਵੇਂ/i],
  ["DEADLINE", /currently open|still open|applications open|खुली|ਖੁੱਲ੍ਹੀ/i],
  ["ELIGIBILITY", /additional information|more information|जानकारी चाहिए|ਹੋਰ ਜਾਣਕਾਰੀ/i],
  ["GOAL", /(?:scheme|योजना|ਸਕੀਮ).*(?:goal|education|housing|employment|लक्ष्य|ਟੀਚਾ)/i],
  ["BENEFIT", /\bbenefits?\b|लाभ|लाभांश|ਲਾਭ/i],
  ["COMPATIBILITY", /\b(together|both|combine|along with|at the same time)\b|साथ में|दोनों|ਇਕੱਠੇ|ਦੋਵੇਂ/i],
  ["DOCUMENTS", /\b(document|documents|papers?|certificate|proof)\b|दस्तावेज़|दस्तावेज|कागज|प्रमाण|ਦਸਤਾਵੇਜ਼|ਕਾਗਜ਼|ਸਰਟੀਫਿਕੇਟ/i],
  ["HOW_TO_APPLY", /\b(apply|application|register|registration|how to get|where to go)\b|आवेदन|अर्जी|पंजीकरण|ਅਰਜ਼ੀ|ਅਪਲਾਈ|ਰਜਿਸਟ੍ਰੇਸ਼ਨ/i],
  ["DEADLINE", /\b(deadline|last date|till when|until when)\b|अंतिम तिथि|आखिरी तारीख|ਆਖਰੀ ਮਿਤੀ/i],
  ["ELIGIBILITY", /\b(eligible|eligibility|qualify|can i get|am i)\b|पात्र|योग्य|मिल सकता|ਯੋਗ|ਮਿਲ ਸਕਦ/i],
  ["HELP", /\b(how (do i|to) use|help|what can you do|start)\b|मदद|कैसे इस्तेमाल|ਮਦਦ/i],
];
export function detectIntent(message) {
  for (const [name, re] of INTENTS) if (re.test(message)) return name;
  return null;
}

// Localised template frames (reviewed English; Hindi/Punjabi drafted — see onboarding note).
const T = {
  en: { guidance:"General document guidance", unknownFact:"No cited detail is available.", eligible: "You meet all the official rules we model for {s}.", partial: "All modelled rules for {s} pass, but some official conditions are not modelled — confirm them with the office.", needs: "To check {s}, please answer:", not: "You do not meet these rules for {s}:", apply: "How to apply for {s}:", docs: "Documents for {s}:", have: "you have it", missing: "missing", alt: "or", noDocs: "The official source we use does not list documents for {s}. Ask the office.", deadline: "Application window for {s}:", noDeadline: "No deadline is stated in the official sources we use for {s}; check availability with the office.", compat: "Combining {a} and {b}:", unknownCompat: "No official rule says whether these can be combined — confirm with the office.", summary: "Based on official rules you currently qualify for: {list}.", none: "No confirmed matches yet. Completing your profile may help.", help: "I can tell you which schemes you qualify for, why, which documents you need and how to apply. Try: 'How do I apply for Ujjwala?'", approval: "Final approval is decided by the government office.", pick: "Which scheme do you mean? For example: {list}." },
  hi: { guidance:"सामान्य दस्तावेज़ मार्गदर्शन", unknownFact:"स्रोत में जानकारी उपलब्ध नहीं है।", eligible: "{s} के लिए हमारे द्वारा जाँचे गए सभी सरकारी नियम आप पूरे करते हैं।", partial: "{s} के जाँचे गए सभी नियम पूरे होते हैं, लेकिन कुछ सरकारी शर्तें हम नहीं जाँच पाते — कार्यालय से पुष्टि करें।", needs: "{s} की जाँच के लिए कृपया बताएं:", not: "{s} के ये नियम आप पूरे नहीं करते:", apply: "{s} के लिए आवेदन कैसे करें:", docs: "{s} के लिए दस्तावेज़:", have: "आपके पास है", missing: "नहीं है", alt: "या", noDocs: "हमारे सरकारी स्रोत में {s} के दस्तावेज़ नहीं दिए गए हैं। कार्यालय से पूछें।", deadline: "{s} की आवेदन अवधि:", noDeadline: "हमारे सरकारी स्रोतों में {s} की कोई अंतिम तिथि नहीं दी गई है; कार्यालय से पुष्टि करें।", compat: "{a} और {b} को साथ लेना:", unknownCompat: "कोई सरकारी नियम नहीं बताता कि इन्हें साथ लिया जा सकता है या नहीं — कार्यालय से पुष्टि करें।", summary: "सरकारी नियमों के अनुसार आप अभी इनके लिए पात्र हैं: {list}।", none: "अभी कोई पुष्ट मिलान नहीं है। प्रोफ़ाइल पूरी करने से मदद मिल सकती है।", help: "मैं बता सकता हूँ कि आप किन योजनाओं के पात्र हैं, क्यों, कौन से दस्तावेज़ चाहिए और आवेदन कैसे करें। पूछें: 'उज्ज्वला के लिए आवेदन कैसे करें?'", approval: "अंतिम मंज़ूरी सरकारी कार्यालय देता है।", pick: "आप किस योजना के बारे में पूछ रहे हैं? जैसे: {list}।" },
  pa: { guidance:"ਆਮ ਦਸਤਾਵੇਜ਼ ਸੇਧ", unknownFact:"ਸਰੋਤ ਵਿੱਚ ਜਾਣਕਾਰੀ ਉਪਲਬਧ ਨਹੀਂ ਹੈ।", eligible: "{s} ਲਈ ਸਾਡੇ ਵੱਲੋਂ ਜਾਂਚੇ ਸਾਰੇ ਸਰਕਾਰੀ ਨਿਯਮ ਤੁਸੀਂ ਪੂਰੇ ਕਰਦੇ ਹੋ।", partial: "{s} ਦੇ ਜਾਂਚੇ ਸਾਰੇ ਨਿਯਮ ਪੂਰੇ ਹੁੰਦੇ ਹਨ, ਪਰ ਕੁਝ ਸਰਕਾਰੀ ਸ਼ਰਤਾਂ ਅਸੀਂ ਨਹੀਂ ਜਾਂਚਦੇ — ਦਫ਼ਤਰ ਤੋਂ ਪੁਸ਼ਟੀ ਕਰੋ।", needs: "{s} ਦੀ ਜਾਂਚ ਲਈ ਕਿਰਪਾ ਕਰਕੇ ਦੱਸੋ:", not: "{s} ਦੇ ਇਹ ਨਿਯਮ ਤੁਸੀਂ ਪੂਰੇ ਨਹੀਂ ਕਰਦੇ:", apply: "{s} ਲਈ ਅਰਜ਼ੀ ਕਿਵੇਂ ਦੇਣੀ ਹੈ:", docs: "{s} ਲਈ ਦਸਤਾਵੇਜ਼:", have: "ਤੁਹਾਡੇ ਕੋਲ ਹੈ", missing: "ਨਹੀਂ ਹੈ", alt: "ਜਾਂ", noDocs: "ਸਾਡੇ ਸਰਕਾਰੀ ਸਰੋਤ ਵਿੱਚ {s} ਦੇ ਦਸਤਾਵੇਜ਼ ਨਹੀਂ ਦਿੱਤੇ ਗਏ। ਦਫ਼ਤਰ ਤੋਂ ਪੁੱਛੋ।", deadline: "{s} ਦੀ ਅਰਜ਼ੀ ਮਿਆਦ:", noDeadline: "ਸਾਡੇ ਸਰਕਾਰੀ ਸਰੋਤਾਂ ਵਿੱਚ {s} ਦੀ ਕੋਈ ਆਖਰੀ ਮਿਤੀ ਨਹੀਂ ਦਿੱਤੀ ਗਈ; ਦਫ਼ਤਰ ਤੋਂ ਪੁਸ਼ਟੀ ਕਰੋ।", compat: "{a} ਅਤੇ {b} ਇਕੱਠੇ ਲੈਣਾ:", unknownCompat: "ਕੋਈ ਸਰਕਾਰੀ ਨਿਯਮ ਨਹੀਂ ਦੱਸਦਾ ਕਿ ਇਹ ਇਕੱਠੇ ਲਏ ਜਾ ਸਕਦੇ ਹਨ ਜਾਂ ਨਹੀਂ — ਦਫ਼ਤਰ ਤੋਂ ਪੁਸ਼ਟੀ ਕਰੋ।", summary: "ਸਰਕਾਰੀ ਨਿਯਮਾਂ ਅਨੁਸਾਰ ਤੁਸੀਂ ਹੁਣ ਇਹਨਾਂ ਲਈ ਯੋਗ ਹੋ: {list}।", none: "ਹਾਲੇ ਕੋਈ ਪੁਸ਼ਟੀ ਕੀਤਾ ਮੇਲ ਨਹੀਂ ਹੈ। ਪ੍ਰੋਫਾਈਲ ਪੂਰੀ ਕਰਨ ਨਾਲ ਮਦਦ ਮਿਲ ਸਕਦੀ ਹੈ।", help: "ਮੈਂ ਦੱਸ ਸਕਦਾ ਹਾਂ ਕਿ ਤੁਸੀਂ ਕਿਹੜੀਆਂ ਸਕੀਮਾਂ ਲਈ ਯੋਗ ਹੋ, ਕਿਉਂ, ਕਿਹੜੇ ਦਸਤਾਵੇਜ਼ ਚਾਹੀਦੇ ਹਨ ਅਤੇ ਅਰਜ਼ੀ ਕਿਵੇਂ ਦੇਣੀ ਹੈ। ਪੁੱਛੋ: 'ਉੱਜਵਲਾ ਲਈ ਅਰਜ਼ੀ ਕਿਵੇਂ ਦੇਣੀ ਹੈ?'", approval: "ਅੰਤਿਮ ਮਨਜ਼ੂਰੀ ਸਰਕਾਰੀ ਦਫ਼ਤਰ ਦਿੰਦਾ ਹੈ।", pick: "ਤੁਸੀਂ ਕਿਹੜੀ ਸਕੀਮ ਬਾਰੇ ਪੁੱਛ ਰਹੇ ਹੋ? ਜਿਵੇਂ: {list}।" },
};
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "");

// ---------------------------------------------------------------------------
// Claim validation: every number, amount, percentage, date or URL in an AI answer must occur in
// the evidence given to the model. Otherwise the AI answer is discarded.
// ---------------------------------------------------------------------------
const DIGITS = { "०": "0", "१": "1", "२": "2", "३": "3", "४": "4", "५": "5", "६": "6", "७": "7", "८": "8", "९": "9", "੦": "0", "੧": "1", "੨": "2", "੩": "3", "੪": "4", "੫": "5", "੬": "6", "੭": "7", "੮": "8", "੯": "9" };
const asciiDigits = (s) => s.replace(/[०-९੦-੯]/g, (d) => DIGITS[d]);
export function extractClaims(answer) {
  const text = asciiDigits(answer.replace(/\[\d+\]/g, " "));
  const urls = text.match(/https?:\/\/[^\s)\]]+|www\.[^\s)\]]+/gi) ?? [];
  const withoutUrls = urls.reduce((t, u) => t.replace(u, " "), text);
  const numbers = (withoutUrls.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, "").replace(/\.0+$/, "")).filter((n) => n.length);
  return { urls: urls.map((u) => u.replace(/[.,;]+$/, "").toLowerCase()), numbers: [...new Set(numbers)] };
}
export function validateClaims(answer, evidenceText) {
  const ev = asciiDigits(evidenceText).toLowerCase();
  const evNumbers = new Set((ev.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, "").replace(/\.0+$/, "")));
  const { urls, numbers } = extractClaims(answer);
  const unsupported = [
    ...numbers.filter((n) => !evNumbers.has(n)).map((n) => ({ type: "NUMBER", value: n })),
    ...urls.filter((u) => !ev.includes(u.replace(/^https?:\/\//, "").replace(/^www\./, ""))).map((u) => ({ type: "URL", value: u })),
  ];
  return { ok: unsupported.length === 0, unsupported, checked: numbers.length + urls.length };
}

export function makeAssistant({ ai, translator, store, deadlineMs=3000 }) {
  async function templateAnswer({ intent, focus, evaluations, language, schemes, message = "" }) {
    const L = T[language] ?? T.en;
    const lines = [];
    const cites = [];
    const cite = (c) => {
      if (!c?.quote) return "";
      let n = cites.findIndex((x) => x.url === c.url && x.quote === c.quote) + 1;
      if (!n) n = cites.push({ url: c.url, quote: c.quote });
      return ` [${n}]`;
    };
    // Keep the original public wording alongside localized template frames.
    if (intent === "GOAL") {
      const words = message.toLowerCase();
      const goals = [["housing",/housing|आवास|ਰਿਹਾਇਸ਼/u],["education",/education|शिक्षा|ਸਿੱਖਿਆ/u],["insurance",/insurance|बीमा|ਬੀਮਾ/u],["pension",/pension|पेंशन|ਪੈਨਸ਼ਨ/u],["employment",/employment|रोजगार|ਰੁਜ਼ਗਾਰ/u],["entrepreneurship",/business|व्यवसाय|ਕਾਰੋਬਾਰ/u]].filter(([,pattern])=>pattern.test(words)).map(([category])=>category);
      const matches = evaluations.filter(({scheme,result}) => classify(scheme,result)==="ELIGIBLE_CONFIRMED" && scheme.categories.some(c=>words.includes(c.toLowerCase()) || goals.includes(c.toLowerCase())));
      lines.push(matches.length ? fill(L.summary,{list:matches.map(e=>e.scheme.name).join(", ")}) : L.none);
    } else if (intent === "HELP" || (!focus.length && intent !== "ELIGIBILITY")) {
      if (intent === "HELP") lines.push(L.help);
      else lines.push(fill(L.pick, { list: schemes.slice(0, 4).map((s) => s.name.replace(/\s*\(.*\)$/, "")).join(", ") }));
    } else if (!focus.length) {
      const el = evaluations.filter((e) => classify(e.scheme,e.result) === "ELIGIBLE_CONFIRMED").map((e) => e.scheme.name);
      lines.push(el.length ? fill(L.summary, { list: el.join(", ") }) : L.none);
    } else if (intent === "COMPATIBILITY" && focus.length >= 2) {
      const [a, b] = focus;
      const entries = [...(a.scheme.version.compatibility ?? []).filter((c) => c.with === b.scheme.id), ...(b.scheme.version.compatibility ?? []).filter((c) => c.with === a.scheme.id)];
      lines.push(fill(L.compat, { a: a.scheme.name, b: b.scheme.name }));
      if (entries.some(e=>e.citation?.quote)) for (const e of entries.filter(e=>e.citation?.quote)) lines.push(`- ${e.type}: ${e.citation.quote}${cite(e.citation)}`);
      else lines.push(`- UNKNOWN: ${L.unknownCompat}`);
    } else {
      for (const { scheme, result } of focus) {
        const s = scheme.name;
        if (intent === "BENEFIT") {
          const benefits=scheme.version.benefits.filter(b=>b.citation?.quote);
          lines.push(s, ...benefits.map(b=>b.citation.quote+cite(b.citation)));
          if (!benefits.length) lines.push(L.unknownFact);
        } else if (intent === "HOW_TO_APPLY") {
          lines.push(fill(L.apply, { s }));
          scheme.version.procedure.filter(p=>p.citation?.quote).forEach((p, i) => lines.push(`${i + 1}. ${p.citation.quote}${cite(p.citation)}`));
          if (!scheme.version.procedure.some(p=>p.citation?.quote)) lines.push(`- ${scheme.applicationUrl ?? scheme.sourceUrl}`);
        } else if (intent === "DOCUMENTS" || intent === "GET_DOCUMENT") {
          lines.push(fill(L.docs, { s }));
          if (!result.documentReadiness.items.length) lines.push(fill(L.noDocs, { s }));
          for (const d of result.documentReadiness.items) {
            if (intent === "GET_DOCUMENT" && d.status !== "AVAILABLE") lines.push(L.guidance, ...(DOCUMENTS[d.docType]?.howToGet ?? []));
            const names = [d.docType, ...(d.alternatives ?? [])].map((x) => DOCUMENTS[x]?.name ?? x);
            lines.push(`- ${names.join(` ${L.alt} `)} — ${d.status === "AVAILABLE" ? L.have : L.missing}${d.citation ? cite(d.citation) : " ("+L.guidance+")"}`);
          }
        } else if (intent === "DEADLINE") {
          const w = scheme.version.assurance?.applicationWindow;
          if (w?.until) lines.push(`${fill(L.deadline, { s })} ${w.until}${cite(w.citation)}`);
          else lines.push(fill(L.noDeadline, { s }));
        } else {
          if (result.status === ELIGIBLE) { lines.push(fill(result.assurance.completeness === "PARTIAL" ? L.partial : L.eligible, { s })); for (const l of result.rules.filter(l=>l.citation && !l.negated && l.result==="PASS")) lines.push(`- ${l.label}${cite(l.citation)}`); }
          else if (result.status === NEEDS_INFO) {
            lines.push(fill(L.needs, { s }));
            result.missingInformation.forEach((q) => lines.push(`- ${q.question}`));
          } else {
            lines.push(fill(L.not, { s }));
            result.failed.forEach((l) => lines.push(`- ${l.label}${cite(l.citation)}`));
          }
        }
      }
    }
    lines.push(L.approval);
    return { answer: lines.join("\n"), citations: cites.map((c, i) => ({ n: i + 1, ...c })), schemeTextTranslated: language === "en" };
  }

  /**
   * @param meter optional { reserve(): Promise<reservation> } — plan quota for generative calls only.
   * @param actorId optional user id for cost accounting (never sent to the provider).
   */
  async function chat({ message, language = "en", profile, history = [], now = new Date(), meter = null, actorId = null }) {
    const t0 = performance.now();
    const timings = {};
    const mark = (k, since) => (timings[k] = Math.round(performance.now() - since));
    let t = performance.now();
    const schemes = await store.activeSchemes();
    mark("schemesMs", t);
    t = performance.now();
    const evaluations = evaluateAll(schemes, profile ?? {}, { now });
    const directIds=detectSchemes(message,schemes);
    const focusIds = directIds.length || !detectIntent(message) ? directIds : detectSchemes(history.slice(-2).map(h=>h.text).join(" "),schemes);
    const focus = evaluations.filter((e) => focusIds.includes(e.scheme.id));
    const intent = detectIntent(message) ?? (focus.length && /explain|overview|tell me about|जानकारी|ਬਾਰੇ/i.test(message) ? null : "HELP");
    mark("evaluationMs", t);
    const base = { schemesDiscussed: focus.map((e) => ({ id: e.scheme.id, status: e.result.status })), intent, language, translationReview: language === "en" ? "ORIGINAL" : "DRAFT_FRAME_ORIGINAL_EVIDENCE" };

    // 1. Deterministic, cited answer for recognised intents (no generative AI involved).
    if (intent) {
      t = performance.now();
      const out = await templateAnswer({ intent, focus, evaluations, language, schemes, message });
      mark("templateMs", t);
      timings.totalMs = Math.round(performance.now() - t0);
      return { ...base, answer: out.answer, citations: out.citations, grounded: out.citations.length > 0 || intent === "HELP", groundingNote: null, navigateTo: navFor(intent), askField: null, mode: "verified_template", schemeTextTranslated: out.schemeTextTranslated, timings };
    }

    // 2. Open questions: AI explains strictly from evidence; claims are validated.
    t = performance.now();
    const sources = focus.flatMap(({scheme})=>scheme.version.benefits.filter(b=>b.citation?.quote).map(b=>b.citation)).map((c,i)=>({...c,n:i+1}));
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
      const prompt = untrusted(JSON.stringify(sources), "public-evidence");
      let timer;
      const timeout = new Promise((_, reject)=>{ timer=setTimeout(()=>reject(Object.assign(Error(),{code:"TIMEOUT"})),deadlineMs+500); });
      const {output, model, cached} = await Promise.race([timeout, ai.generate({
        system: SYSTEM, prompt, cache: cacheKey("public-overview-v3",sources,language),
        responseSchema:{type:"OBJECT",properties:{answer:{type:"STRING",enum:[...new Set(sources.map(c=>c.quote))]},citations:{type:"ARRAY",items:{type:"INTEGER"}}},required:["answer","citations"]},
        validate:answerValidator, timeoutMs:deadlineMs, feature: "assistant", actorId,
      })]).finally(()=>clearTimeout(timer));
      mark("modelMs", t);
      timings.model = model;
      // A cache hit has no upstream cost, so it is not charged to the citizen's quota.
      if (cached) {
        wasCached = true;
        await reservation?.release();
      }
      t = performance.now();
      const parsed=answerValidator.parse(output);
      const selected=sources.filter(c=>parsed.citations.includes(c.n));
      // Only complete, unmodified public passages may leave this branch, even with a custom adapter.
      if (!selected.length || !selected.some(c=>c.quote===parsed.answer.trim())) {
        rejected={reason:"UNSUPPORTED_CLAIMS"};
        throw Object.assign(Error(), {code:"UNSUPPORTED_CLAIMS"});
      }
      const cited=selected.find(c=>c.quote===parsed.answer.trim());
      out={answer:cited.quote+" ["+cited.n+"]",citations:[cited.n],navigateTo:"dashboard"};
      mark("validationMs",t);
    } catch (e) {
      // Failed, timed-out or rejected AI answers are never charged to the citizen.
      await reservation?.release();
      mode = e.code === "UNSUPPORTED_CLAIMS" ? "verified_template_after_rejection" : e.code === "PLAN_AI_LIMIT_REACHED" ? "verified_template_plan_limit" : "fallback";
      t = performance.now();
      const tpl = await templateAnswer({ intent: sources.length ? "BENEFIT" : "ELIGIBILITY", focus, evaluations, language, schemes });
      mark("templateMs", t);
      out = { answer: tpl.answer, citations: [], navigateTo: "dashboard" };
      out.templateCitations = tpl.citations;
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
      grounded: citations.length > 0,
      groundingNote: citations.length ? null : "This reply does not cite an official source. Verify on the official website before acting.",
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

  return { chat, tour };
}

/** Quota as the citizen should see it after any release (uncharged requests do not count). */
const quotaView = (r, charged) => {
  const used = !r.ok ? r.limit : charged ? r.used : r.used - 1;
  return { used, limit: r.limit, remaining: Math.max(0, r.limit - used), resetsAt: r.resetsAt, charged, planId: r.planId };
};

const navFor = (intent) => ({ DOCUMENTS: { route: "documents", description: ROUTES.documents }, COMPATIBILITY: { route: "compatibility", description: ROUTES.compatibility }, ELIGIBILITY: { route: "dashboard", description: ROUTES.dashboard }, HOW_TO_APPLY: { route: "applications", description: ROUTES.applications } })[intent] ?? null;
