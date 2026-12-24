/**
 * GameTime's mark in motion. A turning ring becomes each sport on its way round (the loader). In the
 * launch intro the last of them, an F1 tire, comes to a stop, and one of its spokes goes on without
 * it: it's the clock's minute hand, and it sweeps the left half into a dial. That makes the logo,
 * half clock and half tire. The still logo and the app icon are the last frame of the same drawing.
 *
 * Each sport has only the few parts that make it known at a glance, with a real one's proportions,
 * and every line has the same width, square ends and sharp corners. It moves like the second hand of
 * a good watch: at one steady speed, never standing still, with each sport exactly upright as it
 * goes by. Parts slide out of the ring or open from the middle, so nothing floats loose on the way.
 * Gold is for the marker at twelve and the center, as on the desktop app's mark.
 *
 * Plain geometry on a 1024 grid, with no React in it: the app draws the layers with
 * react-native-svg, and the icon files were exported from LOGO_FRAME. Every function is a worklet,
 * so the app can run it on the UI thread.
 */
export const GRID = 1024;

const C = GRID / 2;
const DEGREES = 180 / Math.PI;

/** The width of every line. */
const LINE = 20;
/** The middle of the ring's line. */
const RING_R = 320;

// The basketball's side seams are arcs of a larger circle that bulge toward the middle, each
// reaching just far enough to end inside the ring.
const ARC_X = 660;
const ARC_R = 505;
const ARC_SPAN = Math.acos((ARC_X * ARC_X + ARC_R * ARC_R - RING_R * RING_R) / (2 * ARC_X * ARC_R));

// The soccer ball's middle patch, and the five at its edge: their points and their shoulders.
const PATCH = 120;
const PATCH_POINT = 230;
const PATCH_SIDE = 282;
/** Stands the ball upright when it arrives, half a turn after the start. */
const SOCCER_PHASE = 36;

// The octagon is the fight cage from above: its rail (the ring), the mat's edge inside that with a
// post at every corner and halfway along every side, and the double line painted round the middle.
const TO_CORNER = 1 / Math.cos(Math.PI / 8);
/** From the middle to a side, for an octagon with the same area as the ring. */
const APOTHEM = RING_R * Math.sqrt(Math.PI / (8 * Math.tan(Math.PI / 8)));
/** How big the mat is, next to the rail. */
const MAT = 0.82;
/** From the middle to the corners of the two painted lines. */
const PAINTED = [184, 130];

// The tire: a stripe on each side of the rubber, then the wheel. Its rim has two edges, and ten
// spokes run from there to the hub, round the one big nut that holds an F1 wheel on. One spoke points
// straight down, to become the clock's minute hand.
const STRIPE_R = 271;
const STRIPES = [229, 409];
const STRIPE = 82;
const RIM_R = 222;
const RIM_INSIDE_R = 188;
const HUB_R = 74;
const NUT_R = 32;

// The clock. The hands narrow to a point over their last HAND_POINT.
const HAND_POINT = 30;
const MINUTE_HAND = 210;
const HOUR_HAND = 150;
const MARKS_FROM = 290;
const HOUR_MARK = 40;
const QUARTER_MARK = 60;
/** Kept clear from the middle of the minute hand to the cut through the tire beside it. */
const ROOM = 46;

/** One drawn layer: lines with square ends, or filled shapes when the width is 0. */
export interface Layer {
  width: number;
  /** In the accent color (gold on the brand's blue) instead of the mark's own. */
  accent?: boolean;
}

/** The layers from back to front. Their paths change every frame (`markPaths`); these don't. */
export const LAYERS: readonly Layer[] = [
  { width: LINE }, // the ring, the seams, the cage and the hour marks
  { width: 0 }, // the soccer ball's patches, and the tire and hands, whose ends aren't all square
  { width: 0, accent: true }, // the marker at twelve, and the wheel's nut, which then holds the hands
];

// ── Frames ──────────────────────────────────────────────────────

export interface MarkFrame {
  /** 0 a circle, 1 an octagon. */
  octagon: number;
  /** How far the whole mark has turned, in degrees. */
  turn: number;
  /** How much of each sport is there, 0 to 1. */
  basketball: number;
  soccer: number;
  cage: number;
  tire: number;
  /** Turns the basketball's seams so they stand upright when it arrives. */
  basketballPhase: number;
  /** The minute hand's way round from 6 o'clock to twelve, 0 to 1. The clock takes the tire over. */
  sweep: number;
}

