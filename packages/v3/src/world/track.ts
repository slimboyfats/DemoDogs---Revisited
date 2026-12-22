import { M } from '../engine/materials';
import { clouds, dice, waves } from '../models/kit';
import { KERB } from '../models/trackside';
import { AWAY, Course, type Bend, type Corner, type Place } from './course';
import { LEVEL, type Ground, type Patch } from './ground';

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
/** How thick the earth under grass is: told from all else by that. */
const GRASS = 5;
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

/** Two black lines a car left in a bend: where along the lap, how far off the line cars take where
 * it began and where it ended, and how dark. */
interface Streak extends Stretch {
  readonly out: readonly [number, number];
  readonly dark: number;
}

/** The lines left in the bends, for every stretch of 64 blocks those that run through it. */
function streaks(course: Course): readonly (readonly Streak[])[] {
  const all: Streak[][] = Array.from({ length: Math.ceil(course.length / 64) }, () => []);
  course.bends.forEach((b, i) => {
    const n = sharp(b) ? 9 : 4;
    for (let k = 0; k < n; k++) {
      const [p, q, r] = [dice(i, k, 41), dice(i, k, 42), dice(i, k, 43)];
      const from = b.from - 150 + p * (b.to - b.from);
      const to = from + 130 + q * 250;
      // it began near the line, and ran wide
      const wide = b.way * (8 + r * 30);
      const at = (q * 7.7) % 1;
      const out = [(at - 0.5) * 26, (at - 0.5) * 26 - wide] as const;
      const s: Streak = { from, to, out, dark: 0.55 + r * 0.45 };
      for (let v = Math.floor(from / 64); v <= to / 64; v++)
        all[Math.floor(course.wrap(v * 64) / 64) % all.length]!.push(s);
    }
  });
  return all;
}

/** The tables a patch of the forest's ground is worked out in, `n` places a side. */
class Sheets {
  readonly s: Float32Array;
  readonly d: Float32Array;
  readonly swell: Float32Array;
  readonly lush: Float32Array;
  readonly fine: Float32Array;
  readonly edge: Float32Array;

  constructor(readonly n: number) {
    const row = (): Float32Array => new Float32Array(n * n);
    [this.s, this.d, this.swell] = [row(), row(), row()];
    [this.lush, this.fine, this.edge] = [row(), row(), row()];
  }
}

