import type { Language } from '../types/yojana';
import { t } from '../i18n/translations';

interface BrandMarkProps {
  lang: Language;
  compact?: boolean;
  showTagline?: boolean;
  animated?: boolean;
}

/**
 * FairShare Architectural Emblem: perspective concentric sandstone arches
 * in Burnt Terracotta (#B8431B), echoing the 4-stage citizen journey.
 */
export function FairShareEmblem({ size = 34 }: { size?: number }) {
  const height = Math.round(size * 0.84);
  return (
    <svg
      width={size}
      height={height}
      viewBox="0 0 40 34"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      {/* Outer Portal Arch */}
      <path
        d="M3 31V17C3 8.716 9.716 2 18 2C26.284 2 33 8.716 33 17V31H3Z"
        stroke="#B8431B"
        strokeWidth="1.5"
      />
      {/* Perspective Depth Arch Ribs */}
      <path
        d="M8.5 31V17.5C8.5 11.701 12.753 7 18 7C23.247 7 27.5 11.701 27.5 17.5V31"
        stroke="#B8431B"
        strokeWidth="1.35"
      />
      <path
        d="M13 31V18C13 14.41 15.239 11.5 18 11.5C20.761 11.5 23 14.41 23 18V31"
        stroke="#B8431B"
        strokeWidth="1.25"
      />
      <path
        d="M16.2 31V19.5C16.2 17.6 17.0 16.2 18 16.2C19.0 16.2 19.8 17.6 19.8 19.5V31"
        stroke="#B8431B"
        strokeWidth="1.15"
      />
      {/* Perspective Threshold Radiating Lines */}
      <line x1="18" y1="2" x2="18" y2="16.2" stroke="#B8431B" strokeWidth="1" opacity="0.65" />
      <line x1="7.5" y1="6.5" x2="16.2" y2="19.5" stroke="#B8431B" strokeWidth="1" opacity="0.55" />
      <line x1="28.5" y1="6.5" x2="19.8" y2="19.5" stroke="#B8431B" strokeWidth="1" opacity="0.55" />
      <line x1="2" y1="31" x2="36" y2="31" stroke="#B8431B" strokeWidth="1.5" />
    </svg>
  );
}

export function BrandMark({
  lang,
  compact = false,
  showTagline = false,
}: BrandMarkProps) {
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.62rem',
      }}
    >
      <FairShareEmblem size={compact ? 34 : 38} />
      <div>
        <div
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: compact ? '1.46rem' : '1.62rem',
            fontWeight: 700,
            lineHeight: 1.05,
            letterSpacing: '-0.028em',
            color: 'var(--ink-primary)',
          }}
        >
          FairShare
        </div>
        {showTagline && (
          <div
            style={{
              fontSize: '0.82rem',
              color: 'var(--ink-secondary)',
              lineHeight: 1.35,
              marginTop: '0.12rem',
            }}
          >
            {t(lang, 'brandTagline')}
          </div>
        )}
      </div>
    </div>
  );
}
