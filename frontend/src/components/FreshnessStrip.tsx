import { AlertTriangle, CalendarClock, CheckCircle2, RefreshCw } from 'lucide-react';
import type { FreshnessState, Language } from '../types/yojana';
import { getText } from '../types/yojana';
import { t } from '../i18n/translations';

interface FreshnessStripProps {
  lang: Language;
  freshness: FreshnessState;
  compact?: boolean;
}

export function FreshnessStrip({
  lang,
  freshness,
  compact = false,
}: FreshnessStripProps) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.45rem',
        fontSize: compact ? '0.82rem' : '0.86rem',
        color: 'var(--ink-secondary)',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1rem', alignItems: 'center' }}>
        <span>
          <strong>{t(lang, 'lastVerifiedLabel')}:</strong>{' '}
          {freshness.lastVerifiedByReviewer ?? '—'}
        </span>
        <span>
          <strong>{t(lang, 'lastCheckedLabel')}:</strong>{' '}
          {freshness.latestCheckUnavailable
            ? t(lang, 'latestCheckUnavailableLabel')
            : (freshness.lastChecked ?? '—')}
        </span>

        {freshness.sourceChangeDetected && (
          <span className="badge badge-marigold">
            <AlertTriangle size={13} aria-hidden="true" />
            {t(lang, 'sourceChangeLabel')}
          </span>
        )}

        {freshness.latestCheckUnavailable && (
          <span className="badge badge-marigold">
            <RefreshCw size={13} aria-hidden="true" />
            {t(lang, 'latestCheckUnavailableLabel')}
          </span>
        )}

        {!freshness.sourceChangeDetected &&
          !freshness.latestCheckUnavailable &&
          freshness.reviewStatus === 'verified' && (
            <span className="badge badge-sage">
              <CheckCircle2 size={13} aria-hidden="true" />
              {lang === 'hi'
                ? 'समीक्षित रिकॉर्ड'
                : lang === 'pa'
                  ? 'ਸਮੀਖਿਅਤ ਰਿਕਾਰਡ'
                  : 'Reviewed record'}
            </span>
          )}
      </div>

      {freshness.reviewStatus === 'review_pending' && (
        <div
          role="status"
          style={{
            padding: '0.55rem 0.75rem',
            background: 'var(--bg-marigold-tint)',
            border: '1px solid var(--accent-marigold)',
            borderRadius: 'var(--radius-sm)',
            color: 'var(--ink-marigold)',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.5rem',
          }}
        >
          <CalendarClock size={16} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <div>{t(lang, 'reviewPendingBanner')}</div>
            {freshness.reviewerNote && (
              <div style={{ marginTop: '0.2rem', fontWeight: 600 }}>
                {getText(freshness.reviewerNote, lang)}
              </div>
            )}
          </div>
        </div>
      )}

      {freshness.reviewStatus === 'suspended' && (
        <div
          role="status"
          className="badge badge-danger"
          style={{ display: 'block', padding: '0.55rem 0.75rem' }}
        >
          {t(lang, 'suspendedBanner')}
        </div>
      )}
    </div>
  );
}
