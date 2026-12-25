import { goesOn, M } from '../engine/materials';
import { Fours, LEVEL_WITH, shadeOf, type Mesh } from '../engine/mesher';
import { PAD, SQUARE } from '../engine/painter';
import { COLUMNS, evenAt, evened, full as inFull, thin, type Soil } from '../engine/soil';
import { spent } from '../engine/spent';
import { DRY } from '../engine/water';
import { dice, waves } from '../models/kit';
import { Reaches, SURFACE, type Waters } from './water';

/**
 * What the ground is made of. It is solid blocks all the way down to the bottom of the deepest
 * hole, one column beside the next, so a place is known from how high its column stands, and a
 * stretch of it is a few tables with a number a column. What blasts have taken out is a list of
 * digs, taken out of those tables in the same way for the wheels that drop into a hole and by the
 * builders of the picture.
 */

export { SQUARE };
/** How deep the ground goes, and the level the road lies on. */
export const DEEP = 28;
export const LEVEL = 12;

/** A stretch of ground, `n` columns a side, row after row. */
export class Patch {
  /** How high the ground stands there, from the bottom of it all, and what the top block is. */
  readonly height: Uint8Array;
  readonly top: Uint8Array;
  /** How much lighter or darker than others of its kind that block is, 0 to 15. */
  readonly shade: Uint8Array;
  /** Grass and flowers that stand on it, so many blocks high: wheels never feel them. */
  readonly tall: Uint8Array;
  /** What lies under the top block, for how many blocks, and what under that. */
  readonly under: Uint8Array;
  readonly crust: Uint8Array;
  readonly deep: Uint8Array;
  /** How high it stood before anything was dug out of it. */
  readonly whole: Uint8Array;
  /** What the stalks of what grows here are made of, and what is under them when they are gone. */
  stem: number = M.grass;
  root: number = M.grass;

  constructor(readonly n: number) {
    const row = (): Uint8Array => new Uint8Array(n * n);
    [this.height, this.top, this.shade, this.tall] = [row(), row(), row(), row()];
    [this.under, this.crust, this.deep, this.whole] = [row(), row(), row(), row()];
  }
}

/** Fills in a patch whose first column is at a place, all of it but `whole`. */
export type Ground = (x0: number, y0: number, p: Patch) => void;

/** How high it stands at a column, from the bottom of it all, before anything is dug: where that is
 * known without working out what it is made of, as in every arena. It only ever goes down there from
 * the level that one drives on (`HIGHEST`). */
export type Lies = (x: number, y: number) => number;

/** So nothing that flies higher than this over an arena can touch its ground, or water: 0 is that
 * level. */
export const HIGHEST = 0;

/** A ball taken out of the ground: its middle (`z` over the road's level) and its size. */
export interface Dig {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
  /** Something heavy came down there and nothing burnt: it is a bowl, so much flatter than a ball. */
  readonly pressed?: number;
  /** It is a hole in ice: that is not black about it but cracked, and white. */
  readonly cold?: boolean;
}

/** How far past its edge a dig still blackens the ground, at the most. */
const SCORCH = 1.75;
/** The cracks about a hole in ice: how far out they go at the most, and at the least; how many there
 * are, and how many more there may be; how broad each begins, in blocks; and how far out it is all
 * white. */
const CRACKS = { reach: 2.7, least: 1.35, n: 6, more: 4, broad: 3.2, rim: 1.12 } as const;
/** How far from its middle a dig changes the ground. */
export const reachOf = ({ r, cold }: Dig): number => r * (cold ? CRACKS.reach : SCORCH);

/** Whether the ice about a hole is cracked there, `out` times as far from its middle as its edge is:
 * they run out from it like the rays of a star, none of them quite straight. */
function cracked({ x, y, r }: Dig, dx: number, dy: number, out: number): boolean {
  const { reach, least, n, more, broad, rim } = CRACKS;
  if (out < rim) return true;
  const all = n + Math.floor(dice(x, y, 4) * (more + 1));
  const bent = (waves((x + dx) / 13, (y + dy) / 13, 6) - 0.5) * 1.6 * (out - 1);
  const turn = (Math.atan2(dy, dx) / (Math.PI * 2)) * all + bent;
  const i = Math.round(turn);
  const far = least + dice(((i % all) + all) % all, x + y, 7) * (reach - least);
  if (out > far) return false;
  const aside = Math.abs(turn - i) * ((Math.PI * 2) / all) * out * r;
  return aside < 0.6 + (broad * (far - out)) / (far - 1);
}

