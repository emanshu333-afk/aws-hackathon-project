import { istDate } from "../engine/fields.js";
// Covered locations and participating banking institutions for public discovery filters.
// Only countries with actual scheme coverage are listed. Bank-enrolled status is derived strictly
// from cited scheme procedures/rules; no bank-specific rates or relationships are invented.
import { STATES } from "../engine/fields.js";

export const COVERED_COUNTRIES = [
  {
    code: "IN",
    name: "India",
    covered: true,
    default: true,
    regionLabel: "State / Union Territory",
    states: STATES,
  },
];

export const INSTITUTIONS = [
  { id: "sbi", name: "State Bank of India (SBI)", kind: "PUBLIC_SECTOR_BANK" },
  { id: "pnb", name: "Punjab National Bank (PNB)", kind: "PUBLIC_SECTOR_BANK" },
  { id: "bob", name: "Bank of Baroda", kind: "PUBLIC_SECTOR_BANK" },
  { id: "canara", name: "Canara Bank", kind: "PUBLIC_SECTOR_BANK" },
  { id: "union_bank", name: "Union Bank of India", kind: "PUBLIC_SECTOR_BANK" },
  { id: "hdfc", name: "HDFC Bank", kind: "PRIVATE_SECTOR_BANK" },
  { id: "icici", name: "ICICI Bank", kind: "PRIVATE_SECTOR_BANK" },
  { id: "axis", name: "Axis Bank", kind: "PRIVATE_SECTOR_BANK" },
  { id: "ippb", name: "India Post Payments Bank / Post Office", kind: "POST_OFFICE_BANK" },
  { id: "rrb", name: "Regional Rural Bank (RRB)", kind: "REGIONAL_RURAL_BANK" },
];

const BANK_ENROLLED_IDS = new Set([
  "pmjdy",
  "pmsby",
  "pmjjby",
  "apy",
  "pmmy",
  "stand_up_india",
]);

/** Derive whether a scheme is enrolled/delivered through a bank branch or savings account. */
export function isBankEnrolledScheme(scheme) {
  if (!scheme) return false;
  if (BANK_ENROLLED_IDS.has(scheme.id)) return true;
  const steps = scheme.version?.procedure ?? [];
  return steps.some((p) =>
    /\b(bank branch|savings account|member lending institution|bank mitra)\b/i.test(p?.step ?? ""),
  );
}

/**
 * Derive a verified "Worth checking now" entry only when the scheme has a verified OPEN window
 * or verified deadline. Returns null when no verified reason exists (never invents deadlines).
 */
export function worthCheckingEntry(scheme) {
  if (!scheme) return null;
  const win = scheme.version?.assurance?.applicationWindow;
  const end = win?.closingDate ?? scheme.deadline;
  if (win?.status === "CLOSED" || (end && new Date(end).toISOString().slice(0,10) < istDate().iso)) return null;
  if (win?.status === "OPEN") {
    const closingDate = win.closingDate ?? scheme.deadline ?? null;
    const reason =
      win.reason ??
      (closingDate ? `Verified closing date: ${closingDate}` : win.note ?? "Applications verified open on official source");
    return {
      id: scheme.id,
      name: scheme.name,
      reason,
      closingDate,
      sourceUrl: win.citation?.url ?? scheme.sourceUrl,
    };
  }
  if (scheme.deadline) {
    return {
      id: scheme.id,
      name: scheme.name,
      reason: `Verified closing date: ${scheme.deadline}`,
      closingDate: scheme.deadline,
      sourceUrl: scheme.sourceUrl,
    };
  }
  return null;
}
