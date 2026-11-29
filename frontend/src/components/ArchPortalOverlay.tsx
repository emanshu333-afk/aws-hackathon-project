import { motion } from 'motion/react';
import type { Language } from '../types/yojana';
import { t } from '../i18n/translations';
import { SERVICE_STEPS, type ArchJourneyStep } from '../utils/archGeometry';

export interface PortalTransitionPayload {
  step: ArchJourneyStep;
  /** Bounding box of the service tile that was pressed. */
  svgRect: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
  phase: 'zooming' | 'settling';
}

interface ArchPortalOverlayProps {
  lang: Language;
  transition: PortalTransitionPayload | null;
}

const EASE = [0.2, 0.8, 0.2, 1] as const;

/**
 * Service-tile expansion: the pressed tile grows into a full sheet (clip-path only),
 * the next page mounts underneath, then the sheet fades away.
 */
export function ArchPortalOverlay({ lang, transition }: ArchPortalOverlayProps) {
  if (!transition) return null;

  const service = SERVICE_STEPS.find((s) => s.id === transition.step);
  if (!service) return null;

  const isSettling = transition.phase === 'settling';
  const vw = typeof window !== 'undefined' ? window.innerWidth : 0;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 0;
  const r = transition.svgRect;
  const top = Math.max(0, r.top);
  const left = Math.max(0, r.left);
  const right = Math.max(0, vw - (r.left + r.width));
  const bottom = Math.max(0, vh - (r.top + r.height));
  const from = `inset(${top}px ${right}px ${bottom}px ${left}px round 14px)`;
  const to = 'inset(0px 0px 0px 0px round 0px)';

  return (
    <div
      className="arch-portal-overlay"
      aria-hidden="true"
      data-portal-step={transition.step}
      data-portal-phase={transition.phase}
    >
      <motion.div
        className="portal-sheet"
        initial={{ clipPath: from, opacity: 1 }}
        animate={{ clipPath: to, opacity: isSettling ? 0 : 1 }}
        transition={
          isSettling
            ? { opacity: { duration: 0.14, ease: [0.4, 0, 1, 1] } }
            : { clipPath: { duration: 0.24, ease: EASE } }
        }
      >
        <motion.div
          className="portal-label"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: isSettling ? 0 : 1, y: 0 }}
          transition={{ duration: 0.15, delay: isSettling ? 0 : 0.06, ease: EASE }}
        >
          {t(lang, service.labelKey)}
        </motion.div>
      </motion.div>
    </div>
  );
}
