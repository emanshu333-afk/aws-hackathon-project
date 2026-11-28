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
