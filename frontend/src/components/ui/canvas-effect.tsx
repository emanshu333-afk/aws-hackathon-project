import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';

export interface CanvasRevealEffectProps {
  /** 0.1 - slower, 1.0+ - faster */
  animationSpeed?: number;
  opacities?: number[];
  colors?: number[][];
  containerClassName?: string;
  dotSize?: number;
  totalSize?: number;
}

/**
 * Lightweight 2D canvas dot-matrix reveal effect inspired by the shader DotMatrix.
 * Respects prefers-reduced-motion and safely no-ops in non-canvas environments (e.g. jsdom).
 */
export function CanvasRevealEffect({
  animationSpeed = 0.6,
  opacities = [0.18, 0.22, 0.28, 0.35, 0.42, 0.52, 0.65, 0.78, 0.88, 1],
  colors = [
    [31, 45, 230],
    [15, 118, 110],
    [232, 121, 43],
  ],
  containerClassName = '',
  dotSize = 2.5,
  totalSize = 10,
}: CanvasRevealEffectProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      return;
    }
    if (!ctx) return;

    const palette = colors.length > 0 ? colors : [[31, 45, 230]];
    let rafId = 0;
    let startTime = performance.now();
    let lastDraw = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      const width = parent ? parent.clientWidth : canvas.clientWidth;
      const height = parent ? parent.clientHeight : canvas.clientHeight;
      if (width <= 0 || height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (ro && canvas.parentElement) ro.observe(canvas.parentElement);

    const hash = (x: number, y: number, seed: number) => {
      const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
      return n - Math.floor(n);
    };

    const renderFrame = (now: number) => {
      const parent = canvas.parentElement;
      const width = parent ? parent.clientWidth : canvas.clientWidth;
      const height = parent ? parent.clientHeight : canvas.clientHeight;
      if (width <= 0 || height <= 0 || !ctx) {
        if (!shouldReduceMotion) rafId = requestAnimationFrame(renderFrame);
        return;
      }

      if (!shouldReduceMotion && now - lastDraw < 33) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }
      lastDraw = now;

      const elapsed = shouldReduceMotion ? 10 : (now - startTime) / 1000;
      const speedFactor = Math.max(0.1, animationSpeed);
      ctx.clearRect(0, 0, width, height);

      const cols = Math.ceil(width / totalSize);
      const rows = Math.ceil(height / totalSize);
      const cx = cols / 2;
      const cy = rows / 2;
      const stepTime = Math.floor(elapsed * 2.2 * speedFactor);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const dist = Math.hypot(c - cx, r - cy);
          const showOffset = hash(c, r, 1);
          const introOffset = dist * 0.015 + showOffset * 0.22;
          if (introOffset > elapsed * speedFactor) continue;

          const shimmerSeed = stepTime + Math.floor(showOffset * 12);
          const opIdx = Math.min(
            opacities.length - 1,
            Math.floor(hash(c, r, shimmerSeed) * opacities.length)
          );
          const alpha = opacities[opIdx] ?? 0.35;
          const color = palette[Math.floor(showOffset * palette.length) % palette.length];
          const burst = elapsed * speedFactor - introOffset < 0.14 ? 1.25 : 1;

          ctx.fillStyle = `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${Math.min(1, alpha * burst)})`;
          ctx.fillRect(
            c * totalSize + (totalSize - dotSize) * 0.5,
            r * totalSize + (totalSize - dotSize) * 0.5,
            dotSize,
            dotSize
          );
        }
      }

      if (!shouldReduceMotion) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [animationSpeed, colors, dotSize, opacities, shouldReduceMotion, totalSize]);

  return (
    <div className={`canvas-reveal-wrap ${containerClassName}`.trim()} aria-hidden="true">
      <canvas ref={canvasRef} className="canvas-reveal-canvas" />
    </div>
  );
}
