// Personalised notifications: preferences, deduplication, daily cap and reminder generation.
//
// - Deduplication: (userId, dedupeKey) is unique in the database, so the same event can never be
//   delivered twice, even when two jobs race.
// - Opt-out: every non-transactional type can be disabled per user.
// - Rate limiting: at most NOTIFICATION_DAILY_CAP non-transactional notifications per user per IST day.
// - Verified information only: deadline reminders use a scheme deadline set by a reviewer or an
//   OPEN application window whose end date carries an official citation. An UNKNOWN window never
//   produces a "closing soon" alert.
import { istDate } from "../engine/fields.js";

export const NOTIFICATION_TYPES = {
  NEWLY_ELIGIBLE: { canDisable: true, description: "You newly qualify for a scheme" },
  RULES_CHANGED: { canDisable: true, description: "Official rules changed for a scheme you qualified for" },
  DEADLINE_APPROACHING: { canDisable: true, description: "A verified application deadline is approaching" },
  DOCUMENT_EXPIRING: { canDisable: true, description: "A document you saved is about to expire" },
  APPLICATION_REMINDER: { canDisable: true, description: "Reminder to continue an application you started" },
  CATALOG_DISCOVERY: { canDisable: true, description: "New schemes found in official government registers (eligibility not yet verified)" },
  // Transactional notices about your own subscription cannot be disabled and are not capped.
  SUBSCRIPTION: { canDisable: false, description: "Changes to your FairShare subscription" },
};
const TRANSACTIONAL = new Set(Object.entries(NOTIFICATION_TYPES).filter(([, t]) => !t.canDisable).map(([k]) => k));

const DAY = 864e5;
const istMidnight = (now) => new Date(`${istDate(now).iso}T00:00:00+05:30`);
const daysBetween = (fromIso, toIso) => Math.round((Date.parse(toIso) - Date.parse(fromIso)) / DAY);

/** A deadline FairShare can state: reviewer-set deadline or a cited end date of an OPEN window. */
export function verifiedDeadline(scheme) {
  const v = scheme.version ?? {};
  if (v.deadline || scheme.deadline) return { date: String(v.deadline ?? scheme.deadline).slice(0, 10), citation: null, source: "REVIEWED_DEADLINE" };
  const w = v.assurance?.applicationWindow;
  if (w?.status === "OPEN" && w.until && w.citation?.quote) return { date: String(w.until).slice(0, 10), citation: w.citation, source: "CITED_WINDOW" };
  return null;
}

/** Smallest configured threshold that the remaining days fall within, or null. */
export function reminderThreshold(daysLeft, thresholds) {
  if (daysLeft < 0) return null;
  const fits = thresholds.filter((t) => daysLeft <= t);
  return fits.length ? Math.min(...fits) : null;
}

