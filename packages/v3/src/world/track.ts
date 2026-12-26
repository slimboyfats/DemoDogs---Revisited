import { M } from '../engine/materials';
import { clouds, dice, waves } from '../models/kit';
import { KERB } from '../models/trackside';
import { AWAY, type Bend, type Course } from './course';
import { LEVEL, type Ground, type Patch } from './ground';
import { lay, Reaches, type Bed, type Waters } from './water';

/**
 * What every track has: a road so wide, kerbs round its bends, the line that is the quickest round
 * it, and the ground it lies in. What a world makes that of, and what lies beyond the road, it says
 * itself (`Look`); nothing here is drawn or stood up.
 */
export const HALF = 68;
/** How far from the line to the first bend. */
export const LEAD = 1100;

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
 * to the left of the road's middle, for every eighth block of a lap. It is worked out once somebody asks: in an
 * arena nobody does.
 */
export function racingLine(course: Course): (s: number) => number {
  const n = Math.round(course.length / 8);
  let line: Float32Array | null = null;
  return (s) => {
    line ??= lineOf(course, n);
    const f = (course.wrap(s) / course.length) * n;
    const i = Math.floor(f);
    return line[i % n]! + (line[(i + 1) % n]! - line[i % n]!) * (f - i);
  };
}

function lineOf(course: Course, n: number): Float32Array {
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
  return line;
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

/** What a world's ground is made of along the road, and who says what lies beyond it. */
export interface Look {
  /** Tarmac as it is, where tyres run, and under its skin; the ground deep under it. */
  readonly road: Readonly<Record<'top' | 'worn' | 'under' | 'deep', number>>;
  /** The lines along its edges, and those down its middle. */
  readonly lines: Readonly<Record<'edge' | 'middle', number>>;
  /** Bare ground beside the road, of two kinds, and how much it reaches out here and there. */
  readonly verge: { readonly wide: number; readonly some: number; readonly most: number };
  /** Where cars run wide of a bend: what they are caught in, and what lies under that; `band`: it
   * is no sand but tarmac, painted, and the other colour of its stripes. */
  readonly pit: { readonly top: number; readonly under: number; readonly band?: number };
  /** Nobody races on it: no line to start at, no kerbs, nothing beside it to be caught in, and the
   * bare ground beside it, if there is any, has blown in over its edges. */
  readonly open?: boolean;
  /** Something painted on the road at a place, or 0. */
  readonly painted?: (s: number, d: number) => number;
  /** The water in it, and what that lies in. */
  readonly water?: { readonly in: Waters; readonly bed: Bed };
  /** The country the road goes through, asked for once by everyone who makes ground of it. */
  readonly country: (course: Course) => Country;
}

/** What lies beyond the road's edge and what grows there, a patch at a time. */
export interface Country {
  /** A patch is to be filled in: `s` and `d` say where along the road each column of it is. */
  begin(p: Patch, x0: number, y0: number, s: Float32Array, d: Float32Array): void;
  /** One column of it, `off` blocks from the road's edge. */
  column(k: number, x: number, y: number, off: number, near: boolean): void;
  /** What stands on it, now that all columns are there. */
  end(): void;
}

/** The tables a patch of ground is worked out in, `n` places a side. */
class Sheets {
  readonly s: Float32Array;
  readonly d: Float32Array;
  readonly fine: Float32Array;
  readonly edge: Float32Array;
  readonly wet: Reaches;

  constructor(readonly n: number) {
    const row = (): Float32Array => new Float32Array(n * n);
    [this.s, this.d, this.fine, this.edge] = [row(), row(), row(), row()];
    this.wet = new Reaches(n);
  }
}

/** How the ground is made at each place: road, its worn edges, and the country beyond. */
export function trackGround(course: Course, look: Look): Ground {
  const racing = racingLine(course);
  // what goes along the road, looked up for every eighth block of the lap: whether there are
  // kerbs, how much cars turn there, and how wide the sand is where they run wide, on each side
  const n8 = Math.ceil(course.length / 8) + 1;
  const kerbed = new Uint8Array(n8);
  const turning = new Float32Array(n8);
  const pits = [new Float32Array(n8), new Float32Array(n8)] as const;
  const { open } = look;
  const blown = open && look.verge.wide > 0;
  for (const { from, to } of open ? [] : kerbRuns(course))
    for (let v = Math.ceil(from / 8); v <= to / 8; v++) kerbed[course.wrap(v * 8) / 8] = 1;
  for (const b of course.bends) {
    const half = (b.to - b.from) / 2;
    for (let i = 0; i < n8; i++) {
      const rel = course.gap(b.mid, i * 8);
      const busy = 1 - Math.max(0, Math.abs(rel) - half * 0.4) / 420;
      turning[i] = Math.max(turning[i]!, busy);
      const ends = Math.min(1, (rel + half - 190) / 130, (half + 260 - rel) / 170);
      const pit = pits[b.way > 0 ? 1 : 0];
      if (sharp(b) && ends > 0 && !open) pit[i] = Math.max(pit[i]!, Math.sqrt(ends));
    }
  }
  const sheets = new Map<number, Sheets>();
  const { road: tar, lines, verge, pit, painted } = look;
  const country = look.country(course);
  const left = open ? [] : streaks(course);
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
    p.under[k] = tar.under;
    p.crust[k] = 3;
    p.deep[k] = tar.deep;
    const roll = dice(x, y, 2);
    const edge = HALF - Math.abs(d);
    if (blown) {
      if (edge < 15 && edge < waves(x / 19, y / 19, 5) * 19 - 4 + roll * 2) {
        p.top[k] = roll > 0.7 ? verge.some : verge.most;
        p.shade[k] = 4 + roll * 7;
        return;
      }
    } else if (s < 15 && !open) {
      // the line the race starts at, in squares
      p.top[k] = (Math.floor(s / 5) + Math.floor(d / 5)) & 1 ? M.line : M.black;
      p.shade[k] = 6 + roll * 4;
      return;
    }
    const paint =
      edge < 4 && !blown
        ? lines.edge
        : Math.abs(d) < 2 && s % 84 < 42
          ? lines.middle
          : (painted?.(s, d) ?? 0);
    if (paint) {
      p.top[k] = paint;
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
    p.top[k] = dark > 0.6 ? tar.worn : tar.top;
    // and brushed all over, the way everyone goes
    const brush = waves(s / 90, d / 1.7, 11) * 0.5 + waves(s / 230, d / 4.6, 12) * 0.5 - 0.5;
    const patch = waves(x / 38, y / 38, 6) - 0.5;
    const light = 8.8 - dark * 8 + brush * 8 + patch * 3 + (roll - 0.5) * 1.6;
    p.shade[k] = Math.max(0, Math.min(15, light));
  };

  /** The land beside the road at a place, `off` blocks from its edge. */
  const beside = (p: Patch, f: Sheets, k: number, x: number, y: number, off: number): void => {
    const d = f.d[k]!;
    const s = f.s[k]!;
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
      return;
    }
    // sand where cars run wide, raked; bare earth beside the road where wheels have been
    const sand = pits[d > 0 ? 0 : 1];
    const wide = near ? sand[i8]! + (sand[i8 + 1]! - sand[i8]!) * (s / 8 - i8) : 0;
    if (pit.band && wide && off < 50 * wide) {
      p.top[k] = off % 16 < 5 ? pit.band : pit.top;
      p.under[k] = pit.under;
      p.shade[k] = 6 + f.fine[k]! * 3 + roll * 3;
      return;
    }
    const ragged = (waves(x / 26, y / 26, 8) - 0.5) * 16 + (dice(x >> 1, y >> 1, 3) - 0.5) * 5;
    if (!pit.band && wide && off < (48 + ragged) * wide) {
      const rake = (((off + waves(x / 34, y / 34, 2) * 9) % 6) + 6) % 6;
      p.top[k] = pit.top;
      p.under[k] = pit.under;
      p.shade[k] = (rake < 1.2 ? 1 : 7.5) + f.fine[k]! * 5 + roll * 2.4;
      // stones in it that the rake left lying
      const stone = dice(x >> 1, y >> 1, 4);
      if (stone > 0.985) {
        p.top[k] = stone > 0.995 ? M.stoneDark : M.stoneLight;
        p.tall[k] = 1;
      }
      return;
    }
    if (off < verge.wide + f.edge[k]! * verge.wide * 3) {
      p.top[k] = roll + f.fine[k]! > 1.05 ? verge.some : verge.most;
      return;
    }
    country.column(k, x, y, off, near);
  };

  return (x0, y0, p) => {
    const { n } = p;
    let f = sheets.get(n);
    if (!f) sheets.set(n, (f = new Sheets(n)));
    course.over(x0, y0, n, f.s, f.d);
    clouds(f.fine, x0, y0, n, 7, 9);
    clouds(f.edge, x0, y0, n, 13, 4);
    country.begin(p, x0, y0, f.s, f.d);
    p.tall.fill(0);
    const { water } = look;
    const wet = water?.in.over(x0, y0, n, f.wet) ? water.bed : null;
    for (let j = 0, k = 0; j < n; j++)
      for (let i = 0; i < n; i++, k++) {
        const x = x0 + i + 0.5;
        const y = y0 + j + 0.5;
        const off = Math.abs(f.d[k]!) - HALF;
        if (off < 0) road(p, k, x, y, f.s[k]!, f.d[k]!);
        else beside(p, f, k, x, y, off);
        if (wet) lay(p, k, x, y, f.wet.inside[k]!, off, wet);
      }
    country.end();
  };
}
