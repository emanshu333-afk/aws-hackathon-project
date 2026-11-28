import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import type { Language } from '../types/yojana';
import { t } from '../i18n/translations';
import {
  ARCH_CX,
  ARCH_PLINTH_Y,
  ARCH_TUBE_CONFIGS,
  ARCH_VIEWBOX_H,
  ARCH_VIEWBOX_W,
  archBandPath,
  archTextTrackPath,
  estimateArchTrackPx,
  type ArchJourneyStep,
} from '../utils/archGeometry';

export type { ArchJourneyStep };

interface TravertineArchStageProps {
  lang: Language;
  activePortalStep?: ArchJourneyStep | null;
  onSelectTube?: (step: ArchJourneyStep, svgRect: DOMRect | null) => void;
  onOpenScamDetector?: () => void;
  onOpenEligibility?: () => void;
  onOpenDocuments?: () => void;
  onOpenExploreSchemes?: () => void;
  onOpenChatbot: () => void;
}

export function TravertineArchStage({
  lang,
  activePortalStep = null,
  onSelectTube,
  onOpenScamDetector,
  onOpenEligibility,
  onOpenDocuments,
  onOpenExploreSchemes,
  onOpenChatbot,
}: TravertineArchStageProps) {
  const shouldReduceMotion = useReducedMotion();
  const [hoveredStep, setHoveredStep] = useState<ArchJourneyStep | null>(null);
  const [puckPressed, setPuckPressed] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const measureRefs = useRef<Record<string, SVGTextElement | null>>({});
  const [tileWidths, setTileWidths] = useState<Record<string, number>>({});

  const fallbackActions: Record<ArchJourneyStep, (() => void) | undefined> = {
    scam: onOpenScamDetector,
    eligibility: onOpenEligibility,
    documents: onOpenDocuments,
    explore: onOpenExploreSchemes,
  };

  const triggerTube = (step: ArchJourneyStep) => {
    const rect = svgRef.current ? svgRef.current.getBoundingClientRect() : null;
    if (onSelectTube) {
      onSelectTube(step, rect);
    } else {
      fallbackActions[step]?.();
    }
  };

  useEffect(() => {
    const compute = () => {
      const next: Record<string, number> = {};
      for (const tube of ARCH_TUBE_CONFIGS) {
        const node = measureRefs.current[tube.id];
        if (node && typeof node.getComputedTextLength === 'function') {
          const w = node.getComputedTextLength();
          if (w > 24) next[tube.id] = w;
        }
      }
      if (Object.keys(next).length > 0) {
        setTileWidths(next);
      }
    };

    compute();
    if (typeof document !== 'undefined' && 'fonts' in document) {
      void document.fonts.ready.then(compute);
    }
  }, [lang]);

  const isTransitioning = activePortalStep !== null;
  const orbCx = ARCH_CX;
  const orbCy = 528;

  return (
    <aside
      className="arch-stage-panel"
      aria-label={t(lang, 'archOpenChatbot')}
      style={{
        transform: isTransitioning ? 'scale(0.975)' : 'scale(1)',
        opacity: isTransitioning ? 0.28 : 1,
        transition: shouldReduceMotion
          ? 'none'
          : 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease',
      }}
    >
      <div className="arch-sculpture-frame">
        {/* Interactive Transparent Overlay Aligned 1:1 With High-Resolution 2460x760 HD Panorama */}
        <svg
          ref={svgRef}
          className="arch-sculpture-svg"
          viewBox={`0 0 ${ARCH_VIEWBOX_W} ${ARCH_VIEWBOX_H}`}
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            <clipPath id="abovePlinthClip">
              <rect x="0" y="0" width={ARCH_VIEWBOX_W} height={ARCH_PLINTH_Y - 3} />
            </clipPath>

            {ARCH_TUBE_CONFIGS.map((tube) => (
              <path key={tube.trackId} id={tube.trackId} d={archTextTrackPath(tube)} />
            ))}
          </defs>

          {/* Offscreen Hidden Measurement Specimen for Seamless Pixel-Exact Tile Looping */}
          <g opacity="0" pointerEvents="none" aria-hidden="true">
            {ARCH_TUBE_CONFIGS.map((tube) => {
              const label = t(lang, tube.labelKey);
              const displayWord = lang === 'en' ? label.toUpperCase() : label;
              const chunk = `${displayWord}\u00A0\u00A0\u00B7\u00A0\u00A0`;
              return (
                <text
                  key={tube.id}
                  ref={(el) => {
                    measureRefs.current[tube.id] = el;
                  }}
                  x="-9999"
                  y="-9999"
                  fontFamily="var(--font-sans)"
                  fontSize={tube.fontSize}
                  fontWeight={600}
                  letterSpacing={lang === 'en' ? '0.12em' : '0.02em'}
                >
                  {chunk}
                </text>
              );
            })}
          </g>

          {/* 4 Stepped Interactive Engraved Sandstone Channels */}
          {ARCH_TUBE_CONFIGS.map((tube) => {
            const isHovered = hoveredStep === tube.id;
            const isHandedOffToPortal = activePortalStep === tube.id;
            const label = t(lang, tube.labelKey);
            const displayWord = lang === 'en' ? label.toUpperCase() : label;
            const chunk = `${displayWord}\u00A0\u00A0\u00B7\u00A0\u00A0`;
            const tilePx = tileWidths[tube.id] ?? 185;
            const neededRepeats = Math.max(
              6,
              Math.ceil((estimateArchTrackPx(tube) + tilePx * 2) / tilePx)
            );
            const continuousText = Array.from({ length: neededRepeats }, () => chunk).join('');
            const stepDurSec = Number((tilePx / 34).toFixed(2));
            const bandD = archBandPath(tube);

            return (
              <g
                key={tube.id}
                role="button"
                tabIndex={0}
                aria-label={label}
                className="arch-tube-btn"
                style={{ opacity: isHandedOffToPortal ? 0 : 1 }}
                onMouseEnter={() => setHoveredStep(tube.id)}
                onMouseLeave={() => setHoveredStep(null)}
                onFocus={() => setHoveredStep(tube.id)}
                onBlur={() => setHoveredStep(null)}
                onClick={() => triggerTube(tube.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    triggerTube(tube.id);
                  }
                }}
              >
                {/* Warm sunlit interactive overlay on real textured sandstone arch */}
                <path
                  d={bandD}
                  fill={isHovered ? 'rgba(255, 246, 224, 0.24)' : 'rgba(255, 248, 232, 0.001)'}
                  stroke={isHovered ? 'rgba(179, 71, 33, 0.58)' : 'transparent'}
                  strokeWidth={1.6}
                />

                <g clipPath="url(#abovePlinthClip)" aria-hidden="true">
                  {/* Subtle chisel edge highlight underneath bronze glyphs */}
                  {!shouldReduceMotion && (
                    <text
                      fill="#FFF5E4"
                      opacity={0.34}
                      dy={0.7}
                      fontFamily="var(--font-sans)"
                      fontSize={tube.fontSize}
                      fontWeight={600}
                      dominantBaseline="central"
                      letterSpacing={lang === 'en' ? '0.12em' : '0.02em'}
                    >
                      <textPath href={`#${tube.trackId}`} startOffset={-tilePx}>
                        {continuousText}
                        <animate
                          attributeName="startOffset"
                          from={-tilePx}
                          to={0}
                          dur={`${stepDurSec}s`}
                          repeatCount="indefinite"
                        />
                      </textPath>
                    </text>
                  )}

                  {/* Engraved Bronze-Espresso Lettering */}
                  <text
                    fill={isHovered ? '#8F2E0E' : '#3A2619'}
                    opacity={isHovered ? 1 : 0.92}
                    fontFamily="var(--font-sans)"
                    fontSize={tube.fontSize}
                    fontWeight={600}
                    dominantBaseline="central"
                    letterSpacing={lang === 'en' ? '0.12em' : '0.02em'}
                  >
                    {shouldReduceMotion ? (
                      <textPath
                        href={`#${tube.trackId}`}
                        startOffset="50%"
                        textAnchor="middle"
                      >
                        {`${displayWord}  ·  ${displayWord}`}
                      </textPath>
                    ) : (
                      <textPath href={`#${tube.trackId}`} startOffset={-tilePx}>
                        {continuousText}
                        <animate
                          attributeName="startOffset"
                          from={-tilePx}
                          to={0}
                          dur={`${stepDurSec}s`}
                          repeatCount="indefinite"
                        />
                      </textPath>
                    )}
                  </text>
                </g>
              </g>
            );
          })}

          {/* Subtle CSS Pulse Ring over Sculpted Terracotta AI Medallion */}
          <g
            transform={puckPressed ? 'translate(0, 1.5)' : undefined}
            pointerEvents="none"
          >
            <circle
              className="arch-orb-pulse"
              cx={orbCx}
              cy={orbCy}
              r="49"
              fill="none"
              stroke="#FCE7C7"
              strokeWidth="1.4"
              strokeDasharray="3 4"
              style={{ transformOrigin: `${orbCx}px ${orbCy}px` }}
            />
          </g>
        </svg>

        {/* Tactile Accessible Overlay Hit-Target over Terracotta Medallion */}
        <button
          type="button"
          className="arch-puck-hitbox"
          aria-label={t(lang, 'archOpenChatbot')}
          onMouseDown={() => setPuckPressed(true)}
          onMouseUp={() => setPuckPressed(false)}
          onMouseLeave={() => setPuckPressed(false)}
          onClick={onOpenChatbot}
        />

        <button
          type="button"
          className="arch-explore-label"
          onClick={onOpenChatbot}
        >
          <span>{t(lang, 'archOpenChatbot')}</span>
        </button>
      </div>
    </aside>
  );
}
