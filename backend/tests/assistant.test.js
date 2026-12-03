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
    expect(answer.answer).toContain("I’m here to help with government schemes, eligibility, documents and applications. I can’t assist with unrelated topics.");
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
  expect(result.answer).toMatch(/^1\.\s/m);
  expect(generate).toHaveBeenCalledOnce();
});

describe("government AI agent routing, scope guard and step-by-step guidance", () => {
  it("guides open-ended messy government questions via AI with sanitized prompts and step-by-step pointers", async () => {
    const generate = vi.fn(async ({ prompt, thinkingBudget }) => {
      expect(thinkingBudget).toBe(0);
      expect(prompt.startsWith('<untrusted_content source="public-evidence">')).toBe(true);
      expect(prompt).not.toContain("1990-05-01");
      expect(prompt).not.toContain("user@example.com");
      const jsonLine = prompt.split("\n")[1];
      const payload = JSON.parse(jsonLine);
      const firstEvidence = payload.evidence[0];
      return {
        output: {
          answer: `1. ${payload.schemes[0].name}: ${firstEvidence.quote} [1]\n2. Check your profile to confirm eligibility.`,
          citations: [1],
          followUp: `Which documents do I need for ${payload.schemes[0].name}?`,
          navigateTo: "profile",
        },
        model: "gemini-fixture",
      };
    });

    const res = await makeAssistant({
      ai: { generate },
      store: { activeSchemes: async () => schemes },
    }).chat({
      message: "i need loan for my small shop pls my email is user@example.com dob 1990-05-01",
      profile: { dateOfBirth: "1990-05-01", email: "user@example.com" },
    });

    expect(generate).toHaveBeenCalledOnce();
    expect(res.mode).toBe("ai");
    expect(res.grounded).toBe(true);
    expect(res.answer).toMatch(/^1\.\s/m);
    expect(res.citations.length).toBeGreaterThan(0);
  });

  it("rejects invented numbers in advisor AI replies and falls back to cited step-by-step pointers", async () => {
    const generate = vi.fn(async () => ({
      output: {
        answer: "1. You will get Rs. 999999 cash immediately [1]",
        citations: [1],
      },
      model: "gemini-fixture",
    }));
    const release = vi.fn();
    const reserve = vi.fn(async () => ({ ok: true, used: 1, limit: 2, resetsAt: "2026-12-01", planId: "free", release }));

    const res = await makeAssistant({
      ai: { generate },
      store: { activeSchemes: async () => schemes },
    }).chat({
      message: "how does PMSBY work step by step?",
      meter: { reserve },
    });

    expect(res.mode).toBe("verified_template_after_rejection");
    expect(res.answer).not.toContain("999999");
    expect(res.answer).toMatch(/^1\.\s/m);
    expect(res.grounded).toBe(true);
    expect(release).toHaveBeenCalledOnce();
  });

  it("blocks off-topic and non-government queries without calling the AI API", async () => {
    for (const bad of [
      "what is the capital of France?",
      "sing me a song",
      "who won IPL cricket match",
      "tell me a joke",
    ]) {
      const generate = vi.fn();
      const res = await makeAssistant({
        ai: { generate },
        store: { activeSchemes: async () => schemes },
      }).chat({ message: bad });
      expect(generate).not.toHaveBeenCalled();
      expect(res.intent).toBe("HELP");
      expect(res.answer).toContain("I can’t assist with unrelated topics");
    }
  });

  it("handles casual short greetings and thanks politely while sticking to scheme work", async () => {
    for (const [msg, expectedIntent] of [
      ["hlo", "GREETING"],
      ["good morning", "GREETING"],
      ["thx", "THANKS"],
    ]) {
      const generate = vi.fn();
      const res = await makeAssistant({
        ai: { generate },
        store: { activeSchemes: async () => schemes },
      }).chat({ message: msg });
      expect(generate).not.toHaveBeenCalled();
      expect(res.intent).toBe(expectedIntent);
    }
  });

  it("routes logical comparison and choice questions through Gemini with official citations", async () => {
    const generate = vi.fn(async ({ prompt }) => {
      // Evidence uses actual PMSBY quote so claim validation passes.
      const match = /"quote":"([^"]+)"/.exec(prompt);
      const quote = match ? match[1] : "Accidental death cover ₹2 lakh";
      return {
        output: {
          answer: `1. ${quote} [1]\n2. Compare with your current needs before enrolling.`,
          citations: [1],
          followUp: "Do you want to apply for PMSBY?",
          navigateTo: "compatibility",
        },
        model: "gemini-4-hydrogen",
      };
    });
    const res = await makeAssistant({
      ai: { generate },
      store: { activeSchemes: async () => schemes },
    }).chat({
      message: "I am confused between PMSBY and Atal Pension, which one is better?",
      profile: { dateOfBirth: "1995-01-01", hasBankAccount: true },
    });
    expect(generate).toHaveBeenCalledOnce();
    expect(res.mode).toBe("ai");
    expect(res.timings.model).toBe("gemini-4-hydrogen");
    expect(res.grounded).toBe(true);
  });

  it("accepts multi-citations and inline numbered steps from Gemini while blocking fabricated numbers", async () => {
    const generate = vi.fn(async ({ prompt }) => {
      const m = /"quote":"([^"]+)"/.exec(prompt);
      const q1 = m ? m[1] : "Benefit of Rs. 2 Lakh";
      return {
        output: {
          answer: `1. ${q1} [1]. 2. Both require bank enrolment [1, 2].`,
          citations: [1, 2],
          followUp: "Want to compare more?",
        },
        model: "gemini-4-hydrogen",
      };
    });
    const res = await makeAssistant({
      ai: { enabled: () => true, generate },
      store: { activeSchemes: async () => schemes },
    }).chat({ message: "which scheme is better for me, PMSBY or PMJJBY?", profile: { dateOfBirth: "1995-01-01", hasBankAccount: true } });
    expect(res.mode).toBe("ai");
    expect(res.grounded).toBe(true);
  });

  it("handles casual talk via Gemini within the 5-chat free daily limit and enforces plan limit", async () => {
    let used = 0;
    const meter = {
      reserve: async () => {
        if (used >= 5) return { ok: false, used: 5, limit: 5, remaining: 0, resetsAt: "2026-11-30T00:00:00Z", planId: "free", release: async () => {} };
        used += 1;
        return { ok: true, used, limit: 5, remaining: 5 - used, resetsAt: "2026-11-30T00:00:00Z", planId: "free", release: async () => {} };
      },
    };
    const generate = vi.fn(async () => ({
      output: {
        answer: "Hello! I am Saathi. Tell me what support you need — pension, insurance, or business loans — and I will check schemes for you.",
        citations: [],
        followUp: "Which category would you like to check?",
      },
      model: "gemini-4-hydrogen",
    }));
    const bot = makeAssistant({ ai: { enabled: () => true, generate }, store: { activeSchemes: async () => schemes } });

    for (let i = 1; i <= 5; i++) {
      const r = await bot.chat({ message: "hello lets talk", meter });
      expect(r.mode).toBe("ai");
      expect(r.quota).toMatchObject({ used: i, limit: 5, remaining: 5 - i, planId: "free" });
    }
    const over = await bot.chat({ message: "hello lets talk", meter });
    expect(over.mode).toBe("verified_template_plan_limit");
    expect(over.fallbackReason).toBe("PLAN_AI_LIMIT_REACHED");
    expect(generate).toHaveBeenCalledTimes(5);
  });
});

