// Ballmac UI: Glow Border (adapted for FairShare's Vite + CSS-token stack).
import * as React from 'react';
import { clsx } from 'clsx';
import { useReducedMotion } from 'motion/react';

export type GlowBorderProps = React.ComponentProps<'div'> & {
  /** Seconds for one full rotation of the gradient. */
  duration?: number;
  /** Border thickness in pixels. */
  width?: number;
  /** Outer corner radius in pixels; the content's radius is reduced by `width` so the ring stays even. */
  radius?: number;
  /** Colors of the moving arc, as CSS colors or variables. */
  colors?: string[];
  /** How much of the ring the arc covers, 0 to 1. Use 1 for a continuous gradient ring. */
  arc?: number;
  /** Strength of the soft outer glow, 0 to 1. */
  glow?: number;
  /** Class names for the inner content surface. */
  contentClassName?: string;
};

const ANGLE = '--glow-border-angle';

let registered = false;
/** Registers the angle as a typed property so browsers can interpolate it; returns false if unsupported. */
function registerAngle() {
  if (registered) return true;
  if (typeof CSS === 'undefined' || !('registerProperty' in CSS)) return false;
  try {
    CSS.registerProperty({
      name: ANGLE,
      syntax: '<angle>',
      inherits: true,
      initialValue: '0deg',
    });
  } catch {
    // Already registered (hot reload, a second copy of this file): still usable.
  }
  registered = true;
  return true;
}

function gradientFor(colors: string[], arc: number) {
  if (arc >= 1) {
    return `conic-gradient(from var(${ANGLE}), ${[...colors, colors[0]].join(', ')})`;
  }
  const span = Math.max(0.05, arc) * 100;
  const step = span / (colors.length + 1);
  const stops = colors.map((c, i) => `${c} ${(step * (i + 1)).toFixed(2)}%`);
  return `conic-gradient(from var(${ANGLE}), transparent 0%, ${stops.join(', ')}, transparent ${span.toFixed(2)}%, transparent 100%)`;
}

export function GlowBorder({
  duration = 5,
  width = 1.5,
  radius = 16,
  colors = ['var(--neel)', 'var(--tri-saffron)', 'var(--tri-green)', 'var(--neel)'],
  arc = 0.55,
  glow = 0.35,
  contentClassName,
  className,
  style,
  children,
  ...props
}: GlowBorderProps) {
  const rootRef = React.useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  React.useEffect(() => {
    const root = rootRef.current;
    if (
      !root ||
      reduceMotion ||
      !registerAngle() ||
      typeof root.animate !== 'function'
    ) {
      return;
    }
    const animation = root.animate(
      [{ [ANGLE]: '0deg' }, { [ANGLE]: '360deg' }],
      {
        duration: duration * 1000,
        iterations: Infinity,
        easing: 'linear',
      }
    );
    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(([entry]) => {
            if (entry?.isIntersecting) animation.play();
            else animation.pause();
          })
        : null;
    observer?.observe(root);
    return () => {
      observer?.disconnect();
      animation.cancel();
    };
  }, [duration, reduceMotion]);

  const background = gradientFor(colors, arc);

  return (
    <div
      ref={rootRef}
      data-slot="glow-border"
      className={clsx('glow-border-root', className)}
      style={
        {
          borderRadius: radius,
          padding: width,
          [ANGLE]: '40deg',
          ...style,
        } as React.CSSProperties
      }
      {...props}
    >
      {glow > 0 && (
        <span
          aria-hidden="true"
          data-slot="glow-border-glow"
          className="glow-border-glow"
          style={{ background, opacity: glow }}
        />
      )}
      <span aria-hidden="true" data-slot="glow-border-ring" className="glow-border-ring">
        <span className="glow-border-ring-arc" style={{ background }} />
      </span>
      <div
        data-slot="glow-border-content"
        className={clsx('glow-border-content', contentClassName)}
        style={{ borderRadius: Math.max(0, radius - width) }}
      >
        {children}
      </div>
    </div>
  );
}

export default GlowBorder;
