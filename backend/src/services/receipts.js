// Eligibility decision receipts.
// Stored: scheme, rule version, reference date, status, per-rule outcomes (PASS/FAIL/UNKNOWN by
// rule id) and an HMAC digest of ONLY the facts the rules used. No copy of the profile is kept.
// Reproduction: re-evaluate the citizen's CURRENT profile against the recorded (immutable) rule
// version on the recorded reference date and compare digests/outcomes.
import { createHmac } from "node:crypto";
import { evaluateScheme } from "../engine/eligibility.js";
import { compatibilityOf } from "../engine/insights.js";

const fieldsUsed = (node, out = new Set()) => {
  if (node.all || node.any) (node.all ?? node.any).forEach((n) => fieldsUsed(n, out));
  else if (node.not) fieldsUsed(node.not, out);
  else out.add(node.field === "age" ? "dateOfBirth" : node.field);
  return out;
};

export function makeReceiptService(db, { store, citizen, config }) {
  const digest = (scheme, profile) => {
    const used = [...fieldsUsed(scheme.version.rules)].sort();
    const facts = Object.fromEntries(used.map((f) => [f, profile[f] ?? null]));
    facts.documents = [...(profile.documents ?? [])].sort();
    return createHmac("sha256", config.HASH_PEPPER).update("receipt:" + JSON.stringify(facts)).digest("hex");
  };

  function render(scheme, result, { id, referenceDate, createdAt, existingBenefits = [], allSchemes = [], includeAnswers = false, reproduction = null }) {
    const others = allSchemes.filter((s) => existingBenefits.includes(s.id) && s.id !== scheme.id);
    return {
      receiptId: id ?? null,
      title: "Fairshare eligibility decision receipt",
      notice: "This is a Fairshare software evaluation of published rules. It is NOT an official government certificate, and it does not guarantee approval.",
      scheme: { id: scheme.id, name: scheme.name, level: scheme.level, state: scheme.state, sourceUrl: scheme.sourceUrl },
      ruleVersion: { id: scheme.version.id, version: scheme.version.version, origin: scheme.version.origin, humanVerified: Boolean(scheme.version.humanVerified), status: scheme.versionStatus ?? "APPROVED" },
      referenceDate,
      issuedAt: createdAt ?? new Date(),
      outcome: { status: result.status, completeness: result.assurance.completeness, confidence: result.assurance.confidence },
      rules: result.rules.map((l) => ({
        ruleId: l.id, requirement: l.label, result: l.negated ? (l.result === "PASS" ? "FAIL" : l.result === "FAIL" ? "PASS" : l.result) : l.result,
        explanation: l.reason, ...(includeAnswers ? { yourAnswer: l.actual } : {}),
        evidence: l.citation ? { url: l.citation.url, quote: l.citation.quote } : null,
      })),
      documentReadiness: { status: result.documentReadiness.status, missing: result.documentReadiness.missing },
      compatibility: others.map((o) => compatibilityOf(scheme, o)),
      sourceFreshness: { lastVerifiedAt: scheme.lastVerifiedAt, sourceStatus: scheme.sourceStatus ?? "UNCHECKED", sourceCheckedAt: scheme.sourceCheckedAt ?? null },
      limitations: [
        ...result.assurance.knownGaps,
        ...(scheme.version.humanVerified ? [] : ["Rules were curated from official text with automated verbatim-quote checks; human team review is pending."]),
        ...(scheme.sourceStatus === "REVIEW_REQUIRED" ? ["The official page changed after these rules were reviewed — verify before applying."] : []),
        "Eligibility is computed only from your answers; the office verifies documents and facts.",
      ],
      ...(reproduction ? { reproduction } : {}),
    };
  }

  async function issue(userId, schemeId, { referenceDate, includeAnswers = false } = {}) {
    const scheme = await store.getScheme(schemeId);
    if (!scheme?.version) return null;
    const { profile } = await citizen.getProfile(userId);
    const ref = referenceDate ?? new Date().toISOString().slice(0, 10);
    const result = evaluateScheme(scheme, scheme.version, profile, { now: new Date(`${ref}T12:00:00+05:30`) });
    const row = await db.eligibilityReceipt.create({
      data: {
        userId, schemeId, ruleVersionId: scheme.version.id, referenceDate: new Date(ref), status: result.status,
        outcomes: result.rules.map((l) => ({ id: l.id, result: l.result })), factsDigest: digest(scheme, profile),
      },
    });
    const allSchemes = await store.activeSchemes();
    return render(scheme, result, { id: row.id, referenceDate: ref, createdAt: row.createdAt, existingBenefits: profile.existingBenefits ?? [], allSchemes, includeAnswers });
  }

  async function reproduce(userId, receiptId, { includeAnswers = false } = {}) {
    const row = await db.eligibilityReceipt.findFirst({ where: { id: receiptId, userId } });
    if (!row) return null;
    const scheme = await store.getVersion(row.ruleVersionId);
    if (!scheme) return null;
    const { profile } = await citizen.getProfile(userId);
    const ref = row.referenceDate.toISOString().slice(0, 10);
    const result = evaluateScheme(scheme, scheme.version, profile, { now: new Date(`${ref}T12:00:00+05:30`) });
    const sameFacts = digest(scheme, profile) === row.factsDigest;
    const sameOutcomes = JSON.stringify(result.rules.map((l) => ({ id: l.id, result: l.result }))) === JSON.stringify(row.outcomes);
    const current = await store.getScheme(row.schemeId);
    const reproduction = {
      recordedStatus: row.status,
      reproducedStatus: result.status,
      verdict: sameFacts && sameOutcomes ? "IDENTICAL" : sameFacts ? "OUTCOME_DIFFERS" : "PROFILE_CHANGED_SINCE_ISSUE",
      ruleVersionStillActive: current?.version?.id === row.ruleVersionId,
      note: current?.version?.id === row.ruleVersionId ? "Recorded rules are still the active rules." : "The rules have been updated since this receipt was issued; this receipt reflects the older rules.",
    };
    const allSchemes = await store.activeSchemes();
    return render(scheme, result, { id: row.id, referenceDate: ref, createdAt: row.createdAt, existingBenefits: profile.existingBenefits ?? [], allSchemes, includeAnswers, reproduction });
  }

  const list = (userId) => db.eligibilityReceipt.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, schemeId: true, ruleVersionId: true, referenceDate: true, status: true, createdAt: true } });

  return { issue, reproduce, list };
}
