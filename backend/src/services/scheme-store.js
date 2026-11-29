// Scheme repository: seeding curated rules, loading APPROVED rules for the engine, and the
// review workflow (approve/reject with version history). Unreviewed rules are never returned
// by activeSchemes().
import { createHash } from "node:crypto";
import { SCHEMES } from "../data/schemes.js";
import { validateRuleTree } from "../engine/eligibility.js";

const hashJson = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const versionPayload = (s) => ({
  rules: s.rules,
  documents: s.documents ?? [],
  benefits: s.benefits ?? [],
  procedure: s.procedure ?? [],
  compatibility: s.compatibility ?? [],
  caveats: s.caveats ?? [],
  assurance: assuranceOf(s),
});
/** Honest provenance: curated evidence was machine-verified verbatim; humans must still sign off. */
export const assuranceOf = (s) => ({
  knownGaps: s.knownGaps ?? [],
  completeness: s.completeness ?? ((s.knownGaps ?? []).length ? "PARTIAL" : "COMPLETE"),
  applicationWindow: s.applicationWindow ?? { status: "UNKNOWN", note: "Application availability has not been established." },
  verificationMethod: "AI_ASSISTED_CURATION_WITH_VERBATIM_QUOTE_CHECK",
});

// These curated entries trace to the legacy Punjab retrieval recorded in PHASE2_PROGRESS.
function hasCorroboration(notes) {
  return (notes?.match(/https:\/\/[^\s<>]+/g)??[]).some(value=>{
    try{const url=new URL(value);return !url.username && !url.password && /(?:^|\.)(?:gov|nic)\.in$/i.test(url.hostname) && url.hostname!=="sswcd.punjab.gov.in";}catch{return false;}
  });
}
const legacySource = url => url?.startsWith("https://sswcd.punjab.gov.in/");
export const needsTransportReview = row => Boolean(row.activeVersion && (legacySource(row.sourceUrl) || legacySource(row.activeVersion.sourceUrl))) &&
  !(row.activeVersion.humanVerifiedAt && hasCorroboration(row.activeVersion.humanVerificationNotes));
