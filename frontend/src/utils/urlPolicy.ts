/**
 * Validates external government destinations according to the project's
 * strict HTTPS gov.in / nic.in policy. Rejects javascript:, data:, http:,
 * or unapproved external domains so untrusted links cannot be rendered.
 */
const ALLOWED_GOV_HOST_SUFFIXES = ['.gov.in', '.nic.in'];
const ALLOWED_UK_HOST_SUFFIXES = ['.gov.uk', '.publishing.service.gov.uk'];

export function isApprovedGovUrl(rawUrl: string | undefined | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_GOV_HOST_SUFFIXES.some(
      (suffix) => host === suffix.slice(1) || host.endsWith(suffix)
    );
  } catch {
    return false;
  }
}

export function sanitizeGovUrl(rawUrl: string | undefined | null): string | null {
  if (!isApprovedGovUrl(rawUrl)) return null;
  return new URL(rawUrl!.trim()).toString();
}

export function sanitizeOfficialUrl(rawUrl: string | undefined | null, country = 'IN'): string | null {
  if (country === 'GB') {
    if (!rawUrl || typeof rawUrl !== 'string') return null;
    try {
      const parsed = new URL(rawUrl.trim());
      if (parsed.protocol !== 'https:') return null;
      const host = parsed.hostname.toLowerCase();
      return ALLOWED_UK_HOST_SUFFIXES.some((s) => host === s.slice(1) || host.endsWith(s))
        ? parsed.toString()
        : null;
    } catch {
      return null;
    }
  }
  return sanitizeGovUrl(rawUrl);
}

/**
 * Allows HTTPS official citation links returned by the FairShare backend
 * (.gov.in / .nic.in preferred, or other HTTPS scheme documentation URLs)
 * while strictly rejecting http:, javascript:, data:, or malformed URLs.
 */
export function sanitizeCitationUrl(rawUrl: string | undefined | null): string | null {
  const gov = sanitizeGovUrl(rawUrl);
  if (gov) return gov;
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' || !parsed.hostname) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function getDisplayHost(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname;
  } catch {
    return '';
  }
}
