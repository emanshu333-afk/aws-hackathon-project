import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Language } from '../types/yojana';
import { t } from '../i18n/translations';

export interface TourStepDef {
  id: string;
  targetSelector: string;
  titleKey: 'tourStep1Title' | 'tourStep2Title' | 'tourStep3Title';
  bodyKey: 'tourStep1Body' | 'tourStep2Body' | 'tourStep3Body';
}

const TOUR_STEPS: TourStepDef[] = [
  {
    id: 'matches',
    targetSelector: '[data-tour-anchor="matches"]',
    titleKey: 'tourStep1Title',
    bodyKey: 'tourStep1Body',
  },
  {
    id: 'documents',
    targetSelector: '[data-tour-anchor="documents"]',
    titleKey: 'tourStep2Title',
    bodyKey: 'tourStep2Body',
  },
  {
    id: 'guide',
    targetSelector: '[data-tour-anchor="guide"]',
    titleKey: 'tourStep3Title',
    bodyKey: 'tourStep3Body',
  },
];

interface OnboardingTourProps {
  open: boolean;
  lang: Language;
  onClose: (completed: boolean) => void;
  returnFocusTo?: HTMLElement | null;
}

export function OnboardingTour({
  open,
  lang,
  onClose,
  returnFocusTo,
}: OnboardingTourProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [coords, setCoords] = useState<{ top: number; left: number }>({
    top: 96,
    left: 260,
  });
  const cardRef = useRef<HTMLDivElement>(null);

  const currentStep = TOUR_STEPS[stepIdx];

  useEffect(() => {
    if (!open) {
      setStepIdx(0);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useLayoutEffect(() => {
    if (!open) return;

    const cleanups: Array<() => void> = [];
    const isMobile = window.innerWidth <= 820;
    const rawTarget =
      (isMobile
        ? document.querySelector<HTMLElement>(
            `[data-tour-anchor="mobile-${currentStep.id}"]`
          )
        : null) ??
      document.querySelector<HTMLElement>(currentStep.targetSelector) ??
      null;
    const target =
      rawTarget && rawTarget.getClientRects().length > 0 ? rawTarget : null;

    if (target) {
      target.classList.add('tour-highlight-target');
      cleanups.push(() => target.classList.remove('tour-highlight-target'));

      target.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'auto'
          : 'smooth',
        block: isMobile ? 'start' : 'center',
      });

      const updatePos = () => {
        const rect = target.getBoundingClientRect();
        const cardWidth = 380;
        const left = Math.min(
          Math.max(16, rect.left),
          Math.max(16, window.innerWidth - cardWidth - 16)
        );
        const top = Math.min(
          Math.max(76, rect.bottom + 12),
          Math.max(76, window.innerHeight - 250)
        );
        setCoords({ top, left });
      };

      updatePos();
      window.addEventListener('resize', updatePos);
      cleanups.push(() => window.removeEventListener('resize', updatePos));
    }

    cardRef.current?.focus();

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [open, currentStep]);

  const handleFinishOrSkip = (completed: boolean) => {
    onClose(completed);
    window.setTimeout(() => {
      returnFocusTo?.focus();
    }, 0);
  };

  if (!open) return null;

  const isFirst = stepIdx === 0;
  const isLast = stepIdx === TOUR_STEPS.length - 1;
  const counterLabel = t(lang, 'tourStepCount')
    .replace('{current}', String(stepIdx + 1))
    .replace('{total}', String(TOUR_STEPS.length));

  return (
    <div
      ref={cardRef}
      role="dialog"
      aria-labelledby="tour-step-title"
      aria-describedby="tour-step-body"
      tabIndex={-1}
      className="tour-card"
      style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
          marginBottom: '0.45rem',
        }}
      >
        <span className="badge badge-marigold">{counterLabel}</span>
        <button
          type="button"
          className="btn btn-ghost"
          style={{ minHeight: '34px', padding: '0.25rem 0.6rem', fontSize: '0.84rem' }}
          onClick={() => handleFinishOrSkip(false)}
        >
          {t(lang, 'tourSkip')}
        </button>
      </div>

      <h2
        id="tour-step-title"
        style={{ fontSize: '1.12rem', marginBottom: '0.4rem' }}
      >
        {t(lang, currentStep.titleKey)}
      </h2>
      <p
        id="tour-step-body"
        style={{
          fontSize: '0.94rem',
          color: 'var(--ink-secondary)',
          marginBottom: '1rem',
        }}
      >
        {t(lang, currentStep.bodyKey)}
      </p>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
        }}
      >
        <button
          type="button"
          className="btn btn-ghost"
          disabled={isFirst}
          onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
        >
          {t(lang, 'tourBack')}
        </button>
        {isLast ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => handleFinishOrSkip(true)}
          >
            {t(lang, 'tourFinish')}
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1))}
          >
            {t(lang, 'tourNext')}
          </button>
        )}
      </div>
    </div>
  );
}
