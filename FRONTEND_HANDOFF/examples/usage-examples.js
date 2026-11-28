// Page-level usage examples (framework-agnostic). Pair with fairshare-api.js.
// These helpers encode the display rules the backend relies on (see FRONTEND_INTEGRATION.md §6–7).
import { createFairShareClient, FairShareApiError } from "./fairshare-api.js";

export const api = createFairShareClient({ baseUrl: import.meta.env?.VITE_API_ORIGIN ?? "http://localhost:5000" });

// ---------------------------------------------------------------- session restore on page load
export async function restoreSession() {
  try {
    await api.auth.refresh(); // uses the httpOnly cookie
    return await api.account.get();
  } catch {
    return null; // show login
  }
}

// ---------------------------------------------------------------- error → UI message
export function describeError(e) {
  if (!(e instanceof FairShareApiError)) return { text: "Network problem. Please try again." };
  if (e.status === 402) return { text: e.message, upgrade: true }; // optional upgrade prompt
  if (e.status === 429) return { text: "Too many requests — please wait a moment." };
  if (e.status === 400) return { text: e.message, fields: Object.fromEntries(e.errors.map((x) => [x.field, x.message])) };
  return { text: `${e.message} (reference ${e.requestId ?? "n/a"})` };
}

// ---------------------------------------------------------------- AI quota meter
export async function quotaMeter() {
  const { planId, planName, usage } = await api.me.billing.status();
  const q = usage.features.aiAssistant;
  return { planId, planName, used: q.used, limit: q.limit, remaining: q.remaining, percent: q.limit ? Math.round((100 * q.used) / q.limit) : 0, resetsAt: new Date(usage.resetsAt), note: q.note };
}

// ---------------------------------------------------------------- assistant message → view model
const MODE_LABEL = {
  verified_template: "FairShare engine (no AI)",
  ai: "AI explanation, checked against official text",
  verified_template_plan_limit: "Daily AI limit reached — verified answer",
  verified_template_after_rejection: "AI claim rejected — verified answer",
  fallback: "AI unavailable — verified answer",
};
export async function ask(message, { memberId, retryKey } = {}) {
  const r = await api.me.assistant.chat({ message, memberId }, retryKey ? { idempotencyKey: retryKey } : undefined);
  return { text: r.answer, label: MODE_LABEL[r.mode] ?? r.mode, citations: r.citations, quota: r.quota ?? null, offerUpgrade: r.mode === "verified_template_plan_limit", note: r.note ?? null };
}

// ---------------------------------------------------------------- eligibility display rules
export const windowLabel = (application) =>
  application.windowStatus === "OPEN" ? "Applications open"
  : application.windowStatus === "CLOSED" ? "Applications closed"
  : "No verified information that applications are open — check the official site";
export const ruleIcon = (result) => ({ PASS: "✓", FAIL: "✗", UNKNOWN: "?" })[result];

// ---------------------------------------------------------------- portfolio totals (never add groups)
export const inr = (n) => `₹${Number(n).toLocaleString("en-IN")}`;
export const formatRange = ({ minInr, maxInr, certain }) => (certain || minInr === maxInr ? inr(minInr) : `${inr(minInr)}–${inr(maxInr)} (combinability not stated officially)`);
export async function portfolioView() {
  const p = await api.me.portfolio();
  const groups = [
    ["Reported by you", p.totals.userReported],
    ["Applied, pending", p.totals.pendingApplications],
    ["Potential — confirmed", p.totals.potentialConfirmed],
    ["Potential — to confirm", p.totals.potentialToConfirm],
  ].filter(([, t]) => t);
  return {
    rows: p.entries.map((e) => ({ name: e.name, status: e.benefitStatus, kind: e.benefit.kind, next: e.nextActions[0]?.text ?? "" })),
    totals: groups.map(([label, t]) => ({ label, perYear: formatRange(t.recurringCashPerYear), notAdded: t.notAddedToTotals })),
    locked: Boolean(p.recommendation.locked),
    recommended: p.recommendation.selected ?? [],
    excluded: p.recommendation.excluded ?? [],
    conflicts: p.conflicts.enrolmentConflicts,
  };
}

// ---------------------------------------------------------------- scam badge
export const scamBadge = (r) => ({
  CHECKED_CLAIMS_SUPPORTED: { tone: "success", text: "Claims match official evidence (sender not verified)" },
  UNVERIFIED: { tone: "neutral", text: "Could not verify — use official channels" },
  SUSPICIOUS: { tone: "danger", text: "Suspicious — do not pay or share OTPs" },
  CONTRADICTED: { tone: "danger", text: "Contradicts official information" },
})[r.result];

// ---------------------------------------------------------------- checkout state machine (sandbox)
export async function upgradeToPlus(interval = "monthly", simulateOutcome = "success") {
  const { order, sandbox, governmentFeesNote } = await api.me.billing.checkout({ planId: "plus", interval });
  // Show: order.amountInr, order.interval, sandbox.label, governmentFeesNote. Status is PENDING.
  const meta = await api.meta();
  if (!meta.billing.sandbox) return { order, state: "AWAITING_PROVIDER" }; // live provider flow (not yet available)
  await api.me.billing.sandboxComplete(order.id, simulateOutcome);
  const status = await api.me.billing.status(); // only this decides what the UI shows
  return { order, state: status.planId === "plus" ? "ACTIVE" : "FAILED", status, label: sandbox.label, governmentFeesNote };
}

// ---------------------------------------------------------------- family member with consent
export function addFamilyMember({ relationship, dateOfBirth, displayName, consentGiven }) {
  const child = relationship === "CHILD" || relationship === "GRANDCHILD";
  if (!consentGiven) throw new Error("Consent is required");
  return api.me.family.add({ relationship, displayName, facts: { dateOfBirth }, consent: child ? { guardianConfirmed: true } : { memberConsented: true } });
}

// ---------------------------------------------------------------- notification badge polling
export function pollUnread(onCount, everyMs = 60_000) {
  const tick = () => api.me.notifications.unreadCount().then((r) => onCount(r.unread)).catch(() => {});
  tick();
  const id = setInterval(tick, everyMs);
  return () => clearInterval(id);
}
