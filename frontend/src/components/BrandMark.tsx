import type { Language } from '../types/yojana';
import { t } from '../i18n/translations';

interface BrandMarkProps {
  lang: Language;
  compact?: boolean;
}

/**
 * Original folded-page emblem and bilingual wordmark for Yojana Saathi.
 * Echoes the folded-corner motif used on scheme evidence sheets.
 */
export function BrandMark({ lang, compact = false }: BrandMarkProps) {
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.65rem',
      }}
    >
      <svg
        width={compact ? 30 : 36}
        height={compact ? 30 : 36}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M14 8H40L52 20V54C52 55.6569 50.6569 57 49 57H14C12.3431 57 11 55.6569 11 54V11C11 9.34315 12.3431 8 14 8Z"
          fill="#FDFCF8"
          stroke="#173C32"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d="M40 8V18C40 19.1046 40.8954 20 42 20H52L40 8Z"
          fill="#C98923"
          stroke="#173C32"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <line
          x1="19"
          y1="29"
          x2="43"
          y2="29"
          stroke="#173C32"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <line
          x1="19"
          y1="38"
          x2="38"
          y2="38"
          stroke="#173C32"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <line
          x1="19"
          y1="47"
          x2="30"
          y2="47"
          stroke="#C98923"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </svg>
      <div>
        <div
          className="editorial-heading"
          style={{
            fontSize: compact ? '1.05rem' : '1.22rem',
            lineHeight: 1.2,
          }}
        >
          {t(lang, 'brandName')}
        </div>
        {!compact && (
          <div
            style={{
              fontSize: '0.74rem',
              color: 'var(--ink-secondary)',
              lineHeight: 1.3,
              marginTop: '0.1rem',
            }}
          >
            {t(lang, 'brandTagline')}
          </div>
        )}
      </div>
    </div>
  );
}
