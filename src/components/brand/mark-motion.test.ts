import { describe, expect, it } from 'vitest';

import { fewestRounds, introFrame, introLength, LAYERS, LOGO_FRAME, LOOP_MS, loopFrame, markPaths, MOST_ROUNDS, type MarkFrame } from './mark-motion';

const C = 512;
const [LINES, SHAPES, GOLD] = [0, 1, 2];
/** One frame on the fastest phones, in milliseconds. */
const FRAME = 1000 / 120;

/** Every path is real SVG: nothing missing, and no NaN or Infinity from the geometry. */
function expectDrawable(frame: MarkFrame) {
  const paths = markPaths(frame);
  expect(paths).toHaveLength(LAYERS.length);
  for (const d of paths) expect(d).toMatch(/^M-?[\d.]+ -?[\d.]+([MLAZ\d. -])*$/);
}

/** Each separate shape in a path, as the points where its sides start, bend and end. */
const shapes = (d: string) =>
  d
    .split('M')
    .slice(1)
    .map((shape) => [...`L${shape}`.matchAll(/[LA]([^LAZ]*)/g)].map(([, numbers]) => numbers.trim().split(/\s+/).slice(-2).map(Number)));

const distance = ([ax, ay]: number[], [bx, by]: number[]) => Math.hypot(ax - bx, ay - by);

describe('the loader', () => {
  it('draws every moment of its loop', () => {
    for (let ms = 0; ms < LOOP_MS; ms += 40) expectDrawable(loopFrame(ms));
  });

  it('shows basketball, soccer ball, octagon and F1 tire in turn', () => {
    const shown = [0, 1, 2, 3].map((k) => {
      const f = loopFrame((k * LOOP_MS) / 4);
      // Upright as it goes by: half a turn on from the last one.
      expect(f.turn).toBe(180 * k);
      return [f.basketball, f.soccer, f.cage, f.tire, f.octagon];
    });
    expect(shown).toEqual([
      [1, 0, 0, 0, 0],
      [0, 1, 0, 0, 0],
      [0, 0, 1, 0, 1],
      [0, 0, 0, 1, 0],
    ]);
  });

  it('turns at one speed and never stands still', () => {
    const each = (720 * FRAME) / LOOP_MS;
    for (let ms = FRAME; ms < LOOP_MS; ms += FRAME) {
      expect(loopFrame(ms).turn - loopFrame(ms - FRAME).turn).toBeCloseTo(each);
    }
  });

  it('joins its end to its start', () => {
    const end = loopFrame(LOOP_MS - 0.001);
    expect(end.basketball).toBeCloseTo(1);
    expect(end.tire).toBeCloseTo(0);
    // Half turns: the basketball looks the same upside down.
    expect(Math.round(end.turn) % 180).toBe(0);
    expect(loopFrame(LOOP_MS)).toEqual(loopFrame(0));
  });
});

describe('the launch intro, which is the loader while the app starts', () => {
  const ROUNDS = Array.from({ length: MOST_ROUNDS }, (_, i) => i + 1);
  // How far round the minute hand is, which starts out as one of the wheel's spokes.
  const hand = (f: MarkFrame) => f.turn + 180 * f.sweep;

  it.each(ROUNDS)('draws every moment (%i times round)', (rounds) => {
    for (let ms = 0; ms <= introLength(rounds); ms += 20) expectDrawable(introFrame(ms, rounds));
  });

  it('starts as a still F1 tire, like the splash screen', () => {
    const tire = markPaths({ ...LOGO_FRAME, sweep: 0 });
    for (const rounds of ROUNDS) {
      expect(markPaths(introFrame(0, rounds))).toEqual(tire);
      expect(introFrame(0, rounds).turn).toBe(0);
    }
  });

  it('takes 3.35 seconds once round, and the same again for each round more', () => {
    expect(introLength(1)).toBeCloseTo(3350);
    const round = introLength(2) - introLength(1);
    expect(introLength(3) - introLength(2)).toBeCloseTo(round);
    // At most about seven seconds, even if the app never says it's ready.
    expect(introLength(MOST_ROUNDS)).toBeLessThan(7500);
  });

  it.each(ROUNDS)('is in motion on every frame, right to the end (%i times round)', (rounds) => {
    for (let ms = FRAME; ms < introLength(rounds); ms += FRAME) {
      const f = introFrame(ms, rounds);
      expect(f.sweep).toBeLessThanOrEqual(1);
      expect(hand(f)).toBeGreaterThan(hand(introFrame(ms - FRAME, rounds)));
    }
  });

  it.each(ROUNDS)('rolls through every sport, upright, each time round (%i times round)', (rounds) => {
    const sports = ['basketball', 'soccer', 'cage', 'tire'] as const;
    for (let quarter = 1; quarter <= 4 * rounds; quarter++) {
      // The moment the wheel has turned this many quarter turns.
      let [early, late] = [0, introLength(rounds)];
      for (let i = 0; i < 60; i++) {
        const mid = (early + late) / 2;
        if (introFrame(mid, rounds).turn < 90 * quarter) early = mid;
        else late = mid;
      }
      const f = introFrame(late, rounds);
      expect(f.turn).toBeCloseTo(90 * quarter);
      expect(f[sports[(quarter - 1) % 4]]).toBeCloseTo(1);
    }
  });

  it.each(ROUNDS)('ends on the logo, standing upright (%i times round)', (rounds) => {
    const last = introFrame(introLength(rounds), rounds);
    expect(markPaths(last)).toEqual(markPaths(LOGO_FRAME));
    expect(last.turn % 360).toBe(0);
  });

  it('goes round at least once, even when the app is ready at once', () => {
    expect(fewestRounds(0)).toBe(1);
    for (let ms = FRAME; ms < 8000; ms += FRAME) expect(fewestRounds(ms)).toBeGreaterThanOrEqual(fewestRounds(ms - FRAME));
  });

  it('can be told to end sooner at any moment, with nothing on screen jumping', () => {
    for (let ms = 0; ms <= introLength(MOST_ROUNDS); ms += 5) {
      const planned = introFrame(ms, MOST_ROUNDS);
      for (let rounds = fewestRounds(ms); rounds < MOST_ROUNDS; rounds++) expect(introFrame(ms, rounds)).toEqual(planned);
    }
  });

  it('ends at the first tire after the app is ready', () => {
    // As launch-intro.tsx runs it: each frame, once ready, the rounds come down to the fewest.
    const run = (readyAt: number) => {
      let rounds = MOST_ROUNDS;
      for (let ms = 0; ms <= introLength(rounds); ms += FRAME) if (ms >= readyAt) rounds = Math.min(rounds, fewestRounds(ms));
      return rounds;
    };
    expect(run(0)).toBe(1);
    expect(run(1500)).toBe(1);
    expect(run(2500)).toBe(2);
    expect(run(Infinity)).toBe(MOST_ROUNDS);
  });
});

