import { useEffect, useState } from 'react';

/**
 * The current time, re-rendering every `intervalMs`. Aligned to the wall clock, so a 1-second
 * clock ticks on the second rather than drifting. While the tab is hidden it stops ticking (nobody
 * can see it, and a laptop on battery shouldn't redraw clocks for nothing), and catches up the
 * moment the tab is shown again.
 */
export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(tick, intervalMs - (Date.now() % intervalMs));
    };
    const tick = () => {
      if (document.hidden) return;
      setNow(new Date());
      schedule();
    };
    const onVisibility = () => {
      if (document.hidden) {
        clearTimeout(timer);
        return;
      }
      setNow(new Date());
      schedule();
    };
    schedule();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [intervalMs]);
  return now;
}