/** Take the digs out of a patch: what is in a hole is gone, what is near it is burnt. */
export function takeOut(p: Patch, x0: number, y0: number, digs: readonly Dig[]): void {
  const { n, height, whole, top, tall, under, deep, crust, shade, root } = p;
  for (const d of digs) {
    const { pressed = 1 } = d;
    const far = reachOf(d) + 1;
    const from = (v: number, at: number): number => Math.max(0, Math.floor(v - far - at));
    const to = (v: number, at: number): number => Math.min(n - 1, Math.floor(v + far - at));
    for (let j = from(d.y, y0); j <= to(d.y, y0); j++)
      for (let i = from(d.x, x0); i <= to(d.x, x0); i++) {
        const x = x0 + i + 0.5;
        const y = y0 + j + 0.5;
        const dx = x - d.x;
        const dy = y - d.y;
        const flat = dx * dx + dy * dy;
        const k = i + j * n;
        // soot flies out further one way than another
        const out = Math.sqrt(flat) / d.r;
        const l = Math.sqrt(flat) || 1;
        const ray = waves((dx / l) * 2.4 + d.x, (dy / l) * 2.4 + d.y, 8);
        const near = Math.min(1, (SCORCH - 0.62 * ray - out) / 0.7);
        if (near <= 0 && !d.cold) continue;
        const black = d.pressed ? 0 : near;
        if (tall[k]) {
          tall[k] = 0;
          top[k] = root;
        }
        // the edge of a hole is ragged, block by block
        const r = d.r + (dice(x, y, 3) - 0.5) * 2.2;
        const h = r > 0 && flat < r * r ? LEVEL + d.z - Math.sqrt(r * r - flat) * pressed : DEEP;
        const cut = h < height[k]!;
        if (cut) {
          height[k] = Math.max(1, Math.round(h));
          top[k] = height[k]! > whole[k]! - crust[k]! ? under[k]! : deep[k]!;
          shade[k] = shadeOf(x, y, height[k]!);
        }
        if (d.cold) {
          if (cut || !cracked(d, dx, dy, out)) continue;
          const own = dice(x, y, 5);
          top[k] = own < 0.25 ? M.snowShade : M.iceWhite;
          shade[k] = 7 + own * 8;
          continue;
        }
        const roll = waves(x / 3.1, y / 3.1, 5) * 0.72 + dice(x, y, 5 + height[k]!) * 0.28;
        if (roll < black * (cut ? 0.42 : 0.66)) top[k] = roll < black * 0.4 ? M.char : M.ash;
        else if (!cut) shade[k] = shade[k]! * (1 - black * 0.7);
      }
  }
}

/** One square as it is drawn, and as it is asked about: every step of it, or nothing where a sheet
 * will do (`sheetAt`); how high each column stands without its grass, or, where it is as level as a
 * table, only that; what is on top of each, if its painter is not told the same; and what that is told
 * (engine/soil.ts). */
export interface SquareMade {
  readonly mesh: Mesh | null;
  readonly heights: Uint8Array;
  readonly tops: Uint8Array | null;
  readonly soil: Soil;
}

const N = COLUMNS;
const patch = new Patch(N);
const reaches = new Reaches(N);
const stands = new Uint8Array(SQUARE * SQUARE);
/** How far off dry land each column is. */
const off = new Float32Array(N * N);

