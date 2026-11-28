import { motion, useReducedMotion } from 'motion/react';
import { Check, HelpCircle, X } from 'lucide-react';
import type { EligibilityCondition, Language } from '../types/yojana';
import { getText } from '../types/yojana';
import { t } from '../i18n/translations';

interface EligibilityStampProps {
  lang: Language;
  verdict: 'eligible' | 'needs_info' | 'not_eligible';
  animateKey?: string;
}

/**
 * FairShare SVG rubber-stamp motif: lands with a 180ms thud and 1.5 deg tilt
 * when a verdict is revealed; renders statically under prefers-reduced-motion.
 */
export function EligibilityStamp({
  lang,
  verdict,
  animateKey,
}: EligibilityStampProps) {
  const shouldReduceMotion = useReducedMotion();

  const label =
    verdict === 'eligible'
      ? t(lang, 'stampEligible')
      : verdict === 'needs_info'
        ? t(lang, 'stampNeedsInfo')
        : t(lang, 'stampNotEligible');

  const cls =
    verdict === 'eligible'
      ? 'eligibility-stamp'
      : verdict === 'needs_info'
        ? 'eligibility-stamp eligibility-stamp--needs'
        : 'eligibility-stamp eligibility-stamp--not';

  return (
    <motion.div
      key={animateKey ?? verdict}
      className={cls}
      initial={
        shouldReduceMotion ? false : { scale: 1.18, rotate: -4 }
      }
      animate={{ scale: 1, rotate: -1.5 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: 'easeOut' }}
      aria-label={label}
    >
      {verdict === 'eligible' ? (
        <Check size={14} strokeWidth={2.5} aria-hidden="true" />
      ) : verdict === 'needs_info' ? (
        <HelpCircle size={14} strokeWidth={2.5} aria-hidden="true" />
      ) : (
        <X size={14} strokeWidth={2.5} aria-hidden="true" />
      )}
      <span>{label}</span>
    </motion.div>
  );
}

interface PathProgressStripProps {
  lang: Language;
  conditions: EligibilityCondition[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

/**
 * FairShare "The Path" rule strip: solid connectors for satisfied rules,
 * dotted gold connectors for unconfirmed rules, muted dashed for failed rules.
 */
export function PathProgressStrip({
  lang,
  conditions,
  selectedId,
  onSelect,
}: PathProgressStripProps) {
  return (
    <div
      className="path-strip"
      role="group"
      aria-label={
        lang === 'hi'
          ? 'नियम प्रगति पथ'
          : lang === 'pa'
            ? 'ਨਿਯਮ ਪ੍ਰਗਤੀ ਮਾਰਗ'
            : 'Eligibility rule path'
      }
    >
      {conditions.map((cond, idx) => {
        const isLast = idx === conditions.length - 1;
        const connectorCls =
          cond.status === 'satisfied'
            ? 'path-connector'
            : cond.status === 'unconfirmed'
              ? 'path-connector path-connector--dotted'
              : 'path-connector path-connector--muted';

        return (
          <div
            key={cond.id}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              flex: isLast ? '0 0 auto' : '1 0 auto',
            }}
          >
            <button
              type="button"
              className="path-node-btn"
              aria-pressed={selectedId === cond.id}
              onClick={() => onSelect(cond.id)}
              title={getText(cond.label, lang)}
            >
              {cond.status === 'satisfied' ? (
                <Check size={14} color="var(--eligible)" aria-hidden="true" />
              ) : cond.status === 'failed' ? (
                <X size={14} color="var(--error)" aria-hidden="true" />
              ) : (
                <HelpCircle size={14} color="var(--needs-info)" aria-hidden="true" />
              )}
              <span>
                {lang === 'hi'
                  ? `नियम ${idx + 1}`
                  : lang === 'pa'
                    ? `ਨਿਯਮ ${idx + 1}`
                    : `Rule ${idx + 1}`}
              </span>
            </button>
            {!isLast && <span className={connectorCls} aria-hidden="true" />}
          </div>
        );
      })}
    </div>
  );
}
