import { useState } from 'react';
import { ArrowLeft, ExternalLink, ShieldAlert, ShieldCheck, Search } from 'lucide-react';
import type { Language } from '../types/yojana';
import { t } from '../i18n/translations';
import { getDisplayHost, isApprovedGovUrl, sanitizeGovUrl } from '../utils/urlPolicy';

interface ScamDetectorViewProps {
  lang: Language;
  onBack: () => void;
}

const SAMPLE_URLS = [
  {
    url: 'https://pmayg.nic.in/',
    label: { en: 'PMAY-G Official Portal', hi: 'PMAY-G आधिकारिक पोर्टल', pa: 'PMAY-G ਅਧਿਕਾਰਤ ਪੋਰਟਲ' },
  },
  {
    url: 'https://pmkisan.gov.in/',
    label: { en: 'PM-KISAN Official Portal', hi: 'PM-KISAN आधिकारिक पोर्टल', pa: 'PM-KISAN ਅਧਿਕਾਰਤ ਪੋਰਟਲ' },
  },
  {
    url: 'http://pmkisan-free-claim.com/apply',
    label: { en: 'Suspicious HTTP Claim Site', hi: 'संदिग्ध HTTP दावा वेबसाइट', pa: 'ਸ਼ੱਕੀ HTTP ਦਾਅਵਾ ਵੈੱਬਸਾਈਟ' },
  },
  {
    url: 'https://myscheme-bonus-update.in/kyc',
    label: { en: 'Lookalike Non-Gov Spoof (.in)', hi: 'नकली वेबसाइट (.gov.in नहीं)', pa: 'ਨਕਲੀ ਵੈੱਬਸਾਈਟ (.gov.in ਨਹੀਂ)' },
  },
];

const OFFICIAL_PORTALS = [
  { name: 'National Scholarships Portal (PM-USP CSSS)', url: 'https://scholarships.gov.in/' },
  { name: 'PMAY-G Rural Housing (Ministry of Rural Development)', url: 'https://pmayg.nic.in/' },
  { name: 'PM-KISAN Farmer Support', url: 'https://pmkisan.gov.in/' },
  { name: 'Ayushman Bharat PM-JAY', url: 'https://pmjay.gov.in/' },
  { name: 'Apprenticeship India (NAPS-2)', url: 'https://www.apprenticeshipindia.gov.in/' },
];

export function ScamDetectorView({ lang, onBack }: ScamDetectorViewProps) {
  const [urlInput, setUrlInput] = useState('http://pmkisan-free-claim.com/apply');

  const trimmed = urlInput.trim();
  const isEvaluated = trimmed.length > 0;
  const approved = isEvaluated && isApprovedGovUrl(trimmed);
  const host = getDisplayHost(trimmed);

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
            ? 'किसी भी योजना लिंक या संदेश URL की जाँच करें। FairShare केवल HTTPS .gov.in और .nic.in सरकारी डोमेन को मान्य मानता है।'
            : lang === 'pa'
              ? 'ਕਿਸੇ ਵੀ ਯੋਜਨਾ ਲਿੰਕ ਜਾਂ ਸੰਦੇਸ਼ URL ਦੀ ਜਾਂਚ ਕਰੋ। FairShare ਕੇਵਲ HTTPS .gov.in ਅਤੇ .nic.in ਸਰਕਾਰੀ ਡੋਮੇਨਾਂ ਨੂੰ ਮਨਜ਼ੂਰ ਕਰਦਾ ਹੈ।'
              : 'Verify any scheme portal link or forwarded WhatsApp/SMS URL. FairShare strictly trusts only HTTPS .gov.in and .nic.in government domains.'}
        </p>
      </div>

      {/* Deterministic Allowlist Checker */}
      <section className="featured-scheme-box">
        <label
          htmlFor="scam-url-input"
          style={{ display: 'block', fontWeight: 600, marginBottom: '0.5rem' }}
        >
          {lang === 'hi'
            ? 'जाँचने के लिए योजना लिंक दर्ज करें'
            : lang === 'pa'
              ? 'ਜਾਂਚਣ ਲਈ ਯੋਜਨਾ ਲਿੰਕ ਦਰਜ ਕਰੋ'
              : 'Paste scheme link to verify authenticity'}
        </label>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', marginBottom: '0.9rem' }}>
          <input
            id="scam-url-input"
            type="url"
            className="field-input"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://..."
            style={{ flex: 1, minWidth: '240px' }}
          />
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setUrlInput(trimmed)}
          >
            <Search size={16} aria-hidden="true" />
            <span>
              {lang === 'hi' ? 'सत्यापित करें' : lang === 'pa' ? 'ਜਾਂਚੋ' : 'Check domain'}
            </span>
          </button>
        </div>

        {/* Quick Sample Tests */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
          {SAMPLE_URLS.map((sample) => (
            <button
              key={sample.url}
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: '36px', fontSize: '0.84rem', padding: '0.35rem 0.75rem' }}
              onClick={() => setUrlInput(sample.url)}
            >
              {sample.label[lang] ?? sample.label.en}
            </button>
          ))}
        </div>

        {/* Verdict */}
        {isEvaluated && (
          <div
            role="status"
            style={{
              padding: '1rem 1.15rem',
              borderRadius: 'var(--radius-md)',
              background: approved ? 'var(--bg-positive-tint)' : 'var(--bg-danger-tint)',
              border: approved
                ? '1px solid rgba(26, 99, 67, 0.3)'
                : '1px solid rgba(152, 45, 38, 0.3)',
              color: approved ? 'var(--eligible)' : 'var(--error)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '1rem' }}>
              {approved ? (
                <ShieldCheck size={19} aria-hidden="true" />
              ) : (
                <ShieldAlert size={19} aria-hidden="true" />
              )}
              <span>
                {approved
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
              {approved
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
          {OFFICIAL_PORTALS.map((p) => {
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
