/**
 * GameTime opening, which is also its loader while it starts: the same one as the phone app's. A
 * still F1 tire rolls through every sport and back, round after round for as long as the app is
 * getting ready: at least once, so every start shows them all. The first time the tire comes up
 * after that, one of its spokes goes on alone as the clock's hand and makes the logo, and that
 * fades to the app. It's in motion on every frame. A click or a key skips it. With reduced motion
 * the logo simply shows until the app is ready.
 *
 * This isn't part of the app's own code. vite.config.ts writes it into index.html, so it's moving
 * while that code is still on its way. And it draws from a worker (this same script, run a second
 * time), because starting the app and its 3D map keeps the page busy for most of a second at a time,
 * and anything the page drew itself would stand still. The app's side of it is src/app/launch.ts.
 */
import { fewestRounds, introFrame, introLength, LOGO_FRAME, MOST_ROUNDS } from './mark-motion';
import { paintMark, sizeCanvas, type MarkColors } from './paint-mark';

/** What the app sees of the opening, as `window.launchIntro`. */
export interface LaunchIntro {
  /** Settles once it's moving by itself, so the app can start and keep the page busy. */
  moving: Promise<void>;
  /** The app is on the page. From here the opening waits for it only so long. */
  here(): void;
  /** The first screen has loaded, so the opening can come to its end. */
  ready(): void;
  /** It's leaving or gone, so what the page opens with can begin. */
  left: boolean;
  /** Runs `then` as it leaves. Returns a way to take that back. */
  onLeave(then: () => void): () => void;
}

declare global {
  interface Window {
    launchIntro?: LaunchIntro;
  }
}

/** What the app tells the opening, and what the opening tells the page. */
type News = 'here' | 'ready';
type Step = 'moving' | 'name' | 'done';

const FADE_MS = 420;
const SKIP_MS = 200;
/** With reduced motion, the still logo shows at least this long. */
const STILL_MS = 900;
/** The app starts by now even if the worker hasn't said a word (in a tab that isn't showing, say). */
const START_ANYWAY_MS = 400;

/** Draws the opening from its first frame to the finished logo. Returns how the app's news gets in. */
function play(canvas: HTMLCanvasElement | OffscreenCanvas, colors: MarkColors, tell: (step: Step) => void): (news: News) => void {
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  const heard = { here: false, ready: false };
  let start = -1;
  let frames = 0;
  // Until the app is on the page there's nothing to show instead, so it goes round for as long as
  // that takes. From then on it's MOST_ROUNDS at most, as on the phone, however slow the rest is.
  // The rounds only ever come down, which changes nothing on screen until the last one ends.
  let rounds = Infinity;
  let named = false;

  const step = (now: number) => {
    if (start < 0) start = now;
    const ms = now - start;
    if (heard.ready) rounds = Math.min(rounds, fewestRounds(ms));
    else if (heard.here) rounds = Math.min(rounds, fewestRounds(ms) + MOST_ROUNDS - 1);
    const end = introLength(rounds);
    const frame = introFrame(Math.min(ms, end), rounds);
    paintMark(ctx, frame, colors);
    if (++frames === 2) tell('moving');
    // The name comes in as the hand goes round, and is all there before it stops.
    if (!named && frame.sweep > 0.35) {
      named = true;
      tell('name');
    }
    if (ms >= end) tell('done');
    else requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  return (news) => {
    heard[news] = true;
  };
}

/** The page's half: hands the drawing to a worker, and lifts the opening off the app at the end. */
function open(script: string): LaunchIntro {
  const host = document.getElementById('launch')!;
  const canvas = host.querySelector('canvas')!;
  // It keeps the theme it starts in, even if the app then picks the other one under it.
  host.dataset.theme = document.documentElement.dataset.theme;
  const style = getComputedStyle(host);
  const colors: MarkColors = { ink: style.color, gold: style.getPropertyValue('--gold').trim(), canvas: style.backgroundColor };
  sizeCanvas(canvas, canvas.clientWidth);

  let here = false;
  let skipped = false;
  let hear: (news: News) => void = () => {};
  let worker: Worker | undefined;
  let setMoving = () => {};
  const leaving = new Set<() => void>();

  const leave = (ms: number) => {
    if (intro.left) return;
    intro.left = true;
    host.style.transitionDuration = `${ms}ms`;
    host.dataset.leaving = '';
    for (const then of leaving) then();
    leaving.clear();
    setTimeout(() => {
      worker?.terminate();
      host.remove();
    }, ms + 80);
  };
  const skip = () => {
    // Before the app is there, there's nothing to skip to.
    if (here) leave(SKIP_MS);
    skipped = true;
  };
  const onStep = (step: Step) => {
    // Two frames on, the page has the worker's picture in place and isn't needed for the next ones.
    if (step === 'moving') requestAnimationFrame(() => requestAnimationFrame(setMoving));
    else if (step === 'name') host.dataset.named = '';
    else leave(FADE_MS);
  };

  const intro: LaunchIntro = {
    moving: new Promise((resolve) => {
      setMoving = resolve;
      setTimeout(resolve, START_ANYWAY_MS);
    }),
    here() {
      if (here) return;
      here = true;
      if (skipped) leave(SKIP_MS);
      hear('here');
      // Whatever happens to the drawing, the app is never covered for longer than this. It's also
      // how the opening ends in a tab that isn't showing, where nothing is drawn.
      setTimeout(() => leave(FADE_MS), introLength(MOST_ROUNDS) + 500);
    },
    ready: () => hear('ready'),
    left: false,
    onLeave(then) {
      leaving.add(then);
      return () => leaving.delete(then);
    },
  };

  host.addEventListener('pointerdown', skip, { once: true });
  addEventListener('keydown', skip, { once: true });

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const shown = performance.now();
    paintMark(canvas.getContext('2d')!, LOGO_FRAME, colors);
    host.dataset.named = '';
    setMoving();
    hear = (news) => {
      if (news === 'ready') setTimeout(() => leave(FADE_MS), Math.max(0, shown + STILL_MS - performance.now()));
    };
  } else if ('transferControlToOffscreen' in canvas) {
    // The page draws the first frame itself, and the worker's canvas then covers it. A browser holds
    // a new page back for up to half a second while there's nothing on it, and to Chrome a worker's
    // drawing is nothing.
    const first = canvas.cloneNode() as HTMLCanvasElement;
    paintMark(first.getContext('2d')!, introFrame(0, 1), colors);
    canvas.before(first);
    worker = new Worker(URL.createObjectURL(new Blob([script], { type: 'text/javascript' })));
    worker.onmessage = ({ data }: MessageEvent<Step>) => onStep(data);
    const drawing = canvas.transferControlToOffscreen();
    worker.postMessage({ canvas: drawing, colors }, [drawing]);
    hear = (news) => worker!.postMessage(news);
  } else {
    hear = play(canvas, colors, onStep);
  }
  return intro;
}

if (typeof document !== 'undefined') {
  window.launchIntro = open(document.currentScript!.textContent!);
} else {
  // In the worker: first the canvas arrives, then the app's news.
  let hear: (news: News) => void = () => {};
  self.onmessage = ({ data }: MessageEvent<News | { canvas: OffscreenCanvas; colors: MarkColors }>) => {
    if (typeof data === 'string') hear(data);
    else hear = play(data.canvas, data.colors, (step) => self.postMessage(step));
  };
}
