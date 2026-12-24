import clsx from 'clsx';
import { useEffect, useRef } from 'react';

import { useReducedMotion } from '@/hooks/use-reduced-motion';

import { LOOP_MS, loopFrame } from './mark-motion';
import { paintMark, sizeCanvas } from './paint-mark';

/**
 * The loader inside a page: the mark, forever turning into each sport on its way round. It stands
 * in a skeleton where a picture is on its way; words keep their skeleton bars. It's all in the
 * text colour, without the gold, since nothing here needs attention. With reduced motion it stands
 * still.
 */
export function SportLoader({
  size = 96,
  ahead = 0,
  className,
}: {
  size?: number;
  /** How many sports ahead of the others it is, for a row of them. */
  ahead?: number;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    sizeCanvas(canvas, size);
    // Live: the colour follows the theme.
    const style = getComputedStyle(canvas);
    const paint = (ms: number) => paintMark(ctx, loopFrame(ms + (ahead * LOOP_MS) / 4), { ink: style.color, gold: style.color });
    if (reduced) {
      paint(0);
      return;
    }
    let frame = 0;
    const step = (now: number) => {
      paint(now);
      frame = requestAnimationFrame(step);
    };
    // Off screen it waits.
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting) frame = requestAnimationFrame(step);
    });
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [size, ahead, reduced]);
  return <canvas ref={ref} aria-hidden className={clsx('text-ink-3', className)} style={{ width: size, height: size }} />;
}
