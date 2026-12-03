import type { CSSProperties } from 'react';
import { motion, useReducedMotion, type Transition } from 'motion/react';
import { clsx } from 'clsx';

export interface BorderBeamProps {
  /** Size of the traveling light beam in px. */
  size?: number;
  /** Seconds per full perimeter loop. */
  duration?: number;
  /** Initial delay in seconds. */
  delay?: number;
  /** Gradient start color. */
  colorFrom?: string;
  /** Gradient end color. */
  colorTo?: string;
  /** Border stroke width in px. */
  borderWidth?: number;
  /** Optional custom Motion transition. */
  transition?: Transition;
  /** Optional className for the beam element. */
  className?: string;
  /** Optional inline style for the beam element. */
  style?: CSSProperties;
  /** Reverse travel direction. */
  reverse?: boolean;
  /** Initial offset percentage (0-100). */
  initialOffset?: number;
}

export function BorderBeam({
  className,
  size = 64,
  delay = 0,
  duration = 6,
  colorFrom = 'var(--neel)',
  colorTo = 'var(--tri-saffron)',
  borderWidth = 1.5,
  transition,
  style,
  reverse = false,
  initialOffset = 0,
}: BorderBeamProps) {
  const reduceMotion = useReducedMotion();

  return (
    <div
      aria-hidden="true"
      className="border-beam-track"
      style={{ '--beam-border-width': `${borderWidth}px` } as CSSProperties}
    >
      <motion.div
        className={clsx('border-beam-glow', className)}
        style={
          {
            width: size,
            height: size,
            offsetPath: `rect(0 auto auto 0 round ${size}px)`,
            background: `linear-gradient(to left, ${colorFrom}, ${colorTo}, transparent)`,
            ...style,
          } as CSSProperties
        }
        initial={{ offsetDistance: `${initialOffset}%` }}
        animate={
          reduceMotion
            ? { offsetDistance: `${initialOffset}%` }
            : {
                offsetDistance: reverse
                  ? [`${100 - initialOffset}%`, `${-initialOffset}%`]
                  : [`${initialOffset}%`, `${100 + initialOffset}%`],
              }
        }
        transition={
          reduceMotion
            ? { duration: 0 }
            : {
                repeat: Infinity,
                ease: 'linear',
                duration,
                delay: -delay,
                ...transition,
              }
        }
      />
    </div>
  );
}

export default BorderBeam;
