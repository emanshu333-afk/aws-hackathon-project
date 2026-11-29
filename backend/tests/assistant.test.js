import { describe, it, expect, vi } from "vitest";
import { makeAssistant } from "../src/services/assistant.js";
import { SCHEMES } from "../src/data/schemes.js";
const schemes = SCHEMES.filter((s) => s.reviewStatus === "APPROVED").map(
  (s) => ({ ...s, version: { ...s, assurance: { completeness: "COMPLETE" } } }),
);
describe("local assistant routes", () => {
  it.each([
    ["en", "How do I apply for PMSBY?", "HOW_TO_APPLY"],
    ["hi", "उज्ज्वला के लिए दस्तावेज़", "DOCUMENTS"],
    ["pa", "ਉੱਜਵਲਾ ਲਈ ਦਸਤਾਵੇਜ਼", "DOCUMENTS"],
    ["en", "How do I obtain a missing document for Ujjwala?", "GET_DOCUMENT"],
    ["en", "What benefit does PMSBY provide?", "BENEFIT"],
    ["en", "Is PMSBY currently open?", "DEADLINE"],
    ["en", "Why does PMSBY need additional information?", "ELIGIBILITY"],
    ["en", "How do I use Fairshare?", "HELP"],
    ["en", "Which schemes suit my housing goal?", "GOAL"],
    ["en", "PMSBY and PMJJBY together?", "COMPATIBILITY"],
    ["en", "Suggest a movie", "HELP"],
  ])("%s %s", async (language, message, intent) => {
    const generate = vi.fn(),
      translate = vi.fn();
    const answer = await makeAssistant({
      ai: { generate },
      translator: { translate },
      store: { activeSchemes: async () => schemes },
    }).chat({ message, language });
    expect(answer.intent).toBe(intent);
    expect(answer.answer).not.toContain("\0");
    expect(answer.answer).not.toContain("undefined");
    expect(generate).not.toHaveBeenCalled();
    expect(translate).not.toHaveBeenCalled();
  });
});
describe("everyday phrasing, Hinglish and typos", () => {
  const ask = (message, language = "en", profile) =>
    makeAssistant({
      ai: { generate: vi.fn() },
      translator: { translate: vi.fn() },
      store: { activeSchemes: async () => schemes },
    }).chat({ message, language, profile });

  it.each([
    ["Ujjwala me kitna milta hai?", "BENEFIT", "pmuy"],
    ["Mudra loan kaise milega", "HOW_TO_APPLY", "pmmy"],
    ["ujwala ke kagaz", "DOCUMENTS", "pmuy"],
    ["How do I apply for Vishwakrma?", "HOW_TO_APPLY", "pm_vishwakarma"],
    ["Vidhwa pension kab tak milegi", "DEADLINE", "ignwps"],
  ])("%s", async (message, intent, schemeId) => {
    const answer = await ask(message);
    expect(answer.intent).toBe(intent);
    expect(answer.schemesDiscussed.map((s) => s.id)).toContain(schemeId);
  });

  it("does not let fuzzy matching turn short codes into false matches", async () => {
    const answer = await ask("How do I apply for APX?");
    expect(answer.schemesDiscussed).toEqual([]);
  });

  it("says plainly when a question is off topic", async () => {
    const answer = await ask("Suggest a movie");
    expect(answer.answer).toContain("I can only help with government schemes.");
  });

  it("ends a how-to-apply answer with one useful follow-up question", async () => {
    const answer = await ask("How do I apply for Ujjwala?");
    expect(answer.answer).toContain("Which documents do I need for Pradhan Mantri Ujjwala Yojana?");
  });
});

it("bounds a stalled custom provider and falls back with official evidence", async () => {
  vi.useFakeTimers();
  try {
    const chat = makeAssistant({
      store: { activeSchemes: async () => schemes },
      ai: { generate: () => new Promise(() => {}) },
    }).chat({ message: "Explain PMSBY" });
    await vi.advanceTimersByTimeAsync(3501);
    expect(await chat).toMatchObject({
      mode: "fallback",
      fallbackReason: "TIMEOUT",
      grounded: true,
      citations: expect.arrayContaining([expect.objectContaining({quote: expect.any(String)})]),
    });
  } finally {
    vi.useRealTimers();
  }
});
it("offers Gemini only the complete public benefit passages as answer choices", async () => {
  const benefit = schemes.find(s=>s.id==="pmsby").version.benefits[0];
  const generate = vi.fn(async ({responseSchema}) => {
    expect(responseSchema.properties.answer.enum).toContain(benefit.citation.quote);
    return {output:{answer:benefit.citation.quote,citations:[1]},model:"fixture"};
  });
  const result = await makeAssistant({ai:{generate},store:{activeSchemes:async()=>schemes}}).chat({message:"Explain PMSBY"});
  expect(result).toMatchObject({mode:"ai",grounded:true});
  expect(generate).toHaveBeenCalledOnce();
});
