import { describe, it, expect } from "vitest";
import { bankChannel, highlights } from "../src/services/discovery.js";
import { SCHEMES } from "../src/data/schemes.js";

describe("bank discovery", () => {
  it("requires an approved any-branch procedure and preserves uncertainty for a lender type", () => {
    const pmjdy = SCHEMES.find(s => s.id === "pmjdy");
    expect(bankChannel({ ...pmjdy, version: pmjdy }, "sbi")?.citation.url).toBe(pmjdy.procedure[0].citation.url);
    expect(bankChannel({id:"pmjdy"}, "sbi")).toBeNull();
    expect(bankChannel({id:"pmmy",version:pmjdy}, "hdfc")).toBeNull();
  });
  it("shows a cited deadline through midnight India time and omits closed or unsupported claims", () => {
    const citation={url:"https://example.gov.in/",quote:"Test fixture for the application window."};
    const entry={scheme:{id:"test",version:{assurance:{applicationWindow:{status:"OPEN",until:"2026-12-03",citation}}}},result:{application:{windowOpen:true}}};
    expect(highlights([entry],[],new Date("2026-12-03T18:29:59Z"))[0]?.daysLeft).toBe(0);
    expect(highlights([entry],[],new Date("2026-12-03T18:30:00Z"))).toEqual([]);
    entry.result.application.windowOpen=false;
    expect(highlights([entry],[{schemeId:"test",firstEligibleAt:new Date()}],new Date("2026-12-03"))).toEqual([]);
  });
});
