import type { NewlyEligibleItem } from '../types/backend';

export interface EligibleCandidate {
  schemeId: string;
  name: string;
  reason?: string;
}

/**
 * Selects the next scheme suggestion that has NOT been shown yet (`seenSchemeIds`).
 * Prefers unread `NEWLY_ELIGIBLE` popup items, then falls back to other eligible
 * matches when triggered so a different eligible scheme is suggested each time and
 * a previously suggested scheme is never repeated.
 */
export function pickNextUnseenSuggestion(
  popupItems: NewlyEligibleItem[],
  eligibleCandidates: EligibleCandidate[],
  seenSchemeIds: ReadonlySet<string>,
  allowCandidateFallback = true,
): NewlyEligibleItem | null {
  for (const item of popupItems) {
    if (item.schemeId && !seenSchemeIds.has(item.schemeId)) {
      return item;
    }
  }
  if (!allowCandidateFallback) return null;
  for (const cand of eligibleCandidates) {
    if (cand.schemeId && !seenSchemeIds.has(cand.schemeId)) {
      return {
        schemeId: cand.schemeId,
        name: cand.name,
        reason: cand.reason ?? 'You meet the modelled eligibility rules for this scheme.',
      };
    }
  }
  return null;
}

export function loadSeenPopupSchemes(accountKey: string): Set<string> {
  try {
    const raw = globalThis.sessionStorage?.getItem(`fairshare_seen_popups:${accountKey}`);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function saveSeenPopupSchemes(accountKey: string, seen: ReadonlySet<string>): void {
  try {
    globalThis.sessionStorage?.setItem(
      `fairshare_seen_popups:${accountKey}`,
      JSON.stringify([...seen]),
    );
  } catch {
    // Ignore storage errors in restricted environments.
  }
}
