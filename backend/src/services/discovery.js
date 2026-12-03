import { istDate, STATES } from "../engine/fields.js";

export const banks = [
  { id: "sbi", name: "State Bank of India", type: "PUBLIC", sourceUrl: "https://www.financialservices.gov.in/public-sector-banks" },
  { id: "hdfc", name: "HDFC Bank Ltd", type: "PRIVATE", sourceUrl: "https://financialservices.gov.in/private-sector-banks" },
  { id: "pscb", name: "The Punjab State Cooperative Bank Ltd.", type: "COOPERATIVE", sourceUrl: "https://punjab.gov.in/government/departments/department-of-cooperation/" },
];

export const countries = [
  { code: "IN", name: "India", mode: "ELIGIBILITY_AND_BROWSE", regions: Object.entries(STATES).map(([code, name]) => ({ code, name })) },
  { code: "GB", name: "United Kingdom (Browse-only pilot)", mode: "BROWSE_ONLY", regions: [] },
];

export const needs = {
  education: ["education", "scholarships"],
  health: ["health", "healthcare", "insurance"],
  work: ["employment", "skills", "entrepreneurship"],
  farming: ["farmers", "agriculture"],
  family: ["household", "family-support", "maternity", "children"],
  banking: ["banking", "financial-inclusion", "credit"],
  housing: ["housing"],
};

// The approved PMJDY procedure explicitly permits any bank branch. A lender
// category alone (e.g. Mudra) cannot establish a particular bank's participation.
export function bankChannel(scheme, bank) {
  if (!bank || scheme.id !== "pmjdy") return null;
  const citation = scheme.version?.procedure?.find(p => p.citation?.quote?.includes("can be opened in any bank branch"))?.citation;
  return citation?.url ? { bankId: bank, role: "APPLICATION_CHANNEL", basis: "ANY_BANK_BRANCH", productType: "GOVERNMENT_SCHEME", citation } : null;
}

export function highlights(matches, snapshots, now) {
  const today = istDate(now).iso;
  const firstMatched = new Map(snapshots.map(s => [s.schemeId, s.firstEligibleAt]));
  const entries = [];
  for (const { scheme, result } of matches) {
    const window = scheme.version.assurance?.applicationWindow;
    if (result.application.windowOpen === false || ["REVIEW_REQUIRED","UNREACHABLE"].includes(scheme.sourceStatus)) continue;
    const days = (Date.parse(window?.until) - Date.parse(today)) / 86400000;
    if (result.application.windowOpen && window?.citation?.url && window.citation.quote && days >= 0 && days <= 14) {
      entries.push({ schemeId: scheme.id, reason: "DEADLINE_APPROACHING", daysLeft: days, date: window.until, citation: window.citation });
    } else if (firstMatched.has(scheme.id)) {
      entries.push({ schemeId: scheme.id, reason: "NEWLY_MATCHED", date: firstMatched.get(scheme.id), sourceUrl: scheme.sourceUrl });
    }
  }
  return entries.sort((a,b) => (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity) || Date.parse(b.date) - Date.parse(a.date) || a.schemeId.localeCompare(b.schemeId));
}
