import { istDate } from "./fields.js";
import { DOCUMENTS } from "../data/documents.js";

// PostgreSQL DATE is read as UTC midnight; the citizen-facing boundary is midnight in India.
export function documentValidity(rows, now = new Date()) {
  const today = istDate(now).iso;
  return rows.map(({ docType, expiresOn }) => {
    const parsed = expiresOn ? new Date(expiresOn) : null;
    const iso =
      parsed && Number.isFinite(parsed.getTime())
        ? parsed.toISOString().slice(0, 10)
        : null;
    const expiry =
      typeof expiresOn === "string" && iso !== expiresOn.slice(0, 10)
        ? null
        : iso;
    const daysRemaining = expiry
      ? (Date.parse(expiry) - Date.parse(today)) / 86400000
      : null;
    const status =
      expiry === null
        ? "UNKNOWN"
        : daysRemaining < 0
          ? "EXPIRED"
          : daysRemaining <= 30
            ? "EXPIRING_SOON"
            : "VALID";
    return { docType, expiresOn: expiry, daysRemaining, status };
  });
}
export function effectiveDocuments(profile, validity) {
  if (!profile.documents) return profile;
  const expired = new Set(
    validity
      .filter((row) => row.status === "EXPIRED")
      .map((row) => row.docType),
  );
  return {
    ...profile,
    documents: profile.documents.filter((d) => !expired.has(d)),
  };
}
export function renewalSteps(validity, held, catalog = DOCUMENTS) {
  return validity
    .filter((v) => ["EXPIRED", "EXPIRING_SOON"].includes(v.status))
    .map((v) => {
      const doc = catalog[v.docType],
        rule = doc?.renewal;
      const verified = Boolean(
        rule?.citation?.url &&
        rule.citation.quote &&
        rule.reviewStatus === "APPROVED" &&
        Array.isArray(rule.requires),
      );
      const missing = verified
        ? rule.requires.filter((group) => !group.some((d) => held.includes(d)))
        : null;
      return {
        ...v,
        issuer: doc?.issuer ?? null,
        officialLinks: doc?.officialLinks ?? [],
        statusDetail: !verified
          ? "CONFIRM_WITH_ISSUER"
          : missing.length
            ? "PREREQUISITES_NEEDED"
            : "READY_TO_REQUEST_RENEWAL",
        missingPrerequisites: missing,
        evidence: verified ? rule.citation : null,
      };
    });
}
