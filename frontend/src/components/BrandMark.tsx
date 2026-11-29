import type { Language } from '../types/yojana';
import { t } from '../i18n/translations';

interface BrandMarkProps {
  lang: Language;
  compact?: boolean;
  showTagline?: boolean;
  animated?: boolean;
}

/**
 * FairShare mark: a neel tile holding three equal bars (an equal share for each),
 * with the middle bar in saffron. Original mark; not derived from any state emblem.
 */
export function FairShareEmblem({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <rect width="32" height="32" rx="8" fill="#22397D" />
      <rect x="8" y="9" width="16" height="3" rx="1.5" fill="#FFFFFF" />
      <rect x="8" y="14.5" width="16" height="3" rx="1.5" fill="#F2913D" />
      <rect x="8" y="20" width="16" height="3" rx="1.5" fill="#FFFFFF" />
    </svg>
  );
}

export function BrandMark({ lang, compact = false, showTagline = false }: BrandMarkProps) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.65rem' }}>
      <FairShareEmblem size={compact ? 32 : 36} />
      <div>
        <div
          style={{
            fontFamily: 'var(--font-sans)',
            fontStretch: '112.5%',
            fontSize: compact ? '1.3rem' : '1.42rem',
            fontWeight: 700,
            lineHeight: 1.05,
            letterSpacing: '-0.01em',
            color: 'var(--ink-primary)',
          }}
        >
          FairShare
        </div>
        {showTagline && (
          <div
            style={{
              fontSize: '0.84rem',
              color: 'var(--ink-muted)',
              lineHeight: 1.35,
              marginTop: '0.15rem',
            }}
          >
            {t(lang, 'brandTagline')}
          </div>
        )}
      </div>
    </div>
  );
}
