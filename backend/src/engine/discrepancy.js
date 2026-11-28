import { istDate } from "./fields.js";
// Cross-document discrepancy detection (pure).
// Names: normalised Levenshtein similarity. Normalisation: Unicode NFKD, strip diacritics,
// lowercase, remove honorifics (mr, mrs, ms, smt, shri, sri, kumari, km, dr, late), replace
// punctuation with spaces, collapse whitespace, then sort tokens (so "Devi Sita" == "Sita Devi").
// similarity = 1 - levenshtein(a, b) / max(len(a), len(b)).
//   ≥ 0.92  → LIKELY_SAME_SPELLING (no warning)
//   ≥ 0.75  → POSSIBLE_SPELLING_VARIATION (warn: offices may reject mismatched spellings)
//   <  0.75 → NAMES_DIFFER (warn strongly)
// This is a spelling-consistency aid only. Similarity is NOT proof of identity and NEVER causes
// an automatic rejection; the citizen decides and the issuing office corrects records.
export const NAME_THRESHOLDS = { likelySame: 0.92, possibleVariation: 0.75 };
const HONORIFICS = new Set(["mr", "mrs", "ms", "miss", "smt", "shri", "sri", "shrimati", "kumari", "km", "dr", "late", "md"]);

export function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

export function normalizeName(name) {
  return String(name ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((t) => t && !HONORIFICS.has(t))
    .sort()
    .join(" ");
}

export function nameSimilarity(a, b) {
  const x = normalizeName(a), y = normalizeName(b);
  if (!x || !y) return null;
  return 1 - levenshtein(x, y) / Math.max(x.length, y.length);
}

/**
 * docs: [{ docType, fields: { nameOnDocument?, dateOfBirth?, validUntil? } }]
 * profile: citizen facts (dateOfBirth). Returns findings; never decides eligibility.
 */
export function findDiscrepancies(docs, profile = {}, { today = istDate(new Date()).iso } = {}) {
  const findings = [];
  const named = docs.filter((d) => d.fields?.nameOnDocument);
  for (let i = 0; i < named.length; i++)
    for (let j = i + 1; j < named.length; j++) {
      const sim = nameSimilarity(named[i].fields.nameOnDocument, named[j].fields.nameOnDocument);
      if (sim === null || sim >= NAME_THRESHOLDS.likelySame) continue;
      findings.push({
        type: "NAME_SPELLING", severity: sim >= NAME_THRESHOLDS.possibleVariation ? "WARNING" : "HIGH",
        documents: [named[i].docType, named[j].docType], similarity: Math.round(sim * 1000) / 1000,
        classification: sim >= NAME_THRESHOLDS.possibleVariation ? "POSSIBLE_SPELLING_VARIATION" : "NAMES_DIFFER",
        message: "The name is spelled differently on these documents. Offices often return applications for mismatched spellings — ask the issuing office to correct the record that is wrong.",
      });
    }
  const dated = docs.filter((d) => d.fields?.dateOfBirth);
  for (const d of dated) {
    if (profile.dateOfBirth && d.fields.dateOfBirth !== profile.dateOfBirth)
      findings.push({ type: "DATE_OF_BIRTH", severity: "HIGH", documents: [d.docType, "profile"], message: "The date of birth on this document differs from your profile. Correct whichever is wrong; never change your real date of birth to qualify." });
    for (const o of dated) if (o.docType > d.docType && o.fields.dateOfBirth !== d.fields.dateOfBirth)
      findings.push({ type: "DATE_OF_BIRTH", severity: "HIGH", documents: [d.docType, o.docType], message: "These documents show different dates of birth. Ask the issuing office to correct the wrong one." });
  }
  for (const d of docs)
    if (d.fields?.validUntil && d.fields.validUntil < today)
      findings.push({ type: "EXPIRED", severity: "HIGH", documents: [d.docType], expiredOn: d.fields.validUntil, message: "This document has expired. Get a renewed copy before applying." });
  return { findings, method: { names: "normalised Levenshtein similarity", thresholds: NAME_THRESHOLDS, note: "Similarity is a spelling aid, not identity proof; nothing is rejected automatically." } };
}
