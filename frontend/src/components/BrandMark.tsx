import { motion, useReducedMotion } from 'motion/react';
import type { Language } from '../types/yojana';
import { t } from '../i18n/translations';

interface BrandMarkProps {
  lang: Language;
  compact?: boolean;
  animated?: boolean;
  showTagline?: boolean;
}

/**
 * Original FairShare path emblem: one continuous stroke splitting into
 * two equal shares, rejoining into a verification tick, and ending at a gold dot.
 * Wordmark remains "FairShare" in Latin script across every language.
 */
export function BrandMark({
  lang,
  compact = false,
  animated = false,
  showTagline = false,
}: BrandMarkProps) {
  const shouldReduceMotion = useReducedMotion();
  const animatePath = animated && !shouldReduceMotion;

  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.55rem',
      }}
    >
      <svg
        width={compact ? 28 : 34}
        height={compact ? 28 : 34}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="13"
          fill="#FDFCF8"
          stroke="#B6C4B9"
          strokeWidth="2"
        />
        <motion.path
          d="M11 32H21C24 22 30 22 33 32M21 32C24 42 30 42 33 32L39 38L49 23"
          stroke="#173C32"
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={animatePath ? { pathLength: 0 } : false}
          animate={{ pathLength: 1 }}
          transition={{ duration: animatePath ? 0.55 : 0, ease: 'easeOut' }}
        />
        <motion.circle
          cx="51"
          cy="21"
          r="4.2"
          fill="#C98923"
          initial={animatePath ? { scale: 0, opacity: 0 } : false}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: animatePath ? 0.2 : 0, delay: animatePath ? 0.4 : 0 }}
        />
      </svg>
      <div>
        <div
          className="editorial-heading"
          style={{
            fontSize: compact ? '1.08rem' : '1.22rem',
            lineHeight: 1.15,
            fontFamily: 'var(--font-serif)',
          }}
        >
          FairShare
        </div>
        {showTagline && (
          <div
            style={{
              fontSize: '0.76rem',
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