describe('the drawing', () => {
  const width = LAYERS[LINES].width;

  it('has one width for every line, drawn or filled', () => {
    expect(LAYERS.filter((layer) => layer.width > 0)).toHaveLength(1);
    const tire = markPaths(introFrame(0, 1));
    const wheel = shapes(tire[SHAPES]);
    // Round lines are a circle with a hole in it: the rim's two edges, the hub and the nut.
    const round = [...wheel.slice(0, 6), ...shapes(tire[GOLD])];
    expect(round).toHaveLength(8);
    for (let i = 0; i < round.length; i += 2) expect(distance(round[i][0], round[i + 1][0])).toBeCloseTo(width, 0);
    // Nine spokes, two stripes and the spoke that becomes a hand. All are closed by a square end.
    const straight = wheel.slice(6);
    expect(straight).toHaveLength(12);
    for (const shape of straight) expect(distance(shape[0], shape[shape.length - 1])).toBeCloseTo(width, 0);
  });

  it('shows the fight cage from above: posts all the way round the mat, and a double line on it', () => {
    const [rail, mat, outer, inner, ...posts] = shapes(markPaths(loopFrame(LOOP_MS / 2))[LINES]);
    for (const line of [rail, mat, outer, inner]) expect(line).toHaveLength(8);
    // One at each corner and one halfway along each side, every one from the rail to the mat.
    expect(posts).toHaveLength(16);
    const places = (line: number[][]) => line.flatMap(([x, y], i) => [[x, y], [(x + line[(i + 1) % 8][0]) / 2, (y + line[(i + 1) % 8][1]) / 2]]);
    const off = (point: number[], line: number[][]) => Math.min(...places(line).map((place) => distance(place, point)));
    for (const [from, to] of posts) {
      expect(off(from, rail)).toBeLessThan(0.2);
      expect(off(to, mat)).toBeLessThan(0.2);
    }
  });

  it('keeps gold for the marker at twelve and the center', () => {
    expect(LAYERS.flatMap((layer, i) => (layer.accent ? [i] : []))).toEqual([GOLD]);
    // The marker, and the nut with the hole through it.
    expect(shapes(markPaths(LOGO_FRAME)[GOLD])).toHaveLength(3);
  });
});

describe('the logo', () => {
  const paths = markPaths(LOGO_FRAME);
  const filled = shapes(paths[SHAPES]);
  const [minuteHand, hourHand] = filled.slice(-2);
  const tire = filled.slice(0, -2).flat();

  it('is a tire on the right, cut along one straight line beside the minute hand', () => {
    const cut = Math.min(...tire.map(([x]) => x));
    expect(cut).toBeGreaterThan(C + 30);
    // Both ends of the rim's two edges and of the hub, and the start of the nearest two spokes: two
    // corners each.
    expect(tire.filter(([x]) => Math.abs(x - cut) < 0.15)).toHaveLength(16);
  });

  it('is a clock at 10:00 on the left', () => {
    const [, ...marks] = shapes(paths[LINES]);
    expect(marks).toHaveLength(6);
    for (const [x] of marks.flat()) expect(x).toBeLessThanOrEqual(C);
    // Straight up, and up to the left at 60 degrees from it.
    expect(minuteHand[2][0]).toBe(C);
    expect(minuteHand[2][1]).toBeLessThan(C - 200);
    expect((C - hourHand[2][0]) / (C - hourHand[2][1])).toBeCloseTo(Math.tan(Math.PI / 3), 1);
  });

  it('has its gold marker at twelve, between the minute hand and the ring', () => {
    const [marker] = shapes(paths[GOLD]);
    const [xs, ys] = [marker.map(([x]) => x), marker.map(([, y]) => y)];
    expect(Math.min(...xs) + Math.max(...xs)).toBe(2 * C);
    expect(Math.max(...ys)).toBeLessThan(minuteHand[2][1]);
    const ringInside = shapes(paths[LINES])[0][0][1] + LAYERS[LINES].width / 2;
    expect(Math.min(...ys)).toBeGreaterThan(ringInside);
  });
});
