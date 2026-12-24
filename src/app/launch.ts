import { useEffect, useSyncExternalStore } from 'react';

// Only its type: the opening itself is already running, from the script in index.html.
import type { LaunchIntro } from '@/components/brand/launch-intro';

/** The loader over the page while the app starts. Without it, everything below acts as if it had left. */
const intro: LaunchIntro | undefined = window.launchIntro;

/** Runs `start` once the loader is moving by itself, since starting the app keeps the page busy. */
export function whenLoaderMoves(start: () => void) {
  if (intro) void intro.moving.then(start);
  else start();
}

/** What the first screen is still waiting for. */
const waits = new Set<symbol>();

/**
 * Keeps the loader over the page going while `waiting`, for what the first screen can't open
 * without. Once nothing on the page is waiting any more, the loader comes to its end and leaves.
 */
export function useLoaderWait(waiting: boolean) {
  useEffect(() => {
    if (!intro || intro.left) return;
    intro.here();
    // A moment later, so a part of the screen that only appears now can still say it's waiting too.
    const settle = () => setTimeout(() => waits.size === 0 && intro.ready(), 100);
    if (!waiting) {
      settle();
      return;
    }
    const wait = Symbol();
    waits.add(wait);
    return () => {
      waits.delete(wait);
      settle();
    };
  }, [waiting]);
}

const subscribe = (onChange: () => void) => intro?.onLeave(onChange) ?? (() => {});

/** False while the loader still covers the page, so what the page opens with can wait to be seen. */
export const useLaunched = () => useSyncExternalStore(subscribe, () => !intro || intro.left);
