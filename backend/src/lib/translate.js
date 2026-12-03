// Modular translation layer. Providers implement { name, available(), translate(texts, lang) }.
// Gemini is the active provider; the BHASHINI adapter is a ready slot that reports itself
// unavailable until credentials are configured, so blank credentials never cause errors.
import { z } from "zod";
import { cacheKey } from "./ai.js";

export const LANGUAGE_NAMES = {
  en: "English", hi: "Hindi", bn: "Bengali", ta: "Tamil", te: "Telugu", mr: "Marathi",
  gu: "Gujarati", kn: "Kannada", ml: "Malayalam", pa: "Punjabi", or: "Odia", as: "Assamese", ur: "Urdu",
};

export function geminiProvider(ai) {
  return {
    name: "gemini",
    available: () => ai.enabled(),
    /** Only pass NON-PERSONAL text when `shared` caching is on. */
    async translate(texts, lang, { shared = true } = {}) {
      const { output } = await ai.generate({
        system:
          "You translate short user-interface and government-scheme texts for Indian citizens. Use simple, everyday words a person with basic literacy understands. Keep numbers, ₹ amounts, URLs, scheme names and placeholders like {name} unchanged. Return exactly one translation per input, same order.",
        prompt: `Target language: ${LANGUAGE_NAMES[lang] ?? lang}\nTexts (JSON array):\n${JSON.stringify(texts)}`,
        responseSchema: { type: "OBJECT", properties: { translations: { type: "ARRAY", items: { type: "STRING" } } }, required: ["translations"] },
        validate: z.object({ translations: z.array(z.string()).length(texts.length) }),
        cache: shared ? cacheKey("translate:v1", lang, texts) : undefined,
      });
      return output.translations;
    },
  };
}

export function bhashiniProvider(config) {
  const configured = Boolean(config.BHASHINI_USER_ID && config.BHASHINI_API_KEY);
  return {
    name: "bhashini",
    available: () => configured,
    async translate() {
      // Integration point: call the ULCA pipeline API with BHASHINI_USER_ID / BHASHINI_API_KEY.
      // Kept unimplemented deliberately until credentials are issued.
      const e = new Error("BHASHINI is not configured");
      e.code = "NOT_CONFIGURED";
      throw e;
    },
  };
}

/** Translator with provider preference + graceful fallback to the original English text. */
export function makeTranslator(config, ai) {
  const providers = [bhashiniProvider(config), geminiProvider(ai)];
  return {
    providers: () => providers.map((p) => ({ name: p.name, available: p.available() })),
    async translate(texts, lang, opts = {}) {
      if (!texts.length || lang === "en") return { texts, provider: "none", translated: lang === "en" };
      if (!config.SUPPORTED_LANGUAGES.includes(lang)) return { texts, provider: "none", translated: false, reason: "UNSUPPORTED_LANGUAGE" };
      for (const p of providers) {
        if (!p.available()) continue;
        try {
          return { texts: await p.translate(texts, lang, opts), provider: p.name, translated: true };
        } catch {
          /* try next provider */
        }
      }
      return { texts, provider: "none", translated: false, reason: "TRANSLATION_UNAVAILABLE" };
    },
  };
}
