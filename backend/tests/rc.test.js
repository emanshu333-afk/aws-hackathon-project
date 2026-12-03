import { it, expect } from "vitest";
import {
  documentValidity,
  effectiveDocuments,
  renewalSteps,
} from "../src/engine/document-validity.js";
import { profileClarifications } from "../src/engine/fields.js";
import { evaluateScheme } from "../src/engine/eligibility.js";
import { pathfinder } from "../src/engine/pathfinder.js";
import { classify } from "../src/engine/insights.js";
import { analyzeMessage } from "../src/engine/scam-check.js";
import { makeAi, untrusted } from "../src/lib/ai.js";
const citation = {
  url: "https://fixture.invalid/",
  quote: "Synthetic application window closes on 2026-11-28.",
};
const version = {
  rules: {
    all: [
      {
        id: "inc",
        field: "annualFamilyIncome",
        op: "lte",
        value: 200,
        label: "Fixture",
        citation,
      },
    ],
  },
  documents: [{ docType: "income_certificate", required: true }],
  benefits: [],
  procedure: [],
  assurance: {
    completeness: "COMPLETE",
    applicationWindow: { status: "OPEN", until: "2026-11-28", citation },
  },
};
const scheme = { id: "lab_deadline", name: "Lab Grant", version };
const now = new Date("2026-11-28T00:00:00Z");
it("retains raw answers but clarifies contradictory fields at evaluation time", () => {
  const p = { annualFamilyIncome: 100, annualPersonalIncome: 101 };
  expect(evaluateScheme(scheme, version, p, { now }).status).toBe(
    "NEEDS_MORE_INFORMATION",
  );
  expect(profileClarifications(p)[0].fields).toHaveLength(2);
  expect(p.annualFamilyIncome).toBe(100);
  for (const income of [0, 100, undefined])
    expect(
      profileClarifications({ ...p, annualPersonalIncome: income }),
    ).toEqual([]);
  expect(
    profileClarifications({
      hasDisability: false,
      disabilityPercent: 10,
      breadwinnerDied: false,
      breadwinnerAgeAtDeath: 60,
    }),
  ).toHaveLength(2);
});
it("closes the opportunity the day after its deadline while preserving policy eligibility", () => {
  const p = { annualFamilyIncome: 100 };
  expect(
    evaluateScheme(scheme, version, p, { now }).application.windowOpen,
  ).toBe(true);
  const later = new Date("2026-11-28T18:30:00Z"),
    result = evaluateScheme(scheme, version, p, { now: later });
  expect(
    evaluateScheme(
      scheme,
      {
        ...version,
        assurance: {
          applicationWindow: { status: "UNKNOWN", until: "2000-01-01" },
        },
      },
      p,
      { now: later },
    ).application.windowOpen,
  ).toBeNull();
  expect(result.status).toBe("ELIGIBLE");
  expect(classify(scheme, result)).toBe("WINDOW_CLOSED");
  expect(pathfinder([scheme], p, { now: later }).readyAfter).toEqual([]);
});
it.each([
  ["2026-11-28", "SUPPORTED"],
  ["2026-11-27", "CONTRADICTED"],
  ["2026-02-30", "UNVERIFIED"],
])("compares deadline %s", (day, outcome) => {
  const msg = { message: "Lab Grant: application deadline: " + day };
  expect(analyzeMessage(msg, [scheme], []).claims[0].outcome).toBe(outcome);
  expect(
    analyzeMessage(
      msg,
      [
        {
          ...scheme,
          version: {
            ...version,
            assurance: { applicationWindow: { lendingPeriodUntil: day } },
          },
        },
      ],
      [],
    ).claims[0].outcome,
  ).toBe("UNVERIFIED");
});
it("expires confirmed proof, preserves self-declared alternatives and verifies renewal prerequisites", () => {
  const validity = documentValidity(
    [
      { docType: "income_certificate", expiresOn: "2026-11-27" },
      { docType: "id", expiresOn: "invalid" },
    ],
    now,
  );
  const p = { annualFamilyIncome: 100, documents: ["income_certificate"] };
  expect(effectiveDocuments(p, validity).documents).toEqual([]);
  expect(validity[1].status).toBe("UNKNOWN");
  expect(renewalSteps(validity, [])[0].statusDetail).toBe(
    "CONFIRM_WITH_ISSUER",
  );
  const catalog = {
    income_certificate: {
      renewal: { requires: [["id"]], reviewStatus: "APPROVED", citation },
    },
  };
  const options = {
    now,
    documentValidity: validity,
    documentCatalog: catalog,
    actions: [],
  };
  expect(pathfinder([scheme], p, options).readyAfter).toEqual([]);
  const r = pathfinder(
    [scheme],
    { ...p, documents: [...p.documents, "id"] },
    options,
  );
  expect(r.readyBefore).toEqual([]);
  expect(r.plan.map((a) => a.actionId)).toEqual(["renew_income_certificate"]);
  expect(r.totals.actionsWithUnknownCost).toBe(1);
  expect(p.documents).toHaveLength(1);
});
it("secondary receives only public assistant requests and its own key; deadlines leave time for failover", async () => {
  const calls = [];
  const cfg = {
    AI_ENABLED: true,
    GEMINI_MODEL: "test",
    GEMINI_API_KEY: "primary",
    GROQ_MODEL: "test",
    GROQ_API_KEY: "secondary",
    AI_ATTEMPT_MS: 10,
    AI_TIMEOUT_MS: 1000,
    AI_MAX_RETRIES: 0,
  };
  const client = makeAi(cfg, {
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (url.includes("groq.com"))
        return Response.json({
          choices: [
            { message: { content: '{"answer":"fixture","citations":[1]}' } },
          ],
        });
      await new Promise((_, reject) =>
        options.signal.addEventListener(
          "abort",
          () => reject(options.signal.reason),
          { once: true },
        ),
      );
    },
  });
  const r = await client.generate({
    feature: "assistant",
    prompt: untrusted("fixture", "public-evidence"),
    responseSchema: { type: "OBJECT" },
    system: "test",
  });
  expect(r.model).toBe("groq/test");
  expect(calls).toHaveLength(2);
  expect(calls[1].options.headers["x-goog-api-key"]).toBeUndefined();
  await expect(
    client.generate({
      feature: "translation",
      prompt: "private",
      system: "test",
    }),
  ).rejects.toMatchObject({ code: "TIMEOUT" });
  expect(calls.filter((c) => c.url.includes("groq.com"))).toHaveLength(1);
});