export function makeSchemeStore(db, { requireHumanVerification = false, onChange } = {}) {
  let cache = null; // { at, schemes }
  const TTL = 60_000;
  const publishable = row => row.activeVersion?.status === "APPROVED" &&
    (!requireHumanVerification || Boolean(row.activeVersion.humanVerifiedAt)) &&
    !needsTransportReview(row);

  /** Idempotently upsert curated schemes. A changed curated payload creates a NEW version. */
  async function seedCurated(list = SCHEMES) {
    const report = { created: 0, versioned: 0, unchanged: 0 };
    for (const s of list) {
      const problems = validateRuleTree(s.rules);
      if (problems.length) throw Error(`Invalid rules for ${s.id}: ${problems.join("; ")}`);
      const payload = versionPayload(s);
      const contentHash = hashJson(payload);
      await db.$transaction(async (tx) => {
        const meta = {
          name: s.name, description: s.description, ministry: s.ministry, level: s.level ?? "CENTRAL",
          state: s.state ?? null, categories: s.categories ?? [], sourceUrl: s.sourceUrl,
          applicationUrl: s.applicationUrl ?? null, benefitValueInr: s.benefitValueInr ?? null,
          deadline: s.deadline ? new Date(s.deadline) : null,
        };
        const existing = await tx.scheme.findUnique({ where: { id: s.id }, include: { versions: { orderBy: { version: "desc" }, take: 1 } } });
        if (!existing) {
          await tx.scheme.create({ data: { id: s.id, ...meta, lastVerifiedAt: new Date(s.lastVerifiedAt) } });
          report.created++;
        } else await tx.scheme.update({ where: { id: s.id }, data: meta });
        const latest = existing?.versions[0];
        if (latest && latest.extractionNotes?.contentHash === contentHash) {
          report.unchanged++;
          // Self-heal: a curated PENDING scheme must not keep an older curated version active.
          if (s.reviewStatus !== "APPROVED" && existing.activeVersionId && existing.activeVersionId !== latest.id) await withdraw(tx, s, existing.activeVersionId, report);
          return;
        }
        const status = s.reviewStatus === "APPROVED" ? "APPROVED" : "PENDING_REVIEW";
        const v = await tx.schemeRuleVersion.create({
          data: {
            schemeId: s.id, version: (latest?.version ?? 0) + 1, status, origin: "CURATED", ...payload,
            confidence: 1, reviewNotes: s.reviewNotes ?? null, sourceUrl: s.sourceUrl,
            extractionNotes: { contentHash, curatedOn: s.lastVerifiedAt },
            reviewedAt: status === "APPROVED" ? new Date(s.lastVerifiedAt) : null,
          },
        });
        if (status === "APPROVED") {
          if (existing?.activeVersionId)
            await tx.schemeRuleVersion.update({ where: { id: existing.activeVersionId }, data: { status: "SUPERSEDED" } });
          await tx.scheme.update({ where: { id: s.id }, data: { activeVersionId: v.id, lastVerifiedAt: new Date(s.lastVerifiedAt) } });
        } else if (existing?.activeVersionId) await withdraw(tx, s, existing.activeVersionId, report);
        if (latest) report.versioned++;
      });
    }
    cache = null;
    if ((report.created || report.versioned) && onChange) onChange({ reason: "CURATED_RULES_CHANGED" });
    return report;
  }

  /** The curated review found active rules unreliable: withdraw them until re-approved. */
  async function withdraw(tx, s, activeVersionId, report) {
    const active = await tx.schemeRuleVersion.findUnique({ where: { id: activeVersionId }, select: { origin: true, version: true } });
    if (active?.origin !== "CURATED") return;
    await tx.schemeRuleVersion.update({ where: { id: activeVersionId }, data: { status: "SUPERSEDED" } });
    await tx.scheme.update({ where: { id: s.id }, data: { activeVersionId: null } });
    await tx.auditLog.create({ data: { action: "RULE_VERSION_WITHDRAWN", target: s.id + "#" + active.version, meta: { reason: s.reviewNotes ?? "Curated review moved scheme to PENDING_REVIEW" } } });
    report.withdrawn = (report.withdrawn ?? 0) + 1;
  }

  /** Schemes with an APPROVED active version — the only input the engine ever sees. */
  async function activeSchemes() {
    if (cache && Date.now() - cache.at < TTL) return cache.schemes;
    const rows = await db.scheme.findMany({
      where: { activeVersionId: { not: null }, activeVersion: { status: "APPROVED", ...(requireHumanVerification ? { humanVerifiedAt: { not: null } } : {}) } },
      include: { activeVersion: true },
      orderBy: { id: "asc" },
    });
    const schemes = rows.filter(publishable).map(toScheme);
    cache = { at: Date.now(), schemes };
    return schemes;
  }

  async function getScheme(id) {
    const row = await db.scheme.findUnique({ where: { id }, include: { activeVersion: true } });
    return row && publishable(row) ? toScheme(row) : null;
  }

  async function reviewQueue() {
    return db.schemeRuleVersion.findMany({
      where: { status: "PENDING_REVIEW" },
      orderBy: { createdAt: "asc" },
      select: { id: true, schemeId: true, version: true, origin: true, confidence: true, reviewNotes: true, sourceUrl: true, createdAt: true, scheme: { select: { name: true } } },
    });
  }

  async function approve(versionId, reviewerId, notes) {
    const result = await db.$transaction(async (tx) => {
      const v = await tx.schemeRuleVersion.findUnique({ where: { id: versionId } });
      if (!v || v.status !== "PENDING_REVIEW") return null;
      const problems = validateRuleTree(v.rules);
      if (problems.length) {
        const e = Error("Rules are structurally invalid: " + problems.join("; "));
        e.code = "INVALID_RULES";
        throw e;
      }
      const scheme = await tx.scheme.findUnique({ where: { id: v.schemeId } });
      if (scheme.activeVersionId)
        await tx.schemeRuleVersion.update({ where: { id: scheme.activeVersionId }, data: { status: "SUPERSEDED" } });
      const approved = await tx.schemeRuleVersion.update({
        where: { id: versionId },
        data: { status: "APPROVED", reviewedAt: new Date(), reviewedById: reviewerId, reviewNotes: notes ?? v.reviewNotes },
      });
      await tx.scheme.update({
        where: { id: v.schemeId },
        data: { activeVersionId: versionId, lastVerifiedAt: new Date(), sourceStatus: "UNCHANGED", ...(v.sourceHash ? { sourceHash: v.sourceHash } : {}) },
      });
      await tx.auditLog.create({ data: { actorId: reviewerId, action: "RULE_VERSION_APPROVED", target: `${v.schemeId}#${v.version}`, meta: { versionId } } });
      return approved;
    });
    cache = null;
    if (result && onChange) onChange({ reason: "RULE_VERSION_APPROVED", schemeId: result.schemeId });
    return result;
  }

  async function reject(versionId, reviewerId, notes) {
    const v = await db.schemeRuleVersion.updateMany({
      where: { id: versionId, status: "PENDING_REVIEW" },
      data: { status: "REJECTED", reviewedAt: new Date(), reviewedById: reviewerId, reviewNotes: notes },
    });
    if (v.count) await db.auditLog.create({ data: { actorId: reviewerId, action: "RULE_VERSION_REJECTED", target: versionId, meta: {} } });
    return v.count > 0;
  }

  /** A real team member confirms the rules against the official source. */
  async function humanVerify(versionId, reviewerId, notes) {
    const v=await db.$transaction(async tx=>{
      const current=await tx.schemeRuleVersion.findUnique({where:{id:versionId},include:{scheme:{select:{sourceUrl:true}}}});
      if(current?.status!=="APPROVED")return [];
      if((legacySource(current.sourceUrl) || legacySource(current.scheme.sourceUrl)) && !hasCorroboration(notes)) {
        throw Object.assign(Error("Record an independently checked official HTTPS source in the review notes"),{code:"CORROBORATION_REQUIRED"});
      }
      const rows=await tx.schemeRuleVersion.updateManyAndReturn({where:{id:versionId,status:"APPROVED"},data:{humanVerifiedAt:new Date(),humanVerifiedById:reviewerId,humanVerificationNotes:notes??null}});
      if(rows.length)await tx.auditLog.create({data:{actorId:reviewerId,action:"RULE_VERSION_HUMAN_VERIFIED",target:rows[0].schemeId+"#"+rows[0].version,meta:{versionId}}});
      return rows;
    });
    if(!v.length)return null;
    cache = null;
    if (onChange) onChange({ reason: "RULE_VERSION_HUMAN_VERIFIED", schemeId: v[0].schemeId });
    return v[0];
  }

  /** Any stored version (incl. superseded) as an engine-ready scheme — versions are immutable. */
  async function getVersion(versionId) {
    const v = await db.schemeRuleVersion.findUnique({ where: { id: versionId }, include: { scheme: true } });
    if (!v) return null;
    const s = toScheme({ ...v.scheme, activeVersion: { ...v, status: "APPROVED" } });
    return { ...s, versionStatus: v.status };
  }

  return { getVersion, humanVerify, seedCurated, activeSchemes, getScheme, reviewQueue, approve, reject, invalidate: () => (cache = null) };
}