export function makeNotificationService(db, config, { store } = {}) {
  async function getPreferences(userId) {
    const row = await db.notificationPreference.findUnique({ where: { userId } });
    const disabled = new Set(row?.disabledTypes ?? []);
    return { types: Object.entries(NOTIFICATION_TYPES).map(([type, t]) => ({ type, enabled: !disabled.has(type), canDisable: t.canDisable, description: t.description })), dailyCap: config.NOTIFICATION_DAILY_CAP };
  }
  async function setPreferences(userId, disabledTypes) {
    const allowed = disabledTypes.filter((t) => NOTIFICATION_TYPES[t]?.canDisable);
    await db.notificationPreference.upsert({ where: { userId }, create: { userId, disabledTypes: allowed }, update: { disabledTypes: allowed } });
    return getPreferences(userId);
  }

  /** Deliver at most once per dedupe key, honouring opt-out and the daily cap. */
  async function send(data, { now = new Date() } = {}) {
    if (!TRANSACTIONAL.has(data.type)) {
      const pref = await db.notificationPreference.findUnique({ where: { userId: data.userId }, select: { disabledTypes: true } });
      if (pref?.disabledTypes.includes(data.type)) return { created: false, reason: "OPTED_OUT" };
      const today = await db.notification.count({ where: { userId: data.userId, createdAt: { gte: istMidnight(now) }, type: { notIn: [...TRANSACTIONAL] } } });
      if (today >= config.NOTIFICATION_DAILY_CAP) return { created: false, reason: "DAILY_CAP" };
    }
    try {
      const n = await db.notification.create({ data });
      return { created: true, id: n.id };
    } catch (e) {
      if (e.code === "P2002") return { created: false, reason: "DUPLICATE" };
      throw e;
    }
  }

  /** Nightly: deadline, document-expiry and stale-application reminders. Idempotent. */
  async function runReminders({ now = new Date(), userIds = null } = {}) {
    // Optional scope (System Lab / staged runs): never touch users outside userIds.
    const scope = userIds ? { userId: { in: userIds } } : {};
    const today = istDate(now).iso;
    const stats = { deadline: 0, documentExpiry: 0, application: 0, skipped: 0 };
    const tally = (r, key) => (r.created ? stats[key]++ : stats.skipped++);
    const schemes = store ? await store.activeSchemes() : [];
    for (const scheme of schemes) {
      const dl = verifiedDeadline(scheme);
      if (!dl) continue;
      const left = daysBetween(today, dl.date);
      const t = reminderThreshold(left, config.DEADLINE_REMINDER_DAYS);
      if (t === null) continue;
      const [eligible, planning] = await Promise.all([
        db.eligibilitySnapshot.findMany({ where: { schemeId: scheme.id, status: "ELIGIBLE", ...scope }, select: { userId: true } }),
        db.application.findMany({ where: { schemeId: scheme.id, status: { in: ["PLANNING", "DOCUMENTS_READY"] }, ...scope }, select: { userId: true } }),
      ]);
      const submitted = new Set((await db.application.findMany({ where: { schemeId: scheme.id, status: { in: ["SUBMITTED", "APPROVED"] }, ...scope }, select: { userId: true } })).map((a) => a.userId));
      for (const userId of new Set([...eligible, ...planning].map((r) => r.userId))) {
        if (submitted.has(userId)) continue;
        tally(await send({ userId, type: "DEADLINE_APPROACHING", schemeId: scheme.id, dedupeKey: `deadline:${scheme.id}:${dl.date}:${t}`, title: `${left === 0 ? "Last day" : `${left} day(s) left`} to apply: ${scheme.name}`, body: `The application deadline for ${scheme.name} is ${dl.date} according to ${dl.source === "CITED_WINDOW" ? "the official source" : "the reviewed scheme record"}. Check the official website before applying.` }, { now }), "deadline");
      }
    }
    const docs = await db.userDocument.findMany({ where: { ...scope, expiresOn: { gte: new Date(`${today}T00:00:00Z`), lte: new Date(Date.parse(`${today}T00:00:00Z`) + 30 * DAY) } }, select: { userId: true, docType: true, expiresOn: true } });
    for (const d of docs) {
      const on = d.expiresOn.toISOString().slice(0, 10);
      tally(await send({ userId: d.userId, type: "DOCUMENT_EXPIRING", dedupeKey: `doc-expiry:${d.docType}:${on}`, title: "A saved document expires soon", body: `Your saved ${d.docType.replaceAll("_", " ")} expires on ${on}. Renew it before applying for schemes that need it.` }, { now }), "documentExpiry");
    }
    const stale = await db.application.findMany({ where: { ...scope, status: { in: ["PLANNING", "DOCUMENTS_READY"] }, updatedAt: { lt: new Date(now.getTime() - 14 * DAY) } }, select: { id: true, userId: true, schemeId: true, updatedAt: true } });
    for (const a of stale)
      tally(await send({ userId: a.userId, type: "APPLICATION_REMINDER", schemeId: a.schemeId, dedupeKey: `app-reminder:${a.id}:${a.updatedAt.toISOString().slice(0, 10)}`, title: "Continue your application", body: "You started planning an application more than two weeks ago. Update its status or continue where you left off." }, { now }), "application");
    return stats;
  }

  return { getPreferences, setPreferences, send, runReminders };
}
