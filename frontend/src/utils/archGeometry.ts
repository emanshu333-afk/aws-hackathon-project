import type { TranslationKey } from '../i18n/translations';

export type ArchJourneyStep = 'scam' | 'eligibility' | 'documents' | 'explore';

export interface ArchTubeGeometry {
  id: ArchJourneyStep;
  trackId: string;
  labelKey: TranslationKey;
  rOuter: number;
  rInner: number;
  rxTrack: number;
  ryTrack: number;
  fontSize: number;
}

export const ARCH_VIEWBOX_W = 2460;
export const ARCH_VIEWBOX_H = 760;
export const ARCH_CX = 1230;
export const ARCH_SPRING_Y = 406;
export const ARCH_PLINTH_Y = 509;
export const ARCH_HIDDEN_BOTTOM = 940;
export const ARCH_Y_SCALE = 0.985;

/**
 * Coordinates calibrated 1:1 to high-resolution 2460x760 HD panoramic pavilion
 * (/taj-pavilion-panoramic.png, centered at cx = 1230, springY = 406).
 */
export const ARCH_TUBE_CONFIGS: ArchTubeGeometry[] = [
  {
    id: 'scam',
    trackId: 'arch-track-scam',
    labelKey: 'archStepProfile',
    rOuter: 270,
    rInner: 220,
    rxTrack: 245,
    ryTrack: 241,
    fontSize: 14.8,
  },
  {
    id: 'eligibility',
    trackId: 'arch-track-eligibility',
    labelKey: 'archStepEligibility',
    rOuter: 220,
    rInner: 171,
    rxTrack: 195,
    ryTrack: 190,
    fontSize: 14.0,
  },
  {
    id: 'documents',
    trackId: 'arch-track-documents',
    labelKey: 'archStepDocuments',
    rOuter: 171,
    rInner: 133,
    rxTrack: 151,
    ryTrack: 144,
    fontSize: 12.8,
  },
  {
    id: 'explore',
    trackId: 'arch-track-explore',
    labelKey: 'archStepApply',
    rOuter: 133,
    rInner: 96,
    rxTrack: 114,
    ryTrack: 100,
    fontSize: 11.4,
  },
];

export function archBandPath(tube: ArchTubeGeometry): string {
  const rxO = tube.rOuter;
  const ryO = tube.rOuter * ARCH_Y_SCALE;
  const rxI = tube.rInner;
  const ryI = tube.rInner * (tube.id === 'explore' ? 0.92 : ARCH_Y_SCALE);
  return [
    `M ${ARCH_CX - rxO} ${ARCH_PLINTH_Y}`,
    `L ${ARCH_CX - rxO} ${ARCH_SPRING_Y}`,
    `A ${rxO} ${ryO} 0 0 1 ${ARCH_CX + rxO} ${ARCH_SPRING_Y}`,
    `L ${ARCH_CX + rxO} ${ARCH_PLINTH_Y}`,
    `L ${ARCH_CX + rxI} ${ARCH_PLINTH_Y}`,
    `L ${ARCH_CX + rxI} ${ARCH_SPRING_Y}`,
    `A ${rxI} ${ryI} 0 0 0 ${ARCH_CX - rxI} ${ARCH_SPRING_Y}`,
    `L ${ARCH_CX - rxI} ${ARCH_PLINTH_Y}`,
    'Z',
  ].join(' ');
}

export function archStepGroovePath(tube: ArchTubeGeometry): string {
  const rxI = tube.rInner;
  const ryI = tube.rInner * (tube.id === 'explore' ? 0.92 : ARCH_Y_SCALE);
  return [
    `M ${ARCH_CX - rxI} ${ARCH_PLINTH_Y}`,
    `L ${ARCH_CX - rxI} ${ARCH_SPRING_Y}`,
    `A ${rxI} ${ryI} 0 0 1 ${ARCH_CX + rxI} ${ARCH_SPRING_Y}`,
    `L ${ARCH_CX + rxI} ${ARCH_PLINTH_Y}`,
  ].join(' ');
}

export function archTextTrackPath(tube: ArchTubeGeometry): string {
  const { rxTrack, ryTrack } = tube;
  return [
    `M ${ARCH_CX - rxTrack} ${ARCH_HIDDEN_BOTTOM}`,
    `L ${ARCH_CX - rxTrack} ${ARCH_SPRING_Y}`,
    `A ${rxTrack} ${ryTrack} 0 0 1 ${ARCH_CX + rxTrack} ${ARCH_SPRING_Y}`,
    `L ${ARCH_CX + rxTrack} ${ARCH_HIDDEN_BOTTOM}`,
  ].join(' ');
}

export function estimateArchTrackPx(tube: ArchTubeGeometry): number {
  const arcHalf = Math.PI * (0.5 * (tube.rxTrack + tube.ryTrack));
  return 2 * (ARCH_HIDDEN_BOTTOM - ARCH_SPRING_Y) + arcHalf;
}

/** Focal point inside the arch curve (in viewBox %) used as zoom origin */
export function archFocalOriginPercent(tube: ArchTubeGeometry): { xPct: number; yPct: number } {
  const rMid = (tube.rOuter + tube.rInner) * 0.5;
  const archCenterY = ARCH_SPRING_Y - rMid * 0.45;
  return {
    xPct: (ARCH_CX / ARCH_VIEWBOX_W) * 100,
    yPct: (archCenterY / ARCH_VIEWBOX_H) * 100,
  };
}