/** `round`: it is looked at from every side and not from the south alone. */
export function buildSquare(
  ground: Ground,
  a: number,
  b: number,
  digs: readonly Dig[],
  waters: Waters | null = null,
  round = false,
): SquareMade {
  const [x0, y0] = [a * SQUARE - PAD, b * SQUARE - PAD];
  ground(x0, y0, patch);
  patch.whole.set(patch.height);
  const tops = new Uint8Array(SQUARE * SQUARE);
  // never mind the flowers
  for (let j = 0, o = 0; j < SQUARE; j++)
    for (let k = PAD + (j + PAD) * N, e = k + SQUARE; k < e; k++)
      tops[o++] = patch.tall[k] ? patch.root : patch.top[k]!;
  takeOut(patch, x0, y0, digs);
  for (let j = 0; j < SQUARE; j++) {
    const k = PAD + (j + PAD) * N;
    stands.set(patch.height.subarray(k, k + SQUARE), j * SQUARE);
  }
  const few = thin(patch);
  if (few && !digs.length) spent(tops);
  const made = {
    heights: evened(stands),
    // (of what was there before anything was dug)
    tops: few && !digs.length ? null : tops,
    soil: few ?? inFull(patch),
  };
  const high = round && few && !digs.length ? evenAt(few) : 0;
  if (high && (!waters || high > STANDS)) return { mesh: null, ...made };
  const mesh = meshPatch(patch, digs.length > 0, round);
  const glass = waters?.over(x0, y0, N, reaches) && waterOf(patch.height, reaches, waters);
  return { mesh: glass ? { ...mesh, glass } : mesh, ...made };
}

/** A square that is so high everywhere, for a world that is seen from every side: there it is only ever
 * drawn as it was painted, so it does not matter what its blocks are made of. */
export function sheetAt(high: number): Mesh {
  const faceCount = SQUARE * SQUARE;
  const faces = new Uint8Array(faceCount * 4).fill(M.grass);
  const quads = Uint32Array.of(((high - 1) << 20) >>> 0, SQUARE | (SQUARE << 10) | (4 << 20), 0, 0);
  return { quads, quadCount: 1, faces, faceCount, size: [SQUARE, SQUARE, high] };
}

/** The top block of the water, and how far from the shore that is told. */
const STANDS = Math.ceil(LEVEL + SURFACE) - 1;
const SHORE = 7;

/** The water over a patch, wherever that lies lower than the water stands: one sheet of blocks, as
 * the ground hides what of it is in there (engine/water.ts says what is told of each). */
function waterOf(
  height: Uint8Array,
  { inside, along, aside, runs }: Reaches,
  w: Waters,
): Mesh | null {
  if (!height.some((h) => h <= STANDS)) return null;
  // once there, and once back
  for (let k = 0; k < N * N; k++) off[k] = height[k]! <= STANDS && w.wet(inside[k]!) ? SHORE : 0;
  const least = (k: number, next: number, more: number): void => {
    if (off[next]! + more < off[k]!) off[k] = off[next]! + more;
  };
  for (let j = 1; j < N - 1; j++)
    for (let i = 1, k = 1 + j * N; i < N - 1; i++, k++) {
      least(k, k - 1, 1);
      least(k, k - N, 1);
      least(k, k - N - 1, 1.41);
      least(k, k - N + 1, 1.41);
    }
  for (let j = N - 2; j > 0; j--)
    for (let i = N - 2, k = i + j * N; i > 0; i--, k--) {
      least(k, k + 1, 1);
      least(k, k + N, 1);
      least(k, k + N + 1, 1.41);
      least(k, k + N - 1, 1.41);
    }
  let [ax, ay, bx, by] = [SQUARE, SQUARE, -1, -1];
  for (let j = 0; j < SQUARE; j++)
    for (let i = 0, k = PAD + (j + PAD) * N; i < SQUARE; i++, k++)
      if (off[k]) {
        [ax, ay] = [Math.min(ax, i), Math.min(ay, j)];
        [bx, by] = [Math.max(bx, i), Math.max(by, j)];
      }
  if (bx < 0) return null;
  const [long, wide] = [bx - ax + 1, by - ay + 1];
  const faces = new Uint8Array(long * wide * 4);
  for (let j = 0, o = 0; j < wide; j++)
    for (let i = 0, k = PAD + ax + (j + ay + PAD) * N; i < long; i++, k++, o += 4) {
      if (!off[k]) {
        faces[o + 3] = DRY;
        continue;
      }
      faces[o] = Math.floor(along[k]!) & 255;
      faces[o + 1] = (Math.floor(aside[k]!) + 128) & 255;
      faces[o + 2] =
        (Math.min(15, STANDS + 1 - height[k]!) << 4) | Math.min(15, Math.round(off[k]! * 2));
      faces[o + 3] = Math.round(runs[k]! * 254);
    }
  return {
    quads: Uint32Array.of(
      (ax | (ay << 10) | (STANDS << 20)) >>> 0,
      (long | (wide << 10) | (4 << 20)) >>> 0,
      0,
      0,
    ),
    quadCount: 1,
    faces,
    faceCount: long * wide,
    size: [SQUARE, SQUARE, STANDS + 1],
  };
}

