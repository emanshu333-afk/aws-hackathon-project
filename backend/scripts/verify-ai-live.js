// Live verification of the AI providers (Gemini primary, Groq secondary) and of failover.
// Prints only model names, outcomes, latencies and sanitized error codes — never keys, prompts
// or citizen data. Uses public scheme evidence only (no profile).
//   node --env-file=.env scripts/verify-ai-live.js
import { writeFileSync } from "node:fs";
import { settings } from "../src/config.js";
import { makeAi } from "../src/lib/ai.js";
import { makeAssistant } from "../src/services/assistant.js";
import { SCHEMES } from "../src/data/schemes.js";

const base = settings();
const out = { at: new Date().toISOString(), checks: [] };
const record = (name, data) => { out.checks.push({ name, ...data }); console.log(JSON.stringify({ name, ...data })); };

async function modelAvailable(kind, model) {
  const t0 = performance.now();
  try {
    const res = kind === "gemini"
      ? await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}`, { headers: { "x-goog-api-key": base.GEMINI_API_KEY }, signal: AbortSignal.timeout(15000) })
      : await fetch(`https://api.groq.com/openai/v1/models/${model.split("/").map(encodeURIComponent).join("/")}`, { headers: { authorization: `Bearer ${base.GROQ_API_KEY}` }, signal: AbortSignal.timeout(15000) });
    const json = await res.json().catch(() => ({}));
    return { httpStatus: res.status, available: res.ok, reportedId: json.name ?? json.id ?? null, latencyMs: Math.round(performance.now() - t0) };
  } catch (e) {
    return { available: false, error: e.name, latencyMs: Math.round(performance.now() - t0) };
  }
}

const schemes = SCHEMES.filter((s) => s.reviewStatus === "APPROVED").map((s) => ({ ...s, version: s }));
const assistantWith = (cfg) => {
  const ai = makeAi(cfg);
  return { ai, assistant: makeAssistant({ ai, deadlineMs: cfg.CHAT_DEADLINE_MS, store: { activeSchemes: async () => schemes } }) };
};
async function ask(label, cfg, message) {
  const { ai, assistant } = assistantWith(cfg);
  const t0 = performance.now();
  const r = await assistant.chat({ message, language: "en", profile: {} });
  const stats = ai.stats();
  record(label, { mode: r.mode, model: r.timings?.model ?? null, grounded: r.grounded, citations: r.citations.length, fallbackReason: r.fallbackReason ?? null, providerCalls: stats.calls, failures: stats.failures, lastError: stats.lastError, latencyMs: Math.round(performance.now() - t0), modelMs: r.timings?.modelMs ?? null, answerPreview: r.answer.slice(0, 160) });
  return r;
}

record("gemini-model-available", { model: base.GEMINI_CHAT_MODEL, ...(await modelAvailable("gemini", base.GEMINI_CHAT_MODEL)) });
if (base.GEMINI_MODEL !== base.GEMINI_CHAT_MODEL) record("gemini-model-available", { model: base.GEMINI_MODEL, ...(await modelAvailable("gemini", base.GEMINI_MODEL)) });
for (const m of base.GEMINI_FALLBACK_MODELS) record("gemini-fallback-model-available", { model: m, ...(await modelAvailable("gemini", m)) });
record("groq-model-available", { model: base.GROQ_MODEL, ...(await modelAvailable("groq", base.GROQ_MODEL)) });

// 1. Gemini primary (default chain).
await ask("live-gemini-primary", { ...base, AI_DAILY_REQUEST_BUDGET: 50 }, "PMSBY or PMJJBY, which one is better for a 30 year old?");
// 1b. Genuine Gemini answer through the same pipeline on a Gemini model with available quota
//     (Groq withheld so a Gemini failure cannot be masked by failover).
for (const m of base.GEMINI_FALLBACK_MODELS.slice().reverse()) {
  const r = await ask(`live-gemini-direct:${m}`, { ...base, GEMINI_CHAT_MODEL: m, GEMINI_MODEL: m, GEMINI_FALLBACK_MODELS: [], GROQ_API_KEY: undefined, AI_DAILY_REQUEST_BUDGET: 50 }, "Compare PMSBY and PMJJBY for me");
  if (r.mode === "ai" || r.mode === "verified_template_after_rejection") break;
}
// 2. Groq alone (Gemini key withheld from this client instance only).
await ask("live-groq-only", { ...base, GEMINI_API_KEY: undefined, AI_DAILY_REQUEST_BUDGET: 50 }, "Compare Atal Pension Yojana and PMJDY for me");
// 3. Failover: Gemini asked for a model that does not exist (provider returns an error) -> Groq.
await ask("live-failover-gemini-to-groq", { ...base, GEMINI_CHAT_MODEL: "gemini-model-that-does-not-exist", GEMINI_MODEL: "gemini-model-that-does-not-exist", GEMINI_FALLBACK_MODELS: [], AI_DAILY_REQUEST_BUDGET: 50 }, "Which is better for a street vendor, PM SVANidhi or Mudra?");
// 4. Both providers fail -> deterministic verified fallback (no invented content).
await ask("deterministic-fallback-both-fail", { ...base, GEMINI_CHAT_MODEL: "gemini-model-that-does-not-exist", GEMINI_MODEL: "gemini-model-that-does-not-exist", GEMINI_FALLBACK_MODELS: [], GROQ_MODEL: "model-that-does-not-exist", AI_DAILY_REQUEST_BUDGET: 50 }, "PMSBY or PMJJBY, which one should I choose?");

writeFileSync(new URL("../../AI_LIVE_VERIFICATION.json", import.meta.url), JSON.stringify(out, null, 2));