/** How the ground is made at each place: road, its worn edges, and the meadow and woods beyond. */
export function forestGround(course: Course): Ground {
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
  const sheets = new Map<number, Sheets>();
  const plant: Place = { s: 0, d: 0 };
  const left = streaks(course);
  /** How black the road is there from tyres that slid over it. */
  const slid = (s: number, d: number, off: number): number => {
    let much = 0;
    for (const { from, to, out, dark } of left[Math.floor(s / 64)] ?? []) {
      const u = course.gap(from, s) / (to - from);
      if (u < 0 || u > 1) continue;
      const beside = Math.abs(off - out[0] - (out[1] - out[0]) * u * u);
      const tyre = Math.abs(beside - 11.5);
      if (tyre > 2.1) continue;
      much = Math.max(much, dark * Math.min(1, u * 7, (1 - u) * 3) * (1.15 - tyre * 0.25));
    }
    return much;
  };

  /** The road at a place: tarmac, brushed the way the cars go, darker where their tyres run. */
  const road = (p: Patch, k: number, x: number, y: number, s: number, d: number): void => {
    p.height[k] = LEVEL;
    p.under[k] = M.asphaltDark;
    p.crust[k] = 3;
    p.deep[k] = M.dirt;
    const roll = dice(x, y, 2);
    if (s < 15) {
      // the line the race starts at, in squares
      p.top[k] = (Math.floor(s / 5) + Math.floor(d / 5)) & 1 ? M.line : M.black;
      p.shade[k] = 6 + roll * 4;
      return;
    }
    if (HALF - Math.abs(d) < 4 || (Math.abs(d) < 2 && s % 84 < 42)) {
      p.top[k] = M.line;
      p.shade[k] = 6 + roll * 5;
      return;
    }
    // two tyres either side of the line the cars take, and the smears that left it
    const line = racing(s);
    const off = Math.abs(line - d);
    const track = Math.max(0, 1 - Math.abs(off - 12) / 12);
    const much = 0.3 + 0.7 * turning[Math.floor(s / 8)]!;
    const smear = waves(s / 34, d / 2.1, 1) * 0.6 + waves(s / 95, d / 5.5, 4) * 0.4;
    const worn = Math.max(track * 0.75, 0.42 - off / 160) * much * (0.25 + 1.5 * smear);
    const slide = slid(s, d, d - line);
    const dark = Math.max(worn, slide * (0.7 + 0.3 * smear + roll * 0.25));
    p.top[k] = dark > 0.6 ? M.rubber : M.asphalt;
    const light = 8.6 - dark * 9 + (waves(x / 38, y / 38, 6) - 0.5) * 3 + (roll - 0.5) * 2.6;
    p.shade[k] = Math.max(0, Math.min(15, light));
  };

  /** Clumps of longer grass, a few blocks each, thicker where it is lush. */
  const clumps = (p: Patch, f: Sheets, x0: number, y0: number): void => {
    const { n } = p;
    for (let b = Math.floor(y0 / 3); b * 3 < y0 + n; b++)
      for (let a = Math.floor(x0 / 3); a * 3 < x0 + n; a++) {
        const roll = dice(a, b, 31);
        if (roll > 0.42) continue;
        const i0 = a * 3 - x0;
        const j0 = b * 3 - y0;
        const mid = Math.max(0, Math.min(n - 1, i0 + 1)) + Math.max(0, Math.min(n - 1, j0 + 1)) * n;
        if (roll > 0.05 + f.lush[mid]! * 0.34) continue;
        const look = dice(a, b, 32);
        const wide = look < 0.25 ? 1 : look < 0.7 ? 2 : 3;
        const deep = (look * 7.3) % 1 < 0.5 ? 1 : 2;
        const tone = (look * 13.7) % 1;
        for (let j = Math.max(0, j0); j < Math.min(n, j0 + deep); j++)
          for (let i = Math.max(0, i0); i < Math.min(n, i0 + wide); i++) {
            const k = i + j * n;
            if (p.crust[k] !== GRASS) continue;
            p.tall[k] = tone > 0.86 ? 2 : 1;
            p.top[k] = tone > 0.3 ? M.grassLight : M.grass;
            p.shade[k] = 7 + tone * 6 + dice(i + x0, j + y0, 33) * 2;
          }
      }
  };

  /** Tufts of blades, some with flowers, here and there where there is room. */
  const tufts = (p: Patch, x0: number, y0: number): void => {
    const { n } = p;
    const reach = 5;
    for (let b = Math.floor((y0 - reach) / 16); b * 16 < y0 + n + reach; b++)
      for (let a = Math.floor((x0 - reach) / 16); a * 16 < x0 + n + reach; a++) {
        const roll = dice(a, b, 18);
        if (roll > 0.55) continue;
        const x = Math.floor((a + 0.15 + dice(a, b, 16) * 0.7) * 16);
        const y = Math.floor((b + 0.15 + dice(a, b, 17) * 0.7) * 16);
        if (roll > 0.12 + waves(x / 60, y / 60, 21) * 0.35) continue;
        const near = course.near(x, y, plant);
        if (near && Math.abs(near.d) - HALF < 14) continue;
        const kind = Math.floor(dice(a, b, 19) * 8);
        const flower = [M.petalWhite, M.petalYellow, M.petalRed, 0][kind % 4]!;
        for (let i = 0; i < 9; i++) {
          const [u, v] = [Math.floor(dice(kind, i) * 8) - 4, Math.floor(dice(kind, i, 1) * 8) - 4];
          const [c, r] = [x + u - x0, y + v - y0];
          if (c < 0 || r < 0 || c >= n || r >= n) continue;
          const k = c + r * n;
          if (p.crust[k] !== GRASS) continue;
          const high = Math.max(2, Math.round(5.6 - Math.hypot(u, v) * 0.7 + dice(kind, i, 2) * 2));
          const bloom = flower && i % 3 === 0;
          p.tall[k] = bloom ? high + 1 : high;
          p.top[k] = bloom ? flower : i % 2 ? M.leafLight : M.grassLight;
          p.shade[k] = 6 + dice(kind, i, 3) * 6;
        }
      }
  };

  return (x0, y0, p) => {
    const { n } = p;
    let f = sheets.get(n);
    if (!f) sheets.set(n, (f = new Sheets(n)));
    course.over(x0, y0, n, f.s, f.d);
    clouds(f.swell, x0, y0, n, 110, 3);
    clouds(f.lush, x0, y0, n, 26, 5);
    clouds(f.fine, x0, y0, n, 7, 9);
    clouds(f.edge, x0, y0, n, 13, 4);
    p.tall.fill(0);
    let green = false;
    for (let j = 0, k = 0; j < n; j++)
      for (let i = 0; i < n; i++, k++) {
        const x = x0 + i + 0.5;
        const y = y0 + j + 0.5;
        const d = f.d[k]!;
        const s = f.s[k]!;
        const off = Math.abs(d) - HALF;
        if (off < 0) {
          road(p, k, x, y, s, d);
          continue;
        }
        const near = d !== AWAY;
        const i8 = near ? Math.floor(s / 8) : 0;
        p.under[k] = M.dirt;
        p.crust[k] = 4;
        p.deep[k] = M.stoneDark;
        p.height[k] = LEVEL;
        const roll = dice(x, y);
        p.shade[k] = 4 + roll * 8;
        if (off < KERB.wide - 5 && kerbed[i8]) {
          p.top[k] = M.stoneDark;
          continue;
        }
        // sand where cars run wide, raked; bare earth beside the road where wheels have been
        const sand = pits[d > 0 ? 0 : 1];
        const wide = near ? sand[i8]! + (sand[i8 + 1]! - sand[i8]!) * (s / 8 - i8) : 0;
        if (wide && off < (48 + (waves(x / 26, y / 26, 8) - 0.5) * 16) * wide) {
          const rake = (((off + waves(x / 34, y / 34, 2) * 9) % 6) + 6) % 6;
          p.top[k] = M.sand;
          p.under[k] = M.sandDark;
          p.shade[k] = (rake < 1.2 ? 1 : 8.5) + f.fine[k]! * 3 + roll * 2.4;
          continue;
        }
        if (off < 3 + f.edge[k]! * 9) {
          p.top[k] = roll + f.fine[k]! > 1.05 ? M.dirtDark : M.dirt;
          continue;
        }
        // the meadow: soft patches of three greens, and it swells a little away from the road
        const swell = near ? Math.min(1, Math.max(0, off - 70) / 120) : 1;
        p.height[k] = LEVEL + 1 + Math.floor(f.swell[k]! * swell * 7);
        const tone = f.lush[k]! * 0.68 + f.fine[k]! * 0.32;
        const t = tone + (roll - 0.5) * 0.1;
        p.top[k] = t > 0.6 ? M.grassLight : t < 0.36 ? M.grassDark : M.grass;
        p.shade[k] = Math.max(0, Math.min(15, 1.5 + tone * 11 + roll * 3));
        p.crust[k] = GRASS;
        green = true;
      }
    if (!green) return;
    clumps(p, f, x0, y0);
    tufts(p, x0, y0);
  };
}
