// Citizen profile (encrypted), re-evaluation, newly-eligible notifications and dashboard.
import { evaluateAll, rankEligible, barrierReport } from "../engine/insights.js";
import { ELIGIBLE, NEEDS_INFO, NOT_ELIGIBLE } from "../engine/eligibility.js";
import { FIELDS } from "../engine/fields.js";
import { DOCUMENT_TYPES } from "../data/documents.js";

const aad = (userId) => `profile:${userId}`;

export function makeCitizenService(db, vault, store) {
  async function getProfile(userId) {
    const row = await db.citizenProfile.findUnique({ where: { userId } });
    if (!row) return { profile: {}, language: null, onboardingCompletedAt: null, exists: false };
    return { profile: vault.open(row.dataEnc, aad(userId)), language: row.language, onboardingCompletedAt: row.onboardingCompletedAt, exists: true, updatedAt: row.updatedAt };
  }

  /** Merge (PATCH) or replace (PUT) facts. null removes a fact. Then re-evaluate. */
  async function saveProfile(userId, changes, { replace = false, language, onboardingCompleted } = {}) {
    if (changes.documents) changes.documents = changes.documents.filter((d) => DOCUMENT_TYPES.includes(d));
    // Two first-time saves can race to create the row; the loser retries once and then merges.
    const attempt = () => db.$transaction(async (tx) => {
      // Lock the row so concurrent PATCHes merge instead of overwriting each other.
      await tx.$queryRaw`SELECT "userId" FROM "CitizenProfile" WHERE "userId" = ${userId}::uuid FOR UPDATE`;
      const row = await tx.citizenProfile.findUnique({ where: { userId } });
      const current = row && !replace ? vault.open(row.dataEnc, aad(userId)) : {};
      const merged = { ...current };
      for (const [k, v] of Object.entries(changes)) {
        if (v === null) delete merged[k];
        else merged[k] = v;
      }
      const data = {
        dataEnc: vault.seal(merged, aad(userId)),
        ...(language ? { language } : {}),
        ...(onboardingCompleted ? { onboardingCompletedAt: row?.onboardingCompletedAt ?? new Date() } : {}),
      };
      await tx.citizenProfile.upsert({ where: { userId }, create: { userId, ...data }, update: data });
      return merged;
    });
    let result;
    try {
      result = await attempt();
    } catch (e) {
      if (e.code !== "P2002") throw e;
      result = await attempt();
    }
    const evaluation = await reevaluate(userId, result);
    return { profile: result, newlyEligible: evaluation.newlyEligible };
  }

  /**
   * Re-run the engine and diff against stored snapshots. A scheme that moves into ELIGIBLE
   * from a previously known non-eligible state creates a NEWLY_ELIGIBLE notification (popup).
   */
  async function reevaluate(userId, profile, { now = new Date() } = {}) {
    const schemes = await store.activeSchemes();
    const evaluations = evaluateAll(schemes, profile, { now });
    const previous = Object.fromEntries((await db.eligibilitySnapshot.findMany({ where: { userId } })).map((s) => [s.schemeId, s]));
    const newlyEligible = [];
    for (const { scheme, result } of evaluations) {
      const prev = previous[scheme.id];
      const became = result.status === ELIGIBLE && prev && prev.status !== ELIGIBLE;
      await db.eligibilitySnapshot.upsert({
        where: { userId_schemeId: { userId, schemeId: scheme.id } },
        create: { userId, schemeId: scheme.id, status: result.status, ruleVersionId: scheme.version.id, firstEligibleAt: result.status === ELIGIBLE ? now : null, evaluatedAt: now },
        update: { status: result.status, ruleVersionId: scheme.version.id, evaluatedAt: now, ...(became || (result.status === ELIGIBLE && !prev?.firstEligibleAt) ? { firstEligibleAt: now } : {}) },
      });
      if (became) {
        newlyEligible.push({ schemeId: scheme.id, name: scheme.name });
        await db.notification.create({
          data: {
            userId, type: "NEWLY_ELIGIBLE", schemeId: scheme.id,
            title: `You are now eligible for ${scheme.name}`,
            body: `Based on the official rules (last verified ${scheme.lastVerifiedAt?.toISOString?.().slice(0, 10) ?? "recently"}), you now meet the eligibility conditions for ${scheme.name}. Final approval is decided by the government office after verification.`,
          },
        });
      }
    }
    return { evaluations, newlyEligible };
  }

  /** Daily job: ages change with time, so re-evaluate everyone (e.g. someone just turned 18). */
  async function reevaluateAll({ now = new Date() } = {}) {
    let users = 0, notified = 0;
    const rows = await db.citizenProfile.findMany({ select: { userId: true, dataEnc: true } });
    for (const r of rows) {
      const { newlyEligible } = await reevaluate(r.userId, vault.open(r.dataEnc, aad(r.userId)), { now });
      users++;
      notified += newlyEligible.length;
    }
    return { users, notified };
  }

  async function dashboard(userId, { now = new Date() } = {}) {
    const { profile, exists, onboardingCompletedAt, language } = await getProfile(userId);
    const schemes = await store.activeSchemes();
    const [saved, applications, unread, snapshots] = await Promise.all([
      db.savedScheme.findMany({ where: { userId }, select: { schemeId: true, createdAt: true } }),
      db.application.findMany({ where: { userId }, select: { id: true, schemeId: true, status: true, updatedAt: true, submittedAt: true } }),
      db.notification.count({ where: { userId, readAt: null } }),
      db.eligibilitySnapshot.findMany({ where: { userId, status: ELIGIBLE, firstEligibleAt: { gte: new Date(now.getTime() - 30 * 864e5) } }, select: { schemeId: true, firstEligibleAt: true } }),
    ]);
    const savedSet = new Set(saved.map((s) => s.schemeId));
    const evaluations = evaluateAll(schemes, profile, { now });
    const card = ({ scheme, result, relevance }) => ({
      id: scheme.id, name: scheme.name, description: scheme.description, categories: scheme.categories,
      status: result.status, documentReadiness: result.documentReadiness.status,
      missingDocuments: result.documentReadiness.missing.map((m) => m.docType),
      applicationOpen: result.application.windowOpen, deadline: result.application.deadline,
      lastVerifiedAt: scheme.lastVerifiedAt, sourceUrl: scheme.sourceUrl, sourceStatus: scheme.sourceStatus ?? "UNCHECKED",
      benefits: scheme.version.benefits.slice(0, 2).map((b) => b.text),
      ...(relevance ? { relevance } : {}),
    });
    const eligible = rankEligible(evaluations.filter((e) => e.result.status === ELIGIBLE), { saved: savedSet, now });
    const needsInfo = evaluations.filter((e) => e.result.status === NEEDS_INFO);
    const barriers = barrierReport(schemes, profile, { now });
    const correctable = evaluations.filter((e) => e.result.status === NOT_ELIGIBLE && e.result.correctableBlockers.length && e.result.failed.every((l) => l.correctable));
    const horizon = new Date(now.getTime() + 365 * 864e5).toISOString().slice(0, 10);
    const comingSoon = evaluations.filter((e) => e.result.becomesEligibleOn && e.result.becomesEligibleOn <= horizon);
    const byId = Object.fromEntries(evaluations.map((e) => [e.scheme.id, e]));
    const filled = Object.keys(FIELDS).filter((k) => profile[k] !== undefined).length;
    return {
      profileStatus: { exists, completeness: Math.round((filled / Object.keys(FIELDS).length) * 100), onboardingCompleted: Boolean(onboardingCompletedAt), language },
      summary: { eligible: eligible.length, needsMoreInformation: needsInfo.length, correctable: correctable.length, savedCount: saved.length, unreadNotifications: unread, schemesEvaluated: evaluations.length },
      eligible: eligible.map(card),
      needsMoreInformation: needsInfo.map((e) => ({ ...card(e), questions: e.result.missingInformation })),
      correctableBlockers: correctable.map((e) => ({ ...card(e), blockers: e.result.correctableBlockers.map((l) => ({ label: l.label, field: l.field })) })),
      comingSoon: comingSoon.map((e) => ({ ...card(e), becomesEligibleOn: e.result.becomesEligibleOn })),
      recentlyUnlocked: snapshots.filter((s) => byId[s.schemeId]).map((s) => ({ ...card(byId[s.schemeId]), unlockedAt: s.firstEligibleAt })),
      saved: saved.filter((s) => byId[s.schemeId]).map((s) => ({ ...card(byId[s.schemeId]), savedAt: s.createdAt })),
      applications: applications.map((a) => ({ ...a, schemeName: byId[a.schemeId]?.scheme.name ?? a.schemeId })),
      topActions: barriers.actionPlan.slice(0, 3).map((b) => ({ priority: b.priority, label: b.label, sharedAcross: b.sharedAcross, wouldBecomeEligible: b.hypothetical.wouldBecomeEligible })),
      nextQuestions: barriers.questionsToAnswer.slice(0, 3),
      disclaimer: "Eligibility is computed from official rules by a deterministic engine. It is not a guarantee of approval; the implementing office decides after verification.",
    };
  }

  /** Right to erasure: remove all citizen data except the login account. */
  async function deleteCitizenData(userId) {
    await db.$transaction([
      db.citizenProfile.deleteMany({ where: { userId } }),
      db.eligibilitySnapshot.deleteMany({ where: { userId } }),
      db.notification.deleteMany({ where: { userId } }),
      db.savedScheme.deleteMany({ where: { userId } }),
      db.application.deleteMany({ where: { userId } }),
      db.userDocument.deleteMany({ where: { userId } }),
      db.documentExtraction.deleteMany({ where: { userId } }),
      db.user.update({ where: { id: userId }, data: { phoneHash: null } }),
    ]);
  }

  return { getProfile, saveProfile, reevaluate, reevaluateAll, dashboard, deleteCitizenData };
}
