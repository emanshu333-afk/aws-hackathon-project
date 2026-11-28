import { motion } from 'motion/react';
import type { Language } from '../types/yojana';
import { t } from '../i18n/translations';
import {
  ARCH_CX,
  ARCH_PLINTH_Y,
  ARCH_TUBE_CONFIGS,
  ARCH_VIEWBOX_H,
  ARCH_VIEWBOX_W,
  archBandPath,
  archFocalOriginPercent,
  archStepGroovePath,
  archTextTrackPath,
  type ArchJourneyStep,
} from '../utils/archGeometry';

export interface PortalTransitionPayload {
  step: ArchJourneyStep;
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

/**
 * Pure compositor-only (transform + opacity) full-viewport portal zoom takeover
 * matching the warm Taj sunlit sandstone palette (#F6EDE0 / carved stone / engraved bronze ink).
 */
export function ArchPortalOverlay({ lang, transition }: ArchPortalOverlayProps) {
  if (!transition) return null;

  const tube = ARCH_TUBE_CONFIGS.find((c) => c.id === transition.step);
  if (!tube) return null;

  const isSettling = transition.phase === 'settling';
  const label = t(lang, tube.labelKey);
  const displayWord = lang === 'en' ? label.toUpperCase() : label;
  const focal = archFocalOriginPercent(tube);
  const archCenterScreenX =
    transition.svgRect.left + (transition.svgRect.width * ARCH_CX) / ARCH_VIEWBOX_W;
  const archCenterScreenY =
    transition.svgRect.top + (transition.svgRect.height * focal.yPct) / 100;

  const dxToCenter =
    typeof window !== 'undefined' ? window.innerWidth * 0.5 - archCenterScreenX : 0;
  const dyToCenter =
    typeof window !== 'undefined' ? window.innerHeight * 0.5 - archCenterScreenY : 0;

  return (
    <div
      className="arch-portal-overlay"
      aria-hidden="true"
      data-portal-step={transition.step}
      data-portal-phase={transition.phase}
    >
      {/* Pure GPU opacity veil gliding smoothly onto the HD sunlit plaster wall backdrop */}
      <motion.div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: '#DDB584',
          backgroundImage: "url('/wall-texture-hd.png')",
          backgroundSize: 'cover',
          backgroundPosition: 'center top',
          pointerEvents: 'none',
          willChange: 'opacity',
        }}
        initial={{ opacity: 0 }}
        animate={{ opacity: isSettling ? 0 : 1 }}
        transition={
          isSettling
            ? { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
            : { duration: 0.42, delay: 0.04, ease: [0.32, 0, 0.24, 1] }
        }
      />

      {/* Selected Sandstone Arch Expanding Across the Viewport (GPU transform & opacity only) */}
      {transition.svgRect.width > 0 && (
        <motion.div
          style={{
            position: 'absolute',
            left: transition.svgRect.left,
            top: transition.svgRect.top,
            width: transition.svgRect.width,
            height: transition.svgRect.height,
            transformOrigin: `${focal.xPct}% ${focal.yPct}%`,
            pointerEvents: 'none',
            willChange: 'transform, opacity',
          }}
          initial={{
            scale: 1,
            x: 0,
            y: 0,
            opacity: 1,
          }}
          animate={{
            scale: 4.8,
            x: dxToCenter,
            y: dyToCenter,
            opacity: isSettling ? 0 : [1, 1, 0],
          }}
          transition={
            isSettling
              ? { duration: 0.14, ease: 'easeOut' }
              : {
                  duration: 0.48,
                  times: [0, 0.56, 1],
                  ease: [0.22, 1, 0.36, 1],
                }
          }
        >
          <svg
            viewBox={`0 0 ${ARCH_VIEWBOX_W} ${ARCH_VIEWBOX_H}`}
            preserveAspectRatio="xMidYMid slice"
            style={{ width: '100%', height: '100%', overflow: 'visible' }}
          >
            <defs>
              <pattern
                id="portalSandstoneGrain"
                patternUnits="userSpaceOnUse"
                width="256"
                height="256"
              >
                <image href="/sandstone-grain.png" width="256" height="256" />
              </pattern>
              <linearGradient id="portalSandstoneTint" x1="0%" y1="0%" x2="100%" y2="85%">
                <stop offset="0%" stopColor="#F4CE95" stopOpacity="0.45" />
                <stop offset="50%" stopColor="#DDB584" stopOpacity="0.30" />
                <stop offset="100%" stopColor="#A97E4F" stopOpacity="0.45" />
              </linearGradient>
              <path id="portal-zoom-track" d={archTextTrackPath(tube)} />
              <clipPath id="portalPlinthClip">
                <rect x="-240" y="-240" width={ARCH_VIEWBOX_W + 480} height={ARCH_PLINTH_Y + 240} />
              </clipPath>
            </defs>

            <path
              d={archBandPath(tube)}
              fill="url(#portalSandstoneGrain)"
            />
            <path
              d={archBandPath(tube)}
              fill="url(#portalSandstoneTint)"
              stroke="#9E7244"
              strokeWidth="1.6"
            />
            <path
              d={archStepGroovePath(tube)}
              fill="none"
              stroke="#7D5535"
              strokeWidth="2.8"
            />

            <g clipPath="url(#portalPlinthClip)">
              <motion.text
                fill="#3A2619"
                fontFamily="var(--font-sans)"
                fontSize={tube.fontSize}
                fontWeight={600}
                dominantBaseline="central"
                letterSpacing={lang === 'en' ? '0.13em' : '0.02em'}
                initial={{ opacity: 1 }}
                animate={{ opacity: 0 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
              >
                <textPath href="#portal-zoom-track" startOffset="50%" textAnchor="middle">
                  {displayWord}
                </textPath>
              </motion.text>
            </g>
          </svg>
        </motion.div>
      )}
    </div>
  );
}
