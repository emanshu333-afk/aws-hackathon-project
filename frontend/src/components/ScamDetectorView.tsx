import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ExternalLink,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  describeApiError,
  fairshareApi,
  SCAM_BADGE_MAP,
} from '../lib/fairshareApi';
import type { ScamCheckResponse, SchemeListItem } from '../types/backend';
import type { DataMode, Language } from '../types/yojana';
import { t } from '../i18n/translations';
import { getDisplayHost, isApprovedGovUrl, sanitizeGovUrl } from '../utils/urlPolicy';

interface ScamDetectorViewProps {
  lang: Language;
  mode?: DataMode;
  schemesList?: SchemeListItem[];
  onBack: () => void;
}

const SAMPLE_MESSAGES = [
  {
    url: 'http://pmkisan-free-claim.com/apply',
    label: {
      en: 'Suspicious HTTP Claim Site',
      hi: 'संदिग्ध HTTP दावा वेबसाइट',
      pa: 'ਸ਼ੱਕੀ HTTP ਦਾਅਵਾ ਵੈੱਬਸਾਈਟ',
    },
  },
  {
    url: 'PM Ujjwala: pay ₹500 processing fee and share the OTP to get free gas at http://pmuy-gov.in.claim.xyz',
    label: {
      en: 'Fake OTP / Fee Forward',
      hi: 'फ़र्ज़ी OTP व शुल्क संदेश',
      pa: 'ਨਕਲੀ OTP ਅਤੇ ਫ਼ੀਸ ਸੁਨੇਹਾ',
    },
  },
  {
    url: 'https://pmayg.nic.in/',
    label: { en: 'PMAY-G Official Portal', hi: 'PMAY-G आधिकारिक पोर्टल', pa: 'PMAY-G ਅਧਿਕਾਰਤ ਪੋਰਟਲ' },
  },
  {
    url: 'https://pmkisan.gov.in/',
    label: { en: 'PM-KISAN Official Portal', hi: 'PM-KISAN आधिकारिक पोर्टल', pa: 'PM-KISAN ਅਧਿਕਾਰਤ ਪੋਰਟਲ' },
  },
];

const FALLBACK_OFFICIAL_PORTALS = [
  { name: 'National Scholarships Portal (PM-USP CSSS)', url: 'https://scholarships.gov.in/' },
  { name: 'PMAY-G Rural Housing (Ministry of Rural Development)', url: 'https://pmayg.nic.in/' },
  { name: 'PM-KISAN Farmer Support', url: 'https://pmkisan.gov.in/' },
  { name: 'Ayushman Bharat PM-JAY', url: 'https://pmjay.gov.in/' },
  { name: 'Apprenticeship India (NAPS-2)', url: 'https://www.apprenticeshipindia.gov.in/' },
];

const RISK_INDICATOR_LABELS: Record<string, string> = {
  CREDENTIAL_DISCLOSURE: 'Asks for OTP, PIN, or banking password (real portals never ask for this)',
  ADVANCE_PAYMENT: 'Demands a registration, processing, or approval fee',
  SUSPICIOUS_LINK: 'Contains a fake, lookalike, shortened, or insecure website link',
  UNOFFICIAL_WEBSITE: 'Website is NOT an official Indian government (.gov.in / .nic.in) portal',
  UNVERIFIED_REGISTRATION_CHANNEL: 'Asks you to register or apply through an unverified external website',
  SENSITIVE_ID_REQUEST: 'Asks you to send Aadhaar or bank details over chat/form',
  URGENT_THREAT: 'Uses urgent deadline or account-suspension threats to rush you',
  GUARANTEED_PAYOUT: 'Promises guaranteed instant cash or grant without eligibility checks',
  PAYMENT_INSTRUCTIONS: 'Asks you to scan a QR code or pay via UPI/wallet',
};

const LINK_REASON_LABELS: Record<string, string> = {
  RESERVED_OR_FAKE_TLD: 'Uses a fake, test, or reserved domain extension (.invalid, .test, .example, .local) — not a real portal',
  NON_GOVERNMENT_DOMAIN: 'Not hosted on an official .gov.in or .nic.in government domain',
  SCHEME_IMPERSONATION_DOMAIN: 'Uses an official scheme name inside an unofficial non-government web address',
  GOVERNMENT_LOOKALIKE: 'Lookalike domain mimicking .gov.in or .nic.in',
  NON_HTTPS: 'Insecure HTTP link (official government portals use HTTPS)',
  SHORTENER: 'Shortened URL hiding the real destination',
  IP_ADDRESS: 'Raw numeric IP address instead of an official domain name',
  USER_INFO: 'Deceptive @-sign web address hiding the true destination host',
  ENCODED_HOST: 'Encoded or Punycode characters in the domain name',
  NONSTANDARD_PORT: 'Unusual port number in the web address',
  MALFORMED_URL: 'Broken or malformed web link',
};