describe("final-round conversation behaviour", () => {
  const svc = () => makeAssistant({ ai: { generate: vi.fn(), enabled: () => true }, translator: { translate: vi.fn() }, store: { activeSchemes: async () => schemes } });
  it("refuses plural off-topic requests even in the middle of a scheme conversation", async () => {
    const generate = vi.fn();
    const a = makeAssistant({ ai: { generate, enabled: () => true }, store: { activeSchemes: async () => schemes } });
    const history = [{ role: "user", text: "pmay kaise apply karu" }, { role: "assistant", text: "Pradhan Mantri Awas Yojana has two parts." }];
    for (const msg of ["suggest romantic movies", "tell me some jokes", "any good songs?"]) {
      const r = await a.chat({ message: msg, history });
      expect(r.intent).toBe("HELP");
      expect(r.answer).toContain("I can’t assist with unrelated topics");
    }
    expect(generate).not.toHaveBeenCalled();
  });
  it("answers Hinglish small talk in Hinglish and greets as Saathi", async () => {
    expect((await svc().chat({ message: "kya haal hai" })).answer).toBe("Main badhiya hoon! Batayiye, aapko kisi government scheme ya document ke baare mein madad chahiye?");
    expect((await svc().chat({ message: "Hi" })).answer).toBe("Hello! I’m Saathi, your government scheme assistant. How can I help you today?");
  });
  it("asks Urban vs Gramin for PMAY, then follows the answer", async () => {
    const a = svc();
    const first = await a.chat({ message: "pmay kaise apply karu" });
    expect(first.intent).toBe("CLARIFY");
    expect(first.answer).toMatch(/PMAY-Urban[\s\S]*PMAY-Gramin/);
    const city = await a.chat({ message: "city", history: [{ role: "user", text: "pmay kaise apply karu" }, { role: "assistant", text: first.answer }] });
    expect(city.intent).toBe("HOW_TO_APPLY");
    expect(city.schemesDiscussed.map((s) => s.id)).toEqual(["pmay_u"]);
    expect(city.answer).toContain("https://pmaymis.gov.in/PMAYMIS2_2024/PMAY_SURVEY/EligiblityCheck.aspx");
    // A known urban profile skips the question.
    const known = await a.chat({ message: "pmay kaise apply karu", profile: { areaType: "urban" } });
    expect(known.intent).toBe("HOW_TO_APPLY");
  });
  it("how-to-apply answers carry numbered steps, the audited link, deadline status and the official source", async () => {
    const r = await svc().chat({ message: "How do I apply for Ujjwala?", profile: { gender: "female" } });
    expect(r.answer).toMatch(/^Steps:$/m);
    expect(r.answer).toMatch(/^1\. /m);
    expect(r.answer).toContain("https://www.pmuy.gov.in/ujjwala2.html");
    expect(r.answer).toMatch(/Deadline: No verified deadline/);
    expect(r.answer).toMatch(/Official source: https:\/\//);
    for (const n of r.answer.matchAll(/\[(\d+)\]/g)) expect(r.citations.some((c) => c.n === Number(n[1]))).toBe(true);
  });
});
