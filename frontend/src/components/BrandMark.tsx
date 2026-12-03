import type { Language } from '../types/yojana';
import { t } from '../i18n/translations';

interface BrandMarkProps {
  lang: Language;
  compact?: boolean;
  showTagline?: boolean;
  animated?: boolean;
}

/**
 * FairShare logo mark — the official handshake‑F emblem.
 */
export function FairShareEmblem({ size = 34 }: { size?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{
        display: 'inline-flex',
        width: size,
        height: size,
        overflow: 'hidden',
        flexShrink: 0,
        borderRadius: '8px',
        background: '#fff',
      }}
    >
      <img
        src="/fairshare-logo.jpg"
        alt="FairShare"
        aria-hidden="true"
        style={{
          width: '100%',
          height: '134%',
          objectFit: 'cover',
          objectPosition: 'center top',
          transform: 'scale(1.12)',
          transformOrigin: 'center 16%',
          display: 'block',
        }}
      />
    </span>
  );
}

export function BrandMark({ lang, compact = false, showTagline = false }: BrandMarkProps) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
      <FairShareEmblem size={compact ? 30 : 34} />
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
