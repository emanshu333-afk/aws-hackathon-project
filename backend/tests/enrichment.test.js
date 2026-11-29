// Enrichment pipeline orchestration (fake ingestion, temp checkpoint; no network, no DB).
import { describe, it, expect, vi } from "vitest";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeEnrichment } from "../src/services/enrichment.js";
import { ENRICHMENT_TARGETS, namedEnrichmentTarget } from "../src/data/enrichment-targets.js";
import { buildProposal } from "../src/services/ingestion.js";
import { makeAssistant } from "../src/services/assistant.js";
import { SCHEMES } from "../src/data/schemes.js";

const targets = [
  { key: "a", name: "A", category: "x", sources: ["https://a.gov.in/"] },
  { key: "b", name: "B", category: "x", sources: ["https://b.gov.in/"] },
  { key: "c", name: "C", category: "x", sources: ["https://c.gov.in/"] },
];

describe("enrichment pipeline", () => {
  it("only lists HTTPS official-domain sources", () => {
    for (const t of ENRICHMENT_TARGETS) for (const u of t.sources) expect(/^https:\/\/([a-z0-9-]+\.)*(gov|nic)\.in\//.test(u), t.key).toBe(true);
  });
  it("processes in batches with a checkpoint, resumes, and retries failures only when asked", async () => {
    const statePath = join(mkdtempSync(join(tmpdir(), "enrich-")), "state.json");
    const outcomes = { "https://a.gov.in/": "PROPOSED_FOR_REVIEW", "https://b.gov.in/": "NOT_A_SCHEME_PAGE", "https://c.gov.in/": "PROPOSED_FOR_REVIEW" };
    const processSource = vi.fn(async ({ url }) => ({ url, outcome: outcomes[url], schemeId: "s", versionId: "v" }));
    const db = {schemeRuleVersion:{findMany: async()=>[{id:"v",schemeId:"s",sourceUrl:"https://a.gov.in/"}]}};
    const e = makeEnrichment(db, {}, { ingestion: { processSource }, statePath, targets });
    const first = await e.run({ batch: 2, concurrency: 2 });
    expect(first.processed).toBe(2);
    expect(JSON.parse(readFileSync(statePath, "utf8")).items.a.outcome).toBe("PROPOSED_FOR_REVIEW");
    const second = await e.run({ batch: 5 });
    expect(second.results.map((r) => r.key)).toEqual(["c"]); // a done, b failed (not retried), c new
    expect(second.remaining).toBe(1);
    outcomes["https://b.gov.in/"] = "PROPOSED_FOR_REVIEW";
    const retry = await e.run({ retryFailed: true });
    expect(retry.results.map((r) => r.key)).toEqual(["b"]);
    expect(retry.remaining).toBe(0);
    expect(processSource).toHaveBeenCalledTimes(4);
  });
  it("tries the next official source and checkpoints the source that produced evidence", async () => {
    const statePath = join(mkdtempSync(join(tmpdir(), "enrich-")), "state.json");
    const processSource = vi.fn().mockRejectedValueOnce(Object.assign(Error(), { code: "NO_CONTENT" })).mockResolvedValue({ outcome: "PROPOSED_FOR_REVIEW", schemeId:"a",versionId:"v" });
    const target = { ...targets[0], sources: [targets[0].sources[0], "https://a.gov.in/guidelines.pdf"] };
    const versions = [{id:"v",schemeId:"a",sourceUrl:target.sources[1]}];
    const e = makeEnrichment({schemeRuleVersion:{findMany:async()=>versions}}, {}, { ingestion: { processSource }, statePath, targets: [target] });
    const [result] = (await e.run()).results;
    expect(result.url).toBe(target.sources[1]);
    expect(result.attempts.map(a => a.outcome)).toEqual(["FAILED","PROPOSED_FOR_REVIEW"]);
    expect((await e.run()).processed).toBe(0);
    versions.length=0;
    expect((await e.run()).processed).toBe(1);
  });
  it("keeps only grounded instructions, mentioned documents and benefit quotes", () => {
    const quote = "Visit the district office with the original certificate.";
    const sourceUrl = "https://a.gov.in/guidelines";
    const p = buildProposal({ requirements: [], unmappedConditions: [], benefits: [{text:"Unsupported amount",quote:" "},{text:"Different claim",quote}], procedure: [{quote},{quote:"This is invented."}], documents: [{name:"certificate",quote},{name:"invented",quote:""}] }, quote,sourceUrl);
    expect(p.benefits.map(b=>b.text)).toEqual([quote]);
    expect(p.procedure).toEqual([{step:quote,citation:{url:sourceUrl,quote}}]);
    expect(p.documentsMentioned).toEqual([{name:"certificate",quote}]);
  });
  it.each([["PM-JAY","pm_jay"],["श्रम योगी","pm_sym"],["ਜਨਨੀ ਸੁਰੱਖਿਆ","jsy"],["PMFBY kaise apply karu","pmfby"]])("recognises the public scheme named in %s", (message,key) => {
    expect(namedEnrichmentTarget(message)?.key).toBe(key);
  });
  it("records a thrown error as FAILED without stopping the batch", async () => {
    const statePath = join(mkdtempSync(join(tmpdir(), "enrich-")), "state.json");
    const processSource = vi.fn(async ({ url }) => { if (url.includes("a.")) throw Object.assign(Error(), { code: "NO_CONTENT" }); return { url, outcome: "UNCHANGED" }; });
    const r = await makeEnrichment({}, {}, { ingestion: { processSource }, statePath, targets }).run({ batch: 3, concurrency: 1 });
    expect(r.results.map((x) => x.outcome)).toEqual(["FAILED", "UNCHANGED", "UNCHANGED"]);
    expect(r.results[0].error).toBe("NO_CONTENT");
  });
  it("Saathi explains an enriched scheme without claiming eligibility, and 'janani suraksha' is not PMSBY", async () => {
    const schemes = SCHEMES.filter((s) => s.reviewStatus === "APPROVED").map((s) => ({ ...s, version: s }));
    const a = makeAssistant({ ai: { generate: vi.fn() }, store: { activeSchemes: async () => schemes } });
    a.attachCatalog({ searchByName: async () => [] });
    a.attachEnrichment({ lookup: async () => [{ id: "jsy", name: "Janani Suraksha Yojana", summary: "Safe motherhood intervention.", sourceUrl: "https://nhm.gov.in/x", benefits: [{ citation: { url: "https://nhm.gov.in/x", quote: "integrates cash assistance" } }] }] });
    const r = await a.chat({ message: "janani suraksha yojana kya hai" });
    expect(r.schemesDiscussed).toEqual([]);
    expect(r.answer).toContain("Janani Suraksha Yojana");
    expect(r.answer).toMatch(/eligibility rules are still under review/);
    expect(r.citations[0].quote).toBe("integrates cash assistance");
  });
});