/** Which tops are in a sheet by now, and which sheets go on under a column: a bit for each height
 * above the lowest. */
const done = new Uint8Array(N * N);
const floors = new Uint32Array(N * N);

/** How dark the corner between two sides is, `c` being what stands across from it. */
const dark = (a: number, b: number, c: number): number => (a & b ? 3 : a + b + c);

/**
 * The faces of a patch without its rim. Seen from above it is flat ground at a few heights, so each
 * height is one big sheet that goes on under whatever stands on it, and the sides of every step.
 * Those that look north are left out: the picture never shows them. So are those of a step of one
 * block in grass or sand, as the sheet under it is painted like what is over it and goes on in
 * there. In a world that is looked at from all `round` nothing is left out. What grows on it is no
 * blocks: that is painted (engine/painter.ts).
 */
export function meshPatch(p: Patch, holes: boolean, round = false): Mesh {
  const quads = new Fours((n) => new Uint32Array(n));
  const faces = new Fours((n) => new Uint8Array(n));
  const { height: full, top, shade, whole, under, crust, deep } = p;
  const last = PAD + SQUARE;
  let low = DEEP;
  let high = 0;
  for (let j = PAD; j < last; j++)
    for (let i = PAD; i < last; i++) {
      const h = full[i + j * N]!;
      if (h < low) low = h;
      if (h > high) high = h;
    }

  const rect = (x: number, y: number, z: number, w: number, h: number, dir: number): number => {
    const q = quads.room(1);
    const f = faces.room(w * h);
    quads.all[q] = ((x - PAD) | ((y - PAD) << 10) | (z << 20)) >>> 0;
    quads.all[q + 1] = (w | (h << 10) | (dir << 20)) >>> 0;
    quads.all[q + 2] = f / 4;
    return f;
  };

  // ---- the sides of every step, one direction after another, joined where neighbours are alike

  /** Whether grass goes on in grass over a step, or sand in sand: then that is hardly to be seen. */
  const slightly = (k: number, next: number): boolean => goesOn(top[k]!) && goesOn(top[k + next]!);

  /** Whether the sheet at a step's foot goes on under it, as far in as one looks. */
  const floored = (k: number, z: number, dir: 0 | 1 | 3): boolean => {
    const bit = z - low < 32 ? 1 << (z - low) : 0;
    if (!(floors[k]! & bit)) return false;
    if (dir !== 3) return true;
    // from the south one looks in under it for more than a block
    return k + N < last * N && (full[k + N]! <= z || (floors[k + N]! & bit) !== 0);
  };

  const sides = (dir: 0 | 1 | 2 | 3): void => {
    const next = [1, -1, N, -N][dir]!;
    // along x for those that look north or south; for some, up comes before along
    const across = dir > 1;
    const run = across ? 1 : N;
    const first = dir === 1 || dir === 2;
    for (let v = PAD; v < last; v++)
      for (let u = PAD; u < last; u++) {
        const k = across ? u + v * N : v + u * N;
        const h = full[k]!;
        const z = full[k + next]!;
        if (z >= h) continue;
        // a single block's step to the side is not to be told from the sheet under it
        if (!round && dir !== 3 && h - z === 1 && z === low) continue;
        const slight = h - z === 1 && slightly(k, next);
        const hidden = (c: number): boolean => slight && !round && dir !== 2 && floored(c, z, dir);
        if (hidden(k)) continue;
        let long = 1;
        for (let e = k + run; u + long < last && full[e] === h && full[e + next] === z; e += run) {
          if (h - z === 1 && slightly(e, next) !== slight) break;
          if (hidden(e)) break;
          long++;
        }
        const up = h - z;
        const x = across ? u : v;
        const y = across ? v : u;
        const f = first ? rect(x, y, z, up, long, dir) : rect(x, y, z, long, up, dir);
        if (slight) {
          for (let s = 0, c = k; s < long; s++, c += run)
            faces.all.set([top[c]!, 0, (15 << 4) | shade[c]!, LEVEL_WITH], f + s * 4);
          u += long - 1;
          continue;
        }
        for (let s = 0, c = k; s < long; s++, c += run)
          for (let l = 0; l < up; l++)
            step(first, f + (first ? s * up + l : l * long + s) * 4, c, next, run, z + l, z, h);
        u += long - 1;
      }
  };

  /** One face of a step's side: `c` its column, `l` how high it is, from `z` up to `h`; `first`: up
   * comes before along. */
  const step = (
    first: boolean,
    o: number,
    c: number,
    next: number,
    run: number,
    l: number,
    z: number,
    h: number,
  ): void => {
    const F = faces.all;
    F[o] = l === h - 1 ? top[c]! : l >= whole[c]! - crust[c]! ? under[c]! : deep[c]!;
    // what stands in front of it, to both sides and under it
    const back = full[c + next - run]!;
    const on = full[c + next + run]!;
    const b = back > l ? 1 : 0;
    const n = on > l ? 1 : 0;
    const foot = l === z ? 1 : 0;
    const lb = dark(b, foot, back >= l ? 1 : 0);
    const ln = dark(n, foot, on >= l ? 1 : 0);
    const ub = dark(b, 0, back > l + 1 ? 1 : 0);
    const un = dark(n, 0, on > l + 1 ? 1 : 0);
    const eb = b ? 2 : full[c - run]! > l ? 0 : 1;
    const en = n ? 2 : full[c + run]! > l ? 0 : 1;
    const ed = foot * 2;
    const eu = l === h - 1 ? 1 : 0;
    F[o + 1] = first
      ? lb | (ub << 2) | (ln << 4) | (un << 6)
      : lb | (ln << 2) | (ub << 4) | (un << 6);
    F[o + 2] = (Math.max(6, 15 - (h - 1 - l)) << 4) | shadeOf(c % N, (c / N) | 0, l);
    F[o + 3] = first
      ? ed | (eu << 2) | (eb << 4) | (en << 6)
      : eb | (en << 2) | (ed << 4) | (eu << 6);
  };

  // ---- the tops, a sheet for each height, the highest first

  const sheets = (): void => {
    done.fill(0);
    floors.fill(0);
    for (let h = high; h >= low; h--) {
      // the stretch in which there is any at this height, and whether anything there is lower
      let ax = last;
      let ay = last;
      let bx = 0;
      let by = 0;
      for (let j = PAD; j < last; j++)
        for (let i = PAD, k = i + j * N; i < last; i++, k++)
          if (full[k] === h) {
            if (i < ax) ax = i;
            if (i > bx) bx = i;
            if (j < ay) ay = j;
            by = j;
          }
      if (ax > bx) continue;
      if (!lower(full, ax, ay, bx, by, h)) {
        spread(ax, ay, bx, by, h);
        continue;
      }
      for (let j = ay; j <= by; j++)
        for (let i = ax, k = i + j * N; i <= bx; i++, k++) {
          if (full[k] !== h || done[k]) continue;
          let w = 1;
          for (let e = 1; i + e <= bx && full[k + e]! >= h; e++)
            if (full[k + e] === h && !done[k + e]) w = e + 1;
          let l = 1;
          grow: for (let e = 1; j + e <= by; e++) {
            let some = false;
            for (let q = k + e * N, r = q + w; q < r; q++) {
              if (full[q]! < h) break grow;
              if (full[q] === h && !done[q]) some = true;
            }
            if (some) l = e + 1;
            else if (e - l > 6) break;
          }
          for (let e = 0; e < l; e++) done.fill(1, k + e * N, k + e * N + w);
          spread(i, j, i + w - 1, j + l - 1, h);
        }
    }
    if (!round) for (const dir of [3, 0, 1] as const) seams(dir);
  };

  /** A sheet that goes on under the steps all round it, where nothing is lower: there it is hidden,
   * but for what one sees of it in under a step. */
  const spread = (ax: number, ay: number, bx: number, by: number, h: number): void => {
    let [x0, x1, y1] = [ax, bx, by];
    while (y1 < last - 1 && y1 < by + 2 && !lower(full, x0, y1 + 1, x1, y1 + 1, h)) y1++;
    if (x0 > PAD && !lower(full, x0 - 1, ay, x0 - 1, y1, h)) x0--;
    if (x1 < last - 1 && !lower(full, x1 + 1, ay, x1 + 1, y1, h)) x1++;
    sheet(x0, ay, x1 - x0 + 1, y1 - ay + 1, h);
  };

  /** Pieces of sheet under those steps of one block that no sheet goes on under yet. */
  const seams = (dir: 0 | 1 | 3): void => {
    const next = dir === 0 ? 1 : dir === 1 ? -1 : -N;
    const run = dir === 3 ? 1 : N;
    const deep = dir === 3 ? 2 : 1;
    const open = (k: number): boolean => {
      const h = full[k]!;
      const z = h - 1;
      return full[k + next] === z && slightly(k, next) && !floored(k, z, dir);
    };
    for (let v = PAD; v <= last - deep; v++)
      for (let u = PAD; u < last; u++) {
        const k = dir === 3 ? u + v * N : v + u * N;
        if (!open(k)) continue;
        const z = full[k]! - 1;
        let long = 1;
        for (let e = k + run; u + long < last && full[e] === z + 1 && open(e); e += run) long++;
        // one that is lower there needs no floor, and may not have one
        let two = deep === 2;
        for (let e = 0; two && e < long; e++) two = full[k + e + N]! >= z;
        if (dir === 3) {
          if (!two) continue;
          sheet(u, v, long, 2, z);
        } else sheet(v, u, 1, long, z);
        u += long - 1;
      }
  };

  const sheet = (x: number, y: number, w: number, l: number, h: number): void => {
    let o = rect(x, y, h - 1, w, l, 4);
    const F = faces.all;
    for (let j = y; j < y + l; j++)
      for (let i = x, k = x + j * N; i < x + w; i++, k++, o += 4) {
        if (full[k]! > h && h - low < 32) floors[k]! |= 1 << (h - low);
        const we = full[k - 1]!;
        const ea = full[k + 1]!;
        const so = full[k - N]!;
        const no = full[k + N]!;
        const W = we > h ? 1 : 0;
        const E = ea > h ? 1 : 0;
        const S = so > h ? 1 : 0;
        const O = no > h ? 1 : 0;
        F[o] = top[k]!;
        F[o + 1] =
          dark(W, S, full[k - 1 - N]! > h ? 1 : 0) |
          (dark(E, S, full[k + 1 - N]! > h ? 1 : 0) << 2) |
          (dark(W, O, full[k - 1 + N]! > h ? 1 : 0) << 4) |
          (dark(E, O, full[k + 1 + N]! > h ? 1 : 0) << 6);
        F[o + 2] = ((holes ? skyOver(full, k, h) : 15) << 4) | shade[k]!;
        F[o + 3] =
          (W ? 2 : we < h ? 1 : 0) |
          ((E ? 2 : ea < h ? 1 : 0) << 2) |
          ((S ? 2 : so < h ? 1 : 0) << 4) |
          ((O ? 2 : no < h ? 1 : 0) << 6);
      }
  };

  // in the order `sidesOf` has them: tops, south, east, west
  sheets();
  sides(3);
  sides(0);
  sides(1);
  if (round) sides(2);
  const [lines, looks] = [quads.done, faces.done];
  spent(quads.all, faces.all);
  return {
    quads: lines,
    quadCount: quads.n / 4,
    faces: looks,
    faceCount: faces.n / 4,
    size: [SQUARE, SQUARE, high],
  };
}

/** Whether any column of a stretch is lower than `h`. */
function lower(
  full: Uint8Array,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  h: number,
): boolean {
  for (let j = ay; j <= by; j++)
    for (let k = ax + j * N, e = bx + j * N; k <= e; k++) if (full[k]! < h) return true;
  return false;
}

const ROUND = [1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1] as const;

/** How much of the sky the bottom of a hole sees, 0 to 15, by how steeply its sides go up. */
function skyOver(full: Uint8Array, k: number, h: number): number {
  let shut = 0;
  for (let i = 0; i < 8; i++) {
    const way = ROUND[i]!;
    const up = Math.max(
      (full[k + way]! - h) * 0.7,
      (full[k + way * 3]! - h) / 3.4,
      (full[k + way * 6]! - h) / 7,
    );
    if (up > 0) shut += Math.min(1, up);
  }
  return Math.round(15 * (1 - (shut / 8) * 0.72));
}