const LINK_CLASS_LABELS: Record<string, { label: string; tone: 'sage' | 'danger' | 'neutral' }> = {
  APPROVED_APPLICATION_DESTINATION: {
    label: 'Verified official application portal',
    tone: 'sage',
  },
  GOVERNMENT_DOMAIN: {
    label: 'Official .gov.in / .nic.in government domain (confirm exact page before submitting)',
    tone: 'sage',
  },
  UNVERIFIED_EXTERNAL: {
    label: 'Unofficial external website — not a .gov.in / .nic.in government portal',
    tone: 'danger',
  },
  SUSPICIOUS: {
    label: 'High-risk / fake link — do not open or enter personal details',
    tone: 'danger',
  },
};

export function ScamDetectorView({
  lang,
  mode = 'demo',
  schemesList = [],
  onBack,
}: ScamDetectorViewProps) {
  const [messageInput, setMessageInput] = useState('http://pmkisan-free-claim.com/apply');
  const [selectedSchemeId, setSelectedSchemeId] = useState('');
  const [apiResult, setApiResult] = useState<ScamCheckResponse | null>(null);
  const [checking, setChecking] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const trimmed = messageInput.trim();
  const isEvaluated = trimmed.length > 0;
  const approvedLocalUrl = isEvaluated && isApprovedGovUrl(trimmed);
  const host = getDisplayHost(trimmed);

  const runBackendScamCheck = useCallback(
    async (text: string, schemeId: string) => {
      const q = text.trim();
      if (!q) return;
      setChecking(true);
      setApiError(null);
      try {
        const res = await fairshareApi.scamCheck({
          message: q.slice(0, 4000),
          language: lang,
          schemeId: schemeId || undefined,
        });
        setApiResult(res);
      } catch (err) {
        setApiResult(null);
        setApiError(describeApiError(err).text);
      } finally {
        setChecking(false);
      }
    },
    [lang]
  );

  // When in API mode, automatically evaluate initial sample cleanly on mount
  useEffect(() => {
    if (mode === 'api' && trimmed) {
      void runBackendScamCheck(trimmed, selectedSchemeId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const officialPortals =
    schemesList.length > 0
      ? schemesList
          .map((s) => ({ name: s.name, url: s.sourceUrl }))
          .filter((p) => Boolean(sanitizeGovUrl(p.url)))
      : FALLBACK_OFFICIAL_PORTALS;

  const badgeMeta = apiResult ? SCAM_BADGE_MAP[apiResult.result] : null;

  return (
    <div style={{ maxWidth: '820px', display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      <div>
        <button
          type="button"
          className="btn-quiet-link"
          onClick={onBack}
          style={{ marginBottom: '0.4rem' }}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          <span>{t(lang, 'backToMatches')}</span>
        </button>

        <h1 className="dashboard-serif-title" style={{ marginBottom: '0.35rem' }}>
          {t(lang, 'archStepProfile')}
        </h1>
        <p className="readable-copy" style={{ color: 'var(--ink-secondary)', marginBottom: 0 }}>
          {lang === 'hi'
            ? 'किसी भी योजना लिंक या WhatsApp/SMS संदेश की जाँच करें। यह सेवा हमेशा निःशुल्क है और आपका संदेश संग्रहीत नहीं किया जाता।'
            : lang === 'pa'
              ? 'ਕਿਸੇ ਵੀ ਯੋਜਨਾ ਲਿੰਕ ਜਾਂ WhatsApp/SMS ਸੁਨੇਹੇ ਦੀ ਜਾਂਚ ਕਰੋ। ਇਹ ਸੇਵਾ ਹਮੇਸ਼ਾ ਮੁਫ਼ਤ ਹੈ ਅਤੇ ਤੁਹਾਡਾ ਸੁਨੇਹਾ ਸੰਭਾਲਿਆ ਨਹੀਂ ਜਾਂਦਾ।'
              : 'Verify any forwarded scheme message, claim, or portal URL against official evidence. Always free — messages are never stored.'}
        </p>
      </div>

      {/* Backend / Allowlist Checker */}
      <section className="featured-scheme-box">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (mode === 'api') {
              void runBackendScamCheck(messageInput, selectedSchemeId);
            } else {
              setMessageInput(trimmed);
            }
          }}
        >
          <label
            htmlFor="scam-url-input"
            style={{ display: 'block', fontWeight: 600, marginBottom: '0.5rem' }}
          >
            {lang === 'hi'
              ? 'जाँचने के लिए योजना लिंक या संदेश दर्ज करें'
              : lang === 'pa'
                ? 'ਜਾਂਚਣ ਲਈ ਯੋਜਨਾ ਲਿੰਕ ਜਾਂ ਸੁਨੇਹਾ ਦਰਜ ਕਰੋ'
                : 'Paste scheme message or URL to verify authenticity'}
          </label>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', marginBottom: '0.75rem' }}>
            <input
              id="scam-url-input"
              type="text"
              className="field-input"
              value={messageInput}
              onChange={(e) => setMessageInput(e.target.value)}
              placeholder="Paste WhatsApp forward or https://..."
              style={{ flex: '1 1 260px' }}
              maxLength={4000}
            />
            {schemesList.length > 0 && (
              <select
                aria-label="Optional scheme context"
                className="field-select"
                value={selectedSchemeId}
                onChange={(e) => setSelectedSchemeId(e.target.value)}
                style={{ minWidth: '180px' }}
              >
                <option value="">Auto-detect scheme</option>
                {schemesList.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            )}
            <button
              type="submit"
              className="btn btn-primary"
              disabled={checking || !isEvaluated}
            >
              <Search size={16} aria-hidden="true" />
              <span>
                {checking
                  ? 'Checking…'
                  : lang === 'hi'
                    ? 'सत्यापित करें'
                    : lang === 'pa'
                      ? 'ਜਾਂਚੋ'
                      : mode === 'api'
                        ? 'Check message'
                        : 'Check domain'}
              </span>
            </button>
          </div>
        </form>

        {/* Quick Sample Tests */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
          {SAMPLE_MESSAGES.map((sample) => (
            <button
              key={sample.url}
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: '36px', fontSize: '0.84rem', padding: '0.35rem 0.75rem' }}
              onClick={() => {
                setMessageInput(sample.url);
                if (mode === 'api') {
                  void runBackendScamCheck(sample.url, selectedSchemeId);
                }
              }}
            >
              {sample.label[lang] ?? sample.label.en}
            </button>
          ))}
        </div>

        {/* Live API Scam Check Output */}
        {mode === 'api' && apiError && (
          <div
            role="alert"
            style={{
              padding: '1rem 1.15rem',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-attention-tint)',
              border: '1px solid rgba(133, 82, 8, 0.35)',
              color: 'var(--needs-info)',
            }}
          >
            <strong>Backend scam checker unavailable:</strong> {apiError}
          </div>
        )}

        {mode === 'api' && apiResult && badgeMeta && (
          <div
            role="status"
            style={{
              padding: '1rem 1.15rem',
              borderRadius: 'var(--radius-md)',
              background:
                badgeMeta.tone === 'sage'
                  ? 'var(--bg-positive-tint)'
                  : badgeMeta.tone === 'danger'
                    ? 'var(--bg-danger-tint)'
                    : 'var(--bg-surface-subtle)',
              border:
                badgeMeta.tone === 'sage'
                  ? '1px solid rgba(26, 99, 67, 0.3)'
                  : badgeMeta.tone === 'danger'
                    ? '1px solid rgba(152, 45, 38, 0.3)'
                    : '1px solid var(--border-strong)',
              display: 'grid',
              gap: '0.65rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  fontWeight: 700,
                  fontSize: '1rem',
                  color:
                    badgeMeta.tone === 'sage'
                      ? 'var(--eligible)'
                      : badgeMeta.tone === 'danger'
                        ? 'var(--error)'
                        : 'var(--ink-primary)',
                }}
              >
                {badgeMeta.tone === 'sage' ? (
                  <ShieldCheck size={19} aria-hidden="true" />
                ) : (
                  <ShieldAlert size={19} aria-hidden="true" />
                )}
                <span>{badgeMeta.heading}</span>
              </div>

              <span className="badge badge-neutral">
                {apiResult.schemeMatch === 'UNVERIFIED_SCHEME'
                  ? 'Scheme not in FairShare catalogue (not marked fake)'
                  : `Scheme match: ${apiResult.schemeMatch.replace(/_/g, ' ')}`}
              </span>
            </div>

            {apiResult.matchedSchemes.length > 0 && (
              <div style={{ fontSize: '0.88rem' }}>
                <strong>Matched official schemes:</strong>{' '}
                {apiResult.matchedSchemes.map((m) => m.name).join(', ')}{' '}
                <span style={{ color: 'var(--ink-muted)' }}>
                  (mentioning a real scheme name does not prove the sender is genuine)
                </span>
              </div>
            )}

            {apiResult.riskIndicators.length > 0 && (
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.88rem', marginBottom: '4px' }}>
                  Risk signals detected:
                </div>
                <ul style={{ margin: 0, paddingLeft: '1.15rem', fontSize: '0.88rem' }}>
                  {apiResult.riskIndicators.map((ind) => (
                    <li key={ind}>
                      {RISK_INDICATOR_LABELS[ind] ?? ind.replace(/_/g, ' ').toLowerCase()}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {apiResult.claims.length > 0 && (
              <div style={{ fontSize: '0.86rem' }}>
                <strong>Checked claims:</strong>{' '}
                {apiResult.claims.map((c) => `${c.type.replace(/_/g, ' ')}: ${c.outcome}`).join(' · ')}
              </div>
            )}

            {apiResult.links.length > 0 && (
              <div style={{ display: 'grid', gap: '6px', fontSize: '0.88rem' }}>
                <div style={{ fontWeight: 600 }}>Link inspection:</div>
                {apiResult.links.map((l, idx) => {
                  const meta = LINK_CLASS_LABELS[l.classification] ?? {
                    label: l.classification.replace(/_/g, ' ').toLowerCase(),
                    tone: 'neutral' as const,
                  };
                  return (
                    <div
                      key={idx}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 'var(--radius-sm)',
                        background:
                          meta.tone === 'sage'
                            ? 'rgba(23, 112, 58, 0.08)'
                            : meta.tone === 'danger'
                              ? 'rgba(180, 35, 24, 0.08)'
                              : 'rgba(11, 12, 14, 0.04)',
                        border:
                          meta.tone === 'sage'
                            ? '1px solid rgba(23, 112, 58, 0.25)'
                            : meta.tone === 'danger'
                              ? '1px solid rgba(180, 35, 24, 0.25)'
                              : '1px solid var(--border-rule)',
                      }}
                    >
                      <div style={{ fontWeight: 600, color: meta.tone === 'sage' ? 'var(--eligible)' : meta.tone === 'danger' ? 'var(--error)' : 'var(--ink-primary)' }}>
                        {meta.label}
                      </div>
                      {l.reasons && l.reasons.length > 0 && (
                        <ul style={{ margin: '4px 0 0', paddingLeft: '1.1rem', color: 'var(--ink-secondary)' }}>
                          {l.reasons.map((r) => (
                            <li key={r}>{LINK_REASON_LABELS[r] ?? r.replace(/_/g, ' ').toLowerCase()}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {apiResult.result === 'UNVERIFIED' && apiResult.links.length === 0 && (
              <div style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                No official claim quote or verified <code>.gov.in</code> / <code>.nic.in</code> link was found in this text. Treat unverified forwards cautiously and check the official scheme portal directly.
              </div>
            )}

            {apiResult.matchedSchemes.some((m) => sanitizeGovUrl(m.applicationUrl) || sanitizeGovUrl(m.sourceUrl)) && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-positive-tint)',
                  border: '1px solid rgba(23, 112, 58, 0.28)',
                  display: 'grid',
                  gap: '6px',
                  fontSize: '0.88rem',
                }}
              >
                <div style={{ fontWeight: 700, color: 'var(--eligible)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <ShieldCheck size={16} aria-hidden="true" />
                  <span>Use the genuine official portal instead:</span>
                </div>
                {apiResult.matchedSchemes.map((m) => {
                  const safePortal = sanitizeGovUrl(m.applicationUrl) || sanitizeGovUrl(m.sourceUrl);
                  if (!safePortal) return null;
                  return (
                    <div key={m.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <span><strong>{m.name}:</strong> {safePortal}</span>
                      <a
                        href={safePortal}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-quiet-link"
                        style={{ fontSize: '0.86rem' }}
                      >
                        <span>Open official site</span>
                        <ExternalLink size={13} aria-hidden="true" />
                      </a>
                    </div>
                  );
                })}
              </div>
            )}

            {apiResult.safeActions.length > 0 && (
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.88rem', marginBottom: '4px' }}>
                  Safe next steps:
                </div>
                <ul style={{ margin: 0, paddingLeft: '1.15rem', fontSize: '0.88rem' }}>
                  {apiResult.safeActions.map((act, i) => (
                    <li key={i}>{act}</li>
                  ))}
                </ul>
              </div>
            )}

            <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', display: 'flex', gap: '8px', alignItems: 'center' }}>
              <AlertTriangle size={13} aria-hidden="true" />
              <span>
                {apiResult.coverage} Stored on server: {String(apiResult.stored)}.
              </span>
            </div>
          </div>
        )}

        {/* Demo Mode Deterministic Verdict (preserved cleanly for offline/demo mode) */}
        {mode !== 'api' && isEvaluated && (
          <div
            role="status"
            style={{
              padding: '1rem 1.15rem',
              borderRadius: 'var(--radius-md)',
              background: approvedLocalUrl ? 'var(--bg-positive-tint)' : 'var(--bg-danger-tint)',
              border: approvedLocalUrl
                ? '1px solid rgba(26, 99, 67, 0.3)'
                : '1px solid rgba(152, 45, 38, 0.3)',
              color: approvedLocalUrl ? 'var(--eligible)' : 'var(--error)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '1rem' }}>
              {approvedLocalUrl ? (
                <ShieldCheck size={19} aria-hidden="true" />
              ) : (
                <ShieldAlert size={19} aria-hidden="true" />
              )}
              <span>
                {approvedLocalUrl
                  ? lang === 'hi'
                    ? 'सत्यापित आधिकारिक सरकारी पोर्टल (.gov.in / .nic.in)'
                    : lang === 'pa'
                      ? 'ਪੁਸ਼ਟ ਅਧਿਕਾਰਤ ਸਰਕਾਰੀ ਪੋਰਟਲ (.gov.in / .nic.in)'
                      : 'Verified Official Government Portal (.gov.in / .nic.in)'
                  : lang === 'hi'
                    ? 'असत्यापित / संभावित फ़र्ज़ी लिंक (ब्लॉक किया गया)'
                    : lang === 'pa'
                      ? 'ਅਪੁਸ਼ਟ / ਸੰਭਾਵਿਤ ਨਕਲੀ ਲਿੰਕ (ਰੋਕਿਆ ਗਿਆ)'
                      : 'Unverified / Potential Scam Link (Blocked)'}
              </span>
            </div>
            <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-primary)', fontSize: '0.94rem' }}>
              {approvedLocalUrl
                ? `HTTPS domain "${host}" passes FairShare's strict .gov.in / .nic.in allowlist.`
                : `Blocked "${trimmed}". Authentic central and state schemes only host official portals on HTTPS .gov.in or .nic.in domains and never demand private fees or OTPs over unofficial .com/.in lookalike domains.`}
            </p>
          </div>
        )}
      </section>

      {/* Trusted Official Directory */}
      <section className="surface-panel" style={{ padding: '1.25rem 1.4rem' }}>
        <h2 className="recommended-section-heading" style={{ fontSize: '1.15rem', marginBottom: '0.75rem' }}>
          {lang === 'hi'
            ? 'विश्वसनीय आधिकारिक पोर्टल सूची'
            : lang === 'pa'
              ? 'ਭਰੋਸੇਯੋਗ ਅਧਿਕਾਰਤ ਪੋਰਟਲ ਸੂਚੀ'
              : 'Allowlisted Official Portals'}
        </h2>
        <div className="compact-scheme-list">
          {officialPortals.map((p) => {
            const safe = sanitizeGovUrl(p.url);
            if (!safe) return null;
            return (
              <div key={p.url} className="compact-scheme-row" style={{ padding: '12px 16px' }}>
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--ink-primary)' }}>{p.name}</div>
                  <div style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>{safe}</div>
                </div>
                <a
                  href={safe}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-quiet-link"
                  style={{ fontSize: '0.9rem' }}
                >
                  <span>{t(lang, 'officialGuidelinesLabel')}</span>
                  <ExternalLink size={14} aria-hidden="true" />
                </a>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