export function toScheme(row) {
  const v = row.activeVersion;
  return {
    id: row.id, name: row.name, description: row.description, ministry: row.ministry, level: row.level,
    state: row.state, categories: row.categories, sourceUrl: row.sourceUrl, applicationUrl: row.applicationUrl,
    benefitValueInr: row.benefitValueInr, status: row.status, deadline: row.deadline?.toISOString().slice(0, 10) ?? null,
    lastVerifiedAt: row.lastVerifiedAt, sourceStatus: row.sourceStatus, sourceCheckedAt: row.sourceCheckedAt,
    sourceChangedAt: row.sourceChangedAt, applicationLinkCheck: row.applicationLinkCheck ?? null,
    version: v && v.status === "APPROVED"
      ? {
          id: v.id, version: v.version, origin: v.origin, rules: v.rules, documents: v.documents, benefits: v.benefits, procedure: v.procedure,
          compatibility: v.compatibility, caveats: v.caveats, reviewedAt: v.reviewedAt, assurance: v.assurance ?? {},
          deadline: v.assurance?.applicationWindow?.status === "OPEN" && v.assurance.applicationWindow.citation?.quote && v.assurance.applicationWindow.citation?.url ? v.assurance.applicationWindow.until ?? null : null,
          humanVerified: Boolean(v.humanVerifiedAt), humanVerifiedAt: v.humanVerifiedAt ?? null,
        }
      : null,
  };
}