const TIRE: MarkFrame = {
  octagon: 0,
  turn: 0,
  basketball: 0,
  soccer: 0,
  cage: 0,
  tire: 1,
  basketballPhase: 0,
  sweep: 0,
};

/** The finished logo, still. */
export const LOGO_FRAME: MarkFrame = { ...TIRE, sweep: 1 };

// ── Timelines ───────────────────────────────────────────────────

function clamp01(v: number): number {
  'worklet';
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function mix(a: number, b: number, t: number): number {
  'worklet';
  return a + (b - a) * t;
}

/**
 * The one way everything here moves, like a machine: up to speed over the first part (`start`),
 * steady through the middle, and down to an exact stop over the last (`stop`).
 */
function travel(v: number, start = 0.25, stop = 0.25): number {
  'worklet';
  const x = clamp01(v);
  const speed = 1 / (1 - start / 2 - stop / 2);
  if (x < start) return (speed * x * x) / (2 * start);
  if (x > 1 - stop) return 1 - (speed * (1 - x) ** 2) / (2 * stop);
  return speed * (x - start / 2);
}

/**
 * The sports at a place on their way round: 0 basketball, 1 soccer ball, 2 octagon, 3 F1 tire,
 * 4 the basketball again, and so on. Each is whole for a moment as its own place goes by, and its
 * parts are gone soon after the next one's start to come.
 */
function sportsAt(place: number) {
  'worklet';
  // Whole up to a tenth of the way to the next place, and gone from `reach`.
  const shown = (sport: number, reach: number) => {
    const away = Math.abs(((place - sport + 6) % 4) - 2);
    return travel((reach - away) / (reach - 0.1));
  };
  return { basketball: shown(0, 0.6), soccer: shown(1, 0.6), cage: shown(2, 0.6), tire: shown(3, 0.6), octagon: shown(2, 0.9) };
}

/** Once round the loader: basketball, soccer ball, octagon, F1 tire, at half a turn each. */
export const LOOP_MS = 6640;

/** The loader at a moment, in milliseconds. It turns at one speed all the way. */
export function loopFrame(ms: number): MarkFrame {
  'worklet';
  const place = (4 * (((ms % LOOP_MS) + LOOP_MS) % LOOP_MS)) / LOOP_MS;
  return { ...TIRE, ...sportsAt(place), turn: 180 * place };
}

// The launch intro is also the app's loader while it starts. The spoke that becomes the minute
// hand goes round with the wheel, once and again for as long as the app is still getting ready,
// then on alone to twelve. It gets up to speed and comes to its stop as `travel` does: once round
// takes ONE_ROUND_MS, with the first START and the last STOP parts of that speeding up and slowing.
const ONE_ROUND_MS = 3350;
const START = 0.09;
const STOP = 0.21;
/** The hand's top speed, in degrees a millisecond: once round, then half a turn alone. */
const SPEED = 540 / (ONE_ROUND_MS * (1 - START / 2 - STOP / 2));
const START_MS = START * ONE_ROUND_MS;
const STOP_MS = STOP * ONE_ROUND_MS;
/** How far the hand goes while it speeds up, and while it slows to its stop. */
const START_DEGREES = (SPEED * START_MS) / 2;
const STOP_DEGREES = (SPEED * STOP_MS) / 2;
/** The wheel slows to its stop from this many degrees before the hand has been round to this many after. */
const SLOWING = 30;

/** The most times round the intro waits for the app, about seven seconds in all; then it ends anyway. */
export const MOST_ROUNDS = 3;

/** How long the launch intro lasts, up to the finished logo, when the wheel goes round `rounds` times. */
export function introLength(rounds: number): number {
  'worklet';
  return START_MS + (360 * Math.max(1, rounds) + 180 - START_DEGREES - STOP_DEGREES) / SPEED + STOP_MS;
}

/** How far round the hand has gone, still one of the spokes, if nothing has told it to stop. */
function handGoing(ms: number): number {
  'worklet';
  if (ms <= 0) return 0;
  return ms < START_MS ? (SPEED * ms * ms) / (2 * START_MS) : START_DEGREES + SPEED * (ms - START_MS);
}

/**
 * The fewest rounds the intro can still end after, from this moment: at least once round, and
 * the wheel must still be able to slow to its stop at the top without turning back.
 */
export function fewestRounds(ms: number): number {
  'worklet';
  return Math.max(1, Math.ceil((handGoing(ms) + SLOWING) / 360));
}

/**
 * The launch intro at a moment, in milliseconds, when the wheel goes round `rounds` times. It
 * starts as the F1 tire standing still, the same picture as the splash screen, and rolls through
 * every sport and back to the tire each time round; then a spoke goes on alone as the minute hand
 * and makes the logo. It's in motion from the first frame to the finished logo. Until the wheel
 * starts slowing for the last time, every number of rounds gives the same frames, so the app can
 * lower `rounds` (to `fewestRounds`) at any moment once it's ready, and nothing jumps.
 */
export function introFrame(ms: number, rounds: number): MarkFrame {
  'worklet';
  // Always at least once round: with none, the wheel would have to stop before it had started.
  const stop = 360 * Math.max(1, rounds);
  const left = introLength(rounds) - ms;
  const hand =
    left <= 0 ? stop + 180 : left < STOP_MS ? stop + 180 - (SPEED * left * left) / (2 * STOP_MS) : handGoing(ms);
  const past = Math.max(0, hand - (stop - SLOWING));
  const turn = past < 2 * SLOWING ? hand - (past * past) / (4 * SLOWING) : stop;
  return { ...TIRE, ...sportsAt(3 + turn / 90), turn, basketballPhase: 90, sweep: (hand - turn) / 180 };
}

// ── Geometry ────────────────────────────────────────────────────

/** Nothing to draw. (An empty path isn't valid.) */
const NOTHING = 'M0 0';
const HALF = LINE / 2;

function num(v: number): number {
  'worklet';
  return Math.round(v * 10) / 10;
}

/** A point `out` from the middle toward a clock angle (0 at the top), then `across` to its right. */
function at(angle: number, out: number, across = 0): string {
  'worklet';
  const sin = Math.sin(angle / DEGREES);
  const cos = Math.cos(angle / DEGREES);
  return `${num(C + out * sin + across * cos)} ${num(C - out * cos + across * sin)}`;
}

/** On round the middle from one clock angle to another, by thirds: rounding bends a half circle. */
function arcTo(r: number, from: number, to: number): string {
  'worklet';
  const steps = Math.ceil(Math.abs(to - from) / 120);
  let d = '';
  for (let i = 1; i <= steps; i++) d += `A${num(r)} ${num(r)} 0 0 ${to > from ? 1 : 0} ${at(mix(from, to, i / steps), r)}`;
  return d;
}

/** A circle round the middle, or (`way` -1) a hole of that size in the shape drawn before it. */
function circle(r: number, way = 1): string {
  'worklet';
  return r > 0.05 ? `M${at(0, r)}${arcTo(r, 0, 360 * way)}Z` : '';
}

/** A shape with equal sides, its first corner at a clock angle. */
function polygon(sides: number, first: number, r: number): string {
  'worklet';
  if (r <= 0.05) return '';
  let d = '';
  for (let i = 0; i < sides; i++) d += `${i === 0 ? 'M' : 'L'}${at(first + (i * 360) / sides, r)}`;
  return `${d}Z`;
}

/** From the middle to the ring's sides and to its corners, which are the same until it has any. */
function ringSide(octagon: number): number {
  'worklet';
  return mix(RING_R, APOTHEM, octagon);
}

function ringCorner(octagon: number): number {
  'worklet';
  return mix(RING_R, APOTHEM * TO_CORNER, octagon);
}

/** The ring, or the same shape at another `size`: a circle that's cut flat until it has corners. */
function ring(octagon: number, size = 1): string {
  'worklet';
  if (octagon <= 0) return circle(RING_R * size);
  const toFlat = ringSide(octagon) * size;
  const toCorner = ringCorner(octagon) * size;
  const half = Math.acos(Math.min(1, toFlat / toCorner)) * DEGREES;
  if (half > 22.4) return polygon(8, 22.5, toCorner);
  let d = `M${at(-half, toCorner)}`;
  for (let side = 0; side < 360; side += 45) d += `L${at(side + half, toCorner)}${arcTo(toCorner, side + half, side + 45 - half)}`;
  return `${d}Z`;
}

/** The mat's edge comes in from under the rail on its posts, and the double line opens on the mat. */
function cage(f: MarkFrame): string {
  'worklet';
  if (f.cage <= 0) return '';
  const mat = mix(1, MAT, f.cage);
  const side = ringSide(f.octagon);
  const corner = ringCorner(f.octagon);
  let d = ring(f.octagon, mat);
  for (const r of PAINTED) d += polygon(8, 22.5, r * f.cage);
  for (let angle = 0; angle < 360; angle += 45) {
    d += `M${at(angle, side)}L${at(angle, side * mat)}M${at(angle + 22.5, corner)}L${at(angle + 22.5, corner * mat)}`;
  }
  return d;
}

/** One seam up and down, one across, and the two side arcs, each coming in from both its ends. */
function basketball(f: MarkFrame): string {
  'worklet';
  const b = f.basketball;
  if (b <= 0) return '';
  let d = '';
  for (let side = f.basketballPhase; side < f.basketballPhase + 360; side += 90) {
    d += `M${at(side, RING_R)}L${at(side, mix(RING_R, -HALF, b))}`;
  }
  for (const side of [f.basketballPhase + 90, f.basketballPhase + 270]) {
    for (const end of [-1, 1]) {
      const p = (span: number) => at(side, ARC_X - ARC_R * Math.cos(span), end * ARC_R * Math.sin(span));
      d += `M${p(ARC_SPAN)}A${ARC_R} ${ARC_R} 0 0 ${end > 0 ? 1 : 0} ${p(ARC_SPAN * (1 - b))}`;
    }
  }
  return d;
}

/** The soccer ball's middle patch opens as the five at the edge slide in from the ring. */
function patches(s: number): string {
  'worklet';
  if (s <= 0) return '';
  const side = mix(RING_R, PATCH_SIDE, s);
  let d = polygon(5, SOCCER_PHASE, PATCH * s);
  for (let i = 0; i < 5; i++) {
    const c = SOCCER_PHASE + 72 * i;
    d += `M${at(c - 20, RING_R)}L${at(c - 21, side)}L${at(c, mix(RING_R, PATCH_POINT, s))}L${at(c + 21, side)}`;
    d += `L${at(c + 20, RING_R)}${arcTo(RING_R, c + 20, c - 20)}Z`;
  }
  return d;
}

/** The seams, from the points of the patches at the edge to the middle one. Both ends go under. */
function soccerSeams(s: number): string {
  'worklet';
  if (s <= 0) return '';
  const from = mix(RING_R, PATCH_POINT + 5, s);
  let d = '';
  for (let i = 0; i < 5; i++) d += `M${at(SOCCER_PHASE + 72 * i, from)}L${at(SOCCER_PHASE + 72 * i, mix(from, PATCH - LINE, s))}`;
  return d;
}

// The clock takes the tire over as the minute hand goes round: behind the hand the tire is gone.
// What's left, up to 6 o'clock on the right, ends along two straight cuts, one beside the hand and
// one beside 6 o'clock, and in the finished logo they make one line. Angles here run from 180
// (6 o'clock, where the hand starts) to 540, the same place one turn later.

function minuteAngle(f: MarkFrame): number {
  'worklet';
  return 180 + 180 * f.sweep;
}

/** 0 while the minute hand is still a spoke, 1 once it's clear of the wheel: 30 degrees on. */
function freed(f: MarkFrame): number {
  'worklet';
  return travel(f.sweep * 6);
}

/** A whole line round the middle. The wheel's start from nothing, with no room yet for all its width. */
function circleLine(r: number): string {
  'worklet';
  const half = Math.min(HALF, r);
  return circle(r + half) + circle(r - half, -1);
}

/** One of the tire's lines round the middle, as far as the clock has left it. */
function tireLine(r: number, from: number, to: number, f: MarkFrame): string {
  'worklet';
  const room = ROOM * freed(f);
  if (room <= 0 && to - from >= 360) return circleLine(r);
  const outer = r + HALF;
  const inner = r - HALF;
  // Where each edge of the line starts and ends: the cuts aren't square to it.
  const ends = (edge: number) => {
    const cut = room > 0 ? Math.asin(room / edge) * DEGREES : 0;
    const end = Math.min(to, 540 - cut);
    return [Math.min(end, Math.max(from, minuteAngle(f) + cut)), end];
  };
  const [a, b] = ends(outer);
  const [c, d] = ends(inner);
  if (b - a < 0.05) return '';
  return `M${at(a, outer)}${arcTo(outer, a, b)}L${at(d, inner)}${arcTo(inner, d, c)}Z`;
}

/** The nine spokes that stay spokes, from the hub to the rim, cut along the same two lines. */
function spokes(f: MarkFrame): string {
  'worklet';
  const minute = minuteAngle(f);
  const free = freed(f);
  const room = ROOM * free;
  const rim = RIM_INSIDE_R * f.tire;
  let d = '';
  for (let place = 216; place < 540; place += 36) {
    const ahead = (place - minute) / DEGREES;
    const behind = (540 - place) / DEGREES;
    if (ahead <= 0) continue;
    // Where one side of the spoke starts, so far across from its middle. They all reach in to the
    // hub's inside as the hand comes free, so that the cuts go right through them.
    const start = (across: number) => {
      let from = (HUB_R - HALF * free) * f.tire;
      if (ahead < Math.PI / 2) from = Math.max(from, (room - across * Math.cos(ahead)) / Math.sin(ahead));
      if (behind < Math.PI / 2) from = Math.max(from, (room + across * Math.cos(behind)) / Math.sin(behind));
      return Math.min(from, rim);
    };
    const left = start(-HALF);
    const right = start(HALF);
    if (left >= rim && right >= rim) continue;
    d += `M${at(place, left, -HALF)}L${at(place, rim, -HALF)}L${at(place, rim, HALF)}L${at(place, right, HALF)}Z`;
  }
  return d;
}

/** A line out from the middle with a `point` cut on its end. */
function hand(angle: number, from: number, to: number, point: number): string {
  'worklet';
  return `M${at(angle, from, -HALF)}L${at(angle, to - point, -HALF)}L${at(angle, to)}L${at(angle, to - point, HALF)}L${at(angle, from, HALF)}Z`;
}

/** The wheel opens from the middle, and the stripes slide in from the ring. */
function tire(f: MarkFrame): string {
  'worklet';
  if (f.tire <= 0) return '';
  let d = '';
  for (const r of [RIM_R, RIM_INSIDE_R, HUB_R]) d += tireLine(r * f.tire, 180, 540, f);
  d += spokes(f);
  for (const from of STRIPES) d += tireLine(mix(RING_R, STRIPE_R, f.tire), from, from + STRIPE, f);
  // The spoke at 6 o'clock reaches in to the nut, gets its point and is the minute hand. The hour
  // hand starts out hidden under it, and falls behind on the way.
  const free = freed(f);
  const from = mix(HUB_R, NUT_R, free) * f.tire;
  d += hand(minuteAngle(f), from, mix(RIM_INSIDE_R, MINUTE_HAND, free) * f.tire, HAND_POINT * free);
  return f.sweep > 0 ? d + hand(180 + 120 * f.sweep, from, HOUR_HAND * f.tire, HAND_POINT * free) : d;
}

/** The hour marks, longer at the quarters, each drawn once the minute hand has pointed at it. */
function hourMarks(f: MarkFrame): string {
  'worklet';
  let d = '';
  for (let angle = 180; angle < 360; angle += 30) {
    const drawn = clamp01((minuteAngle(f) - angle) / 15);
    if (drawn <= 0) continue;
    d += `M${at(angle, MARKS_FROM)}L${at(angle, MARKS_FROM - (angle % 90 === 0 ? QUARTER_MARK : HOUR_MARK) * drawn)}`;
  }
  return d;
}

/** The marker at twelve, drawn like the hour marks, but just ahead of the hand that stops under it. */
function noonMarker(f: MarkFrame): string {
  'worklet';
  const drawn = clamp01((minuteAngle(f) - 340) / 15);
  return drawn > 0 ? hand(0, MARKS_FROM - QUARTER_MARK * drawn, MARKS_FROM, 0) : '';
}

/** Every layer's path for a frame, in the order of LAYERS. */
export function markPaths(f: MarkFrame): string[] {
  'worklet';
  return [
    ring(f.octagon) + basketball(f) + soccerSeams(f.soccer) + cage(f) + hourMarks(f),
    patches(f.soccer) + tire(f),
    noonMarker(f) + circleLine(NUT_R * f.tire),
  ].map((d) => d || NOTHING);
}
