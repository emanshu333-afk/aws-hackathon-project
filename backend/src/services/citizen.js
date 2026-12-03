// Citizen profile (encrypted), re-evaluation, newly-eligible notifications and dashboard.
import { evaluateAll, rankEligible, barrierReport, classify } from "../engine/insights.js";
import { ELIGIBLE, NEEDS_INFO, NOT_ELIGIBLE } from "../engine/eligibility.js";
import {documentValidity,effectiveDocuments} from "../engine/document-validity.js";
import { FIELDS,profileClarifications } from "../engine/fields.js";
import { DOCUMENT_TYPES } from "../data/documents.js";
import { enrolmentsOf } from "../engine/conflicts.js";
import { effectiveProfile } from "./family.js";
import { highlights } from "./discovery.js";

const aad = (userId) => `profile:${userId}`;

export function makeCitizenService(db, vault, store, { family = null, notifications = null, storage = null } = {}) {
  async function validityFor(userId,now){
    const rows=await db.userDocument.findMany({where:{userId},select:{docType:true,expiresOn:true}});
    return documentValidity(rows,now);
  }
  async function getProfile(userId) {
    const row = await db.citizenProfile.findUnique({ where: { userId } });
    if (!row) return { profile: {}, documentValidity:[],clarifications:[],language: null, onboardingCompletedAt: null, exists: false };
    const validity=await validityFor(userId);
    const profile=effectiveDocuments(vault.open(row.dataEnc,aad(userId)),validity);
    return { profile,documentValidity:validity,clarifications:profileClarifications(profile), language: row.language, onboardingCompletedAt: row.onboardingCompletedAt, exists: true, updatedAt: row.updatedAt };
  }

  /** Merge (PATCH) or replace (PUT) facts. null removes a fact. Then re-evaluate. */
  async function saveProfile(userId, changes, { replace = false, language, onboardingCompleted, transaction = null } = {}) {
    if (changes.documents) changes.documents = changes.documents.filter((d) => DOCUMENT_TYPES.includes(d));
    // Two first-time saves can race to create the row; the loser retries once and then merges.
    const merge = async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;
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
    };
    if (transaction) return { profile: await merge(transaction) };
    const attempt = () => db.$transaction(merge);
    let result;
    try {
      result = await attempt();
    } catch (e) {
      if (e.code !== "P2002") throw e;
      result = await attempt();
    }
    result=effectiveDocuments(result,await validityFor(userId));
    const evaluation = await reevaluate(userId, result);
    return { profile: result, clarifications: profileClarifications(result), newlyEligible: evaluation.newlyEligible };
  }

  /**
   * Re-run the engine and diff against stored snapshots. A scheme that moves into ELIGIBLE
   * from a previously known non-eligible state creates a NEWLY_ELIGIBLE notification (popup).
   */
  /** Create a notification at most once per dedupe key (unique index makes this race-safe). */
  async function notifyOnce(data) {
    if (notifications) return (await notifications.send(data)).created;
    try {
      await db.notification.create({ data });
      return true;
    } catch (e) {
      if (e.code === "P2002") return false;
      throw e;
    }
  }

  // Snapshot state: ELIGIBLE with a closed application window is tracked separately so that a
  // window opening is a genuine transition.
  const stateOf = (r) => (r.status === ELIGIBLE && r.application.windowOpen === false ? "ELIGIBLE_WINDOW_CLOSED" : r.status);

  async function reevaluate(userId, profile, { now = new Date() } = {}) {
    profile=effectiveDocuments(profile,await validityFor(userId,now));
    const schemes = await store.activeSchemes();
    const evaluations = evaluateAll(schemes, profile, { now });
    const previous = Object.fromEntries((await db.eligibilitySnapshot.findMany({ where: { userId } })).map((s) => [s.schemeId, s]));
    const hadAnySnapshot = Object.keys(previous).length > 0;
    const newlyEligible = [];
    const verified = (s) => s.lastVerifiedAt ? new Date(s.lastVerifiedAt).toISOString().slice(0, 10) : "recently";
    for (const { scheme, result } of evaluations) {
      const prev = previous[scheme.id];
      const state = stateOf(result);
      // Genuine transitions only: known non-eligible → eligible, or a scheme newly activated
      // after this citizen was already evaluated (first-ever profile creation does not notify).
      const category=classify(scheme,result);
      const became = ["ELIGIBLE_CONFIRMED","ELIGIBLE_TO_CONFIRM"].includes(category) && state === ELIGIBLE && (prev ? prev.status !== ELIGIBLE : hadAnySnapshot);
      const lost = prev?.status === ELIGIBLE && state !== ELIGIBLE && prev.ruleVersionId && prev.ruleVersionId !== scheme.version.id;
      await db.eligibilitySnapshot.upsert({
        where: { userId_schemeId: { userId, schemeId: scheme.id } },
        create: { userId, schemeId: scheme.id, status: state, ruleVersionId: scheme.version.id, firstEligibleAt: state === ELIGIBLE ? now : null, evaluatedAt: now },
        update: { status: state, ruleVersionId: scheme.version.id, evaluatedAt: now, ...(became || (state === ELIGIBLE && !prev?.firstEligibleAt) ? { firstEligibleAt: now } : {}) },
      });
      if (became) {
        const reason = category==="ELIGIBLE_TO_CONFIRM" ? "MODELED_RULES_PASS" : !prev ? "NEW_SCHEME" : prev.status === "ELIGIBLE_WINDOW_CLOSED" && result.application.windowOpen === true ? "WINDOW_OPENED" : "BECAME_ELIGIBLE";
        const created = await notifyOnce({
          userId, type: "NEWLY_ELIGIBLE", schemeId: scheme.id, dedupeKey: `eligible:${scheme.id}:${scheme.version.id}`,
          title: category==="ELIGIBLE_TO_CONFIRM" ? `Further checks needed: ${scheme.name}` : reason === "WINDOW_OPENED" ? `Applications are open: ${scheme.name}` : `You are now eligible for ${scheme.name}`,
          body: `Based on the official rules (last verified ${verified(scheme)}), you now meet the eligibility conditions for ${scheme.name}.${result.assurance.completeness === "PARTIAL" ? " Some conditions are not modelled — confirm them before applying." : ""} Final approval is decided by the government office after verification.`,
        });
        if (created) newlyEligible.push({ schemeId: scheme.id, name: scheme.name, reason, category });
      }
      if (lost)
        await notifyOnce({
          userId, type: "RULES_CHANGED", schemeId: scheme.id, dedupeKey: `rules-changed:${scheme.id}:${scheme.version.id}`,
          title: `Rules updated for ${scheme.name}`,
          body: `The reviewed rules for ${scheme.name} changed and your earlier eligibility result no longer applies (now: ${result.status.replaceAll("_", " ").toLowerCase()}). Open the scheme for details.`,
        });
    }
    return { evaluations, newlyEligible };
  }

  const RELATION_TEXT = { SPOUSE: "your spouse", CHILD: "your child", PARENT: "your parent", GRANDPARENT: "your grandparent", SIBLING: "your sibling", GRANDCHILD: "your grandchild", OTHER_RELATIVE: "a family member" };

  /**
   * Re-evaluate one household member on their own (effective) facts and notify the account holder
   * of genuine transitions into eligibility. The first evaluation only records snapshots. The
   * notification names the relationship, never the member's (encrypted) name.
   */
  async function reevaluateMember(ownerId, member, ownerProfile, { now = new Date(), schemes = null } = {}) {
    const list = schemes ?? (await store.activeSchemes());
    const { profile } = effectiveProfile(member, ownerProfile);
    const evaluations = evaluateAll(list, profile, { now });
    const previous = Object.fromEntries((await db.memberEligibilitySnapshot.findMany({ where: { memberId: member.id } })).map((s) => [s.schemeId, s]));
    const hadAny = Object.keys(previous).length > 0;
    const newlyEligible = [];
    for (const { scheme, result } of evaluations) {
      const state = stateOf(result);
      const prev = previous[scheme.id];
      const category = classify(scheme, result);
      const became = ["ELIGIBLE_CONFIRMED", "ELIGIBLE_TO_CONFIRM"].includes(category) && state === ELIGIBLE && (prev ? prev.status !== ELIGIBLE : hadAny);
      await db.memberEligibilitySnapshot.upsert({
        where: { memberId_schemeId: { memberId: member.id, schemeId: scheme.id } },
        create: { memberId: member.id, schemeId: scheme.id, status: state, ruleVersionId: scheme.version.id, evaluatedAt: now },
        update: { status: state, ruleVersionId: scheme.version.id, evaluatedAt: now },
      });
      if (!became) continue;
      const who = RELATION_TEXT[member.relationship] ?? "a family member";
      const created = await notifyOnce({
        userId: ownerId, type: "NEWLY_ELIGIBLE", schemeId: scheme.id, dedupeKey: `member-eligible:${member.id}:${scheme.id}:${scheme.version.id}`,
        title: `${who[0].toUpperCase()}${who.slice(1)} may now qualify for ${scheme.name}`,
        body: `Based on the official rules, ${who} now meets the eligibility conditions for ${scheme.name}.${category === "ELIGIBLE_TO_CONFIRM" ? " Some conditions are not modelled — confirm them before applying." : ""} Open Family to see the details. Final approval is decided by the government office.`,
      });
      if (created) newlyEligible.push({ memberId: member.id, schemeId: scheme.id, name: scheme.name });
    }
    return { newlyEligible };
  }

  /** Daily job: ages change with time, so re-evaluate everyone (e.g. someone just turned 18). */
  async function reevaluateAll({ now = new Date() } = {}) {
    let users = 0, notified = 0, members = 0, skipped = 0, failed = 0;
    const schemes = await store.activeSchemes();
    const rows = await db.citizenProfile.findMany({ select: { userId: true, dataEnc: true } });
    const profiles = new Map();
    // One person's failure (e.g. account deleted mid-run → FK/not-found) must never stop the job
    // for everyone else. Deleted accounts are skipped; other errors are counted, never logged with data.
    const isolate = async (fn) => {
      try {
        await fn();
      } catch (e) {
        if (["P2003", "P2025"].includes(e.code)) skipped++;
        else failed++;
      }
    };
    for (const r of rows)
      await isolate(async () => {
        const profile = vault.open(r.dataEnc, aad(r.userId));
        profiles.set(r.userId, profile);
        const { newlyEligible } = await reevaluate(r.userId, profile, { now });
        users++;
        notified += newlyEligible.length;
      });
    if (family) {
      const owners = await db.householdMember.findMany({ distinct: ["ownerId"], select: { ownerId: true } });
      for (const { ownerId } of owners)
        await isolate(async () => {
          for (const m of await family.listFull(ownerId))
            await isolate(async () => {
              const { newlyEligible } = await reevaluateMember(ownerId, m, profiles.get(ownerId) ?? {}, { now, schemes });
              members++;
              notified += newlyEligible.length;
            });
        });
    }
    return { users, members, notified, skipped, failed };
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
      level: scheme.level, state: scheme.state,
      category: classify(scheme, result),
      ruleCompleteness: result.assurance.completeness, knownGaps: result.assurance.knownGaps, humanVerified: result.assurance.humanVerified,
      ...(relevance ? { relevance } : {}),
    });
    const cat = (c) => evaluations.filter((e) => classify(e.scheme, e.result) === c);
    // Main recommendations: confirmed eligibility only (complete rule set, source not under review, window open).
    const eligible = rankEligible(cat("ELIGIBLE_CONFIRMED"), { saved: savedSet, now });
    const toConfirm = rankEligible(cat("ELIGIBLE_TO_CONFIRM"), { saved: savedSet, now });
    const needsInfo = evaluations.filter((e) => e.result.status === NEEDS_INFO);
    const barriers = barrierReport(schemes, profile, { now });
    const correctable = evaluations.filter((e) => e.result.status === NOT_ELIGIBLE && e.result.correctableBlockers.length && e.result.failed.every((l) => l.correctable));
    const horizon = new Date(now.getTime() + 365 * 864e5).toISOString().slice(0, 10);
    const comingSoon = evaluations.filter((e) => e.result.becomesEligibleOn && e.result.becomesEligibleOn <= horizon);
    const byId = Object.fromEntries(evaluations.map((e) => [e.scheme.id, e]));
    const filled = Object.keys(FIELDS).filter((k) => profile[k] !== undefined).length;
    return {
      clarifications:profileClarifications(profile),
      worthCheckingNow: highlights([...eligible, ...toConfirm], snapshots, now),
      profileStatus: { exists, completeness: Math.round((filled / Object.keys(FIELDS).length) * 100), onboardingCompleted: Boolean(onboardingCompletedAt), language },
      summary: { eligible: eligible.length, eligibleToConfirm: toConfirm.length, staleReview: cat("STALE_REVIEW").length, windowClosed: cat("WINDOW_CLOSED").length, notEligible: cat("NOT_ELIGIBLE").length, needsMoreInformation: needsInfo.length, correctable: correctable.length, savedCount: saved.length, unreadNotifications: unread, schemesEvaluated: evaluations.length },
      eligible: eligible.map(card),
      eligibleToConfirm: toConfirm.map((e) => ({ ...card(e), note: "All modelled rules pass, but some official conditions are not modelled — confirm them with the office before applying." })),
      staleReview: cat("STALE_REVIEW").map((e) => ({ ...card(e), note: "The official page changed and our rules are awaiting review. Verify on the official site before applying." })),
      windowClosed: cat("WINDOW_CLOSED").map(card),
      notEligible: cat("NOT_ELIGIBLE").map((e) => ({ id: e.scheme.id, name: e.scheme.name, failed: e.result.failed.map((l) => l.label) })),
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

  /**
   * Inputs for conflict and portfolio planning for the account holder (memberId = null) or one of
   * their household members. Each person is evaluated on THEIR OWN facts (plus inherited household
   * facts); other people's holdings only enter through household-scoped enrolment implications.
   * Returns null when memberId does not belong to this account.
   */
  async function planningContext(userId, { memberId = null, now = new Date() } = {}) {
    const [owner, schemes, apps, members] = await Promise.all([
      getProfile(userId),
      store.activeSchemes(),
      db.application.findMany({ where: { userId }, select: { schemeId: true, status: true, submittedAt: true } }),
      family ? family.listFull(userId) : [],
    ]);
    const ownerEnrolments = enrolmentsOf(owner.profile, apps);
    const memberEnrolments = (m) => enrolmentsOf(m.facts, m.enrolments).map((e) => ({ ...e, memberRef: m.id }));
    if (!memberId) {
      return { schemes, now, subject: { type: "SELF" }, profile: owner.profile, enrolments: ownerEnrolments, householdEnrolments: members.flatMap(memberEnrolments) };
    }
    const member = members.find((m) => m.id === memberId);
    if (!member) return null;
    const { profile, inheritedFields } = effectiveProfile(member, owner.profile);
    return {
      schemes, now,
      subject: { type: "MEMBER", memberId: member.id, relationship: member.relationship, isMinor: member.isMinor, displayName: member.displayName, inheritedFields },
      profile,
      enrolments: enrolmentsOf(member.facts, member.enrolments),
      householdEnrolments: [...ownerEnrolments.map((e) => ({ ...e, memberRef: "account-holder" })), ...members.filter((m) => m.id !== member.id).flatMap(memberEnrolments)],
    };
  }

  /** Right to erasure: remove all citizen data (including stored private files) except the login account. */
  async function deleteCitizenData(userId) {
    const [docs, exts] = await Promise.all([
      db.userDocument.findMany({ where: { userId, storageKey: { not: null } }, select: { storageKey: true } }),
      db.documentExtraction.findMany({ where: { userId, storageKey: { not: null } }, select: { storageKey: true } }),
    ]);
    await db.$transaction([
      db.citizenProfile.deleteMany({ where: { userId } }),
      db.eligibilitySnapshot.deleteMany({ where: { userId } }),
      db.notification.deleteMany({ where: { userId } }),
      db.savedScheme.deleteMany({ where: { userId } }),
      db.application.deleteMany({ where: { userId } }),
      db.userDocument.deleteMany({ where: { userId } }),
      db.documentExtraction.deleteMany({ where: { userId } }),
      db.eligibilityReceipt.deleteMany({ where: { userId } }),
      db.householdMember.deleteMany({ where: { ownerId: userId } }),
      db.notificationPreference.deleteMany({ where: { userId } }),
      // Usage analytics hold no content; detach them from the person on erasure. Billing records
      // (subscription, payment orders) are kept as financial records of the login account.
      db.aiUsageEvent.updateMany({ where: { userId }, data: { userId: null } }),
      db.usageCounter.deleteMany({ where: { userId } }),
      db.user.update({ where: { id: userId }, data: { phoneHash: null } }),
    ]);
    if (storage) {
      for (const row of [...docs, ...exts]) {
        if (row.storageKey) await storage.deleteObject(row.storageKey).catch(() => {});
      }
    }
  }

  return { getProfile, saveProfile, reevaluate, reevaluateAll, reevaluateMember, dashboard, deleteCitizenData, planningContext, notifyOnce };
}
