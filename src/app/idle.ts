/**
 * Runs `work` once the page has finished its first load and the browser has a quiet moment, so
 * background fetches never compete with the hero's fly-in. Returns a cancel function.
 */
export function whenIdle(work: () => void, delayMs = 2500): () => void {
  let idle: number | undefined;
  const timer = window.setTimeout(() => {
    if ('requestIdleCallback' in window) idle = window.requestIdleCallback(work, { timeout: 4000 });
    else work();
  }, delayMs);
  return () => {
    window.clearTimeout(timer);
    if (idle !== undefined) window.cancelIdleCallback(idle);
  };
}
