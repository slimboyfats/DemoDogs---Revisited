import { M } from '../engine/materials';
import { cloud, dice } from '../models/kit';
import { KERB } from '../models/trackside';
import { Course, type Bend, type Corner, type Place } from './course';
import { LEVEL, type Column, type Ground } from './ground';

/**
 * The forest track: which way it goes, the line that is the quickest round it, and what the ground
 * is made of at every place. Nothing here is drawn or stood up; that is scenery.ts.
 */
export const HALF = 68;

/** The track's corners, clockwise from the end of the straight past the grandstand. */
const CORNERS: readonly Corner[] = [
  [340, 0, 340],
  [340, -1250, 330],
  [1350, -1250, 360],
  [1350, -2150, 400],
  [-100, -2150, 460],
  [-650, -1740, 460],
  [-2300, -1740, 420],
  [-2300, 0, 420],
];
/** How far from the line to the first bend. */
export const LEAD = 1100;

export function forestCourse(): Course {
  return new Course(CORNERS, HALF, 520, LEAD);
}

/** Bends that go round far enough to need everything a bend has. */
export const sharp = (b: Bend): boolean => b.angle > 1;

/** A stretch of the lap, from one place along it to another further on. */
export interface Stretch {
  readonly from: number;
  readonly to: number;
}

/** Where the road has kerbs: round every bend, and right on to the next one where that is near. */
export function kerbRuns(course: Course): readonly Stretch[] {
  const runs: { from: number; to: number }[] = [];
  for (const b of course.bends) {
    const [before, after] = sharp(b) ? [150, 170] : [60, 60];
    const last = runs.at(-1);
    if (last && b.from - before < last.to + 80) last.to = b.to + after;
    else runs.push({ from: b.from - before, to: b.to + after });
  }
  return runs;
}

/**
 * The line cars take: wide into a bend, over to the inside in the middle, wide out of it. How far
 * to the left of the road's middle, for every eighth block of a lap.
 */
export function racingLine(course: Course): (s: number) => number {
  const n = Math.round(course.length / 8);
  const line = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let d = 0;
    for (const b of course.bends) {
      const s = course.gap(b.mid, (i / n) * course.length);
      const long = (b.to - b.from) / 2;
      // for as long as the bend goes on past a quarter turn's length it stays inside
      const in_ = Math.max(0, Math.abs(s) - Math.max(0, long - 260)) / 146;
      const before = (s + long + 64) / 160;
      const after = (s - long - 85) / 160;
      const much = Math.min(1, b.angle / 1.3);
      d -= b.way * much * (Math.exp(-before * before) + Math.exp(-after * after)) * 30;
      d += b.way * much * Math.exp(-in_ * in_) * 38;
    }
    line[i] = Math.max(-HALF + 24, Math.min(HALF - 24, d));
  }
  return (s) => {
    const f = (course.wrap(s) / course.length) * n;
    const i = Math.floor(f);
    return line[i % n]! + (line[(i + 1) % n]! - line[i % n]!) * (f - i);
  };
}

/** How the ground is made at each place: road, its worn edges, and the meadow and woods beyond. */
export function forestGround(course: Course): Ground {
  const p: Place = { s: 0, d: 0 };
  const racing = racingLine(course);
  // what goes along the road, looked up for every eighth block of the lap: whether there are
  // kerbs, how much cars turn there, and how wide the sand is where they run wide, on each side
  const n8 = Math.ceil(course.length / 8) + 1;
  const kerbed = new Uint8Array(n8);
  const turning = new Float32Array(n8);
  const pits = [new Float32Array(n8), new Float32Array(n8)] as const;
  for (const { from, to } of kerbRuns(course))
    for (let v = Math.ceil(from / 8); v <= to / 8; v++) kerbed[course.wrap(v * 8) / 8] = 1;
  for (const b of course.bends) {
    const half = (b.to - b.from) / 2;
    for (let i = 0; i < n8; i++) {
      const rel = course.gap(b.mid, i * 8);
      const busy = 1 - Math.max(0, Math.abs(rel) - half * 0.4) / 420;
      turning[i] = Math.max(turning[i]!, busy);
      const ends = Math.min(1, (rel + half - 190) / 130, (half + 260 - rel) / 170);
      const pit = pits[b.way > 0 ? 1 : 0];
      if (sharp(b) && ends > 0) pit[i] = Math.max(pit[i]!, Math.sqrt(ends));
    }
  }
  return (x: number, y: number, c: Column): void => {
    c.crust = 4;
    c.under = M.dirt;
    c.deep = M.stoneDark;
    const near = course.near(x, y, p);
    const off = near ? Math.abs(p.d) - HALF : 999;
    const i8 = near ? Math.floor(p.s / 8) : 0;
    if (near && off < 0) {
      // tarmac, brushed the way the cars go, darker where their tyres run
      c.height = LEVEL;
      c.under = M.asphaltDark;
      c.crust = 3;
      c.deep = M.dirt;
      const line = Math.abs(Math.abs(racing(p.s) - p.d) - 12) + cloud(p.s / 60, 3, 9) * 4;
      const worn = 0.2 + (0.35 + turning[i8]! * 0.9) * Math.max(0, 1 - line / 11);
      const streak = dice(p.s / 11, p.d, 1) * 0.55 + dice(p.s / 3, p.d, 2) * 0.45;
      c.top =
        streak < worn * 0.75 - 0.24
          ? M.rubber
          : streak < worn * 0.62
            ? M.asphaltDark
            : streak > 0.88
              ? M.asphaltLight
              : M.asphalt;
      if (off > -4) c.top = M.line;
      if (Math.abs(p.d) < 2 && p.s % 84 < 42) c.top = M.line;
      // the line the race starts at, in squares
      if (p.s < 15) c.top = (Math.floor(p.s / 5) + Math.floor(p.d / 5)) & 1 ? M.line : M.black;
      return;
    }
    if (near && off < KERB.wide - 5 && kerbed[i8]) {
      c.height = LEVEL;
      c.top = M.stoneDark;
      return;
    }
    const n = dice(x, y);
    const lush = cloud(x / 16, y / 16, 5) * 0.6 + cloud(x / 5, y / 5, 9) * 0.4;
    // the meadow swells a little away from the road
    const swell = cloud(x / 110, y / 110, 3) * Math.min(1, Math.max(0, off - 70) / 120) * 7;
    c.height = LEVEL + 1 + Math.floor(swell);
    // bare earth beside the road where wheels have been, sand where cars run wide
    const sand = pits[p.d > 0 ? 0 : 1];
    const wide = near ? sand[i8]! + (sand[i8 + 1]! - sand[i8]!) * (p.s / 8 - i8) : 0;
    const pit = wide && (48 + (cloud(x / 26, y / 26, 8) - 0.5) * 16) * wide;
    if (near && off < pit) {
      const rake = Math.floor(off + cloud(x / 30, y / 30, 2) * 6) % 5 === 0;
      c.top = rake || n > 0.9 ? M.sandDark : M.sand;
      c.under = M.sandDark;
      c.height = LEVEL;
      return;
    }
    if (near && off < 7 + cloud(x / 12, y / 12, 4) * 9 - 4) {
      c.top = n > 0.6 ? M.dirtDark : M.dirt;
      c.height = LEVEL;
      return;
    }
    const tone = lush + (dice(x, y, 7) - 0.5) * 0.35;
    c.top = tone > 0.62 ? M.grassLight : tone < 0.38 ? M.grassDark : M.grass;
    if (n + lush > 1.25) c.height += n + lush > 1.43 ? 2 : 1;
  };
}
