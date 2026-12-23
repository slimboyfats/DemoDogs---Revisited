import { linear, M, MATERIALS, materialOf } from '../engine/materials';
import { Fours, shadeOf, type Mesh } from '../engine/mesher';
import { dice, waves } from '../models/kit';

/**
 * What the ground is made of. It is solid blocks all the way down to the bottom of the deepest
 * hole, one column beside the next, so a place is known from how high its column stands, and a
 * stretch of it is a few tables with a number a column. What blasts have taken out is a list of
 * digs, taken out of those tables in the same way for the wheels that drop into a hole and by the
 * builders of the picture.
 */

/** Blocks a side of one square of ground, how deep it goes, and the level the road lies on. */
export const SQUARE = 64;
export const DEEP = 28;
export const LEVEL = 12;
/** How many columns of its neighbours a square is meshed with, for the light along its sides. */
const PAD = 6;
/** How many blocks to one point of the ground as it is looked at from far above. */
export const ROUGH = 4;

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

/** A ball taken out of the ground: its middle (`z` over the road's level) and its size. */
export interface Dig {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
}

/** How far past its edge a dig still blackens the ground, at the most. */
export const SCORCH = 1.75;

/** Take the digs out of a patch: what is in a hole is gone, what is near it is burnt. */
export function takeOut(p: Patch, x0: number, y0: number, digs: readonly Dig[]): void {
  const { n, height, whole, top, tall, under, deep, crust, shade, root } = p;
  for (const d of digs) {
    const far = d.r * SCORCH + 1;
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
        const black = Math.min(1, (SCORCH - 0.62 * ray - out) / 0.7);
        if (black <= 0) continue;
        if (tall[k]) {
          tall[k] = 0;
          top[k] = root;
        }
        // the edge of a hole is ragged, block by block
        const r = d.r + (dice(x, y, 3) - 0.5) * 2.2;
        const h = r > 0 && flat < r * r ? LEVEL + d.z - Math.sqrt(r * r - flat) : DEEP;
        const cut = h < height[k]!;
        if (cut) {
          height[k] = Math.max(1, Math.round(h));
          top[k] = height[k]! > whole[k]! - crust[k]! ? under[k]! : deep[k]!;
          shade[k] = shadeOf(x, y, height[k]!);
        }
        const roll = waves(x / 3.1, y / 3.1, 5) * 0.72 + dice(x, y, 5 + height[k]!) * 0.28;
        if (roll < black * (cut ? 0.42 : 0.66)) top[k] = roll < black * 0.4 ? M.char : M.ash;
        else if (!cut) shade[k] = shade[k]! * (1 - black * 0.7);
      }
  }
}

/** One square as it is drawn, and as it is asked about: every block of it, how high each column
 * stands without its grass, what its top is, and a small picture of it from far above. */
export interface SquareMade {
  readonly mesh: Mesh;
  readonly heights: Uint8Array;
  readonly tops: Uint8Array;
  readonly tile: Uint8Array;
}

/** Each material as light (linear), its root taken, so that eight bits do for the dark ones too. */
const paints = ((): Uint8Array => {
  const t = new Uint8Array(256 * 3);
  for (let m = 1; m <= MATERIALS; m++)
    linear(materialOf(m).color).forEach((c, i) => (t[m * 3 + i] = Math.round(Math.sqrt(c) * 255)));
  return t;
})();

const N = SQUARE + PAD * 2;
const patch = new Patch(N);

export function buildSquare(
  ground: Ground,
  a: number,
  b: number,
  digs: readonly Dig[],
): SquareMade {
  const [x0, y0] = [a * SQUARE - PAD, b * SQUARE - PAD];
  ground(x0, y0, patch);
  patch.whole.set(patch.height);
  const heights = new Uint8Array(SQUARE * SQUARE);
  const tops = new Uint8Array(SQUARE * SQUARE);
  // never mind the flowers
  for (let j = 0, o = 0; j < SQUARE; j++)
    for (let k = PAD + (j + PAD) * N, e = k + SQUARE; k < e; k++)
      tops[o++] = patch.tall[k] ? patch.root : patch.top[k]!;
  takeOut(patch, x0, y0, digs);
  for (let j = 0; j < SQUARE; j++) {
    const k = PAD + (j + PAD) * N;
    heights.set(patch.height.subarray(k, k + SQUARE), j * SQUARE);
  }
  const n = SQUARE / ROUGH;
  const tile = new Uint8Array(n * n * 4);
  for (let j = 0, o = 0; j < n; j++)
    for (let i = 0; i < n; i++, o += 4) {
      const k = i * ROUGH + 1 + (j * ROUGH + 1) * SQUARE;
      const at = PAD + i * ROUGH + 1 + (PAD + j * ROUGH + 1) * N;
      const m = patch.tall[at] ? tops[k]! : patch.top[at]!;
      for (let c = 0; c < 3; c++) tile[o + c] = paints[m * 3 + c]!;
      const high =
        heights[k]! + heights[k + 2]! + heights[k + SQUARE * 2]! + heights[k + SQUARE * 2 + 2]!;
      tile[o + 3] = Math.max(0, high / 4 - LEVEL) * 2;
    }
  return { mesh: meshPatch(patch, digs.length > 0), heights, tops, tile };
}

/** How high each column stands with what grows on it, and which tops are in a sheet by now. */
const full = new Uint8Array(N * N);
const done = new Uint8Array(N * N);

/** How dark the corner between two sides is, `c` being what stands across from it. */
const dark = (a: number, b: number, c: number): number => (a & b ? 3 : a + b + c);

/**
 * The faces of a patch without its rim. Seen from above it is flat ground at a few heights with
 * small things on it, so each height is one big sheet that goes on under whatever stands on it,
 * and the sides of every step. Those that look north are left out: the picture never shows them.
 */
export function meshPatch(p: Patch, holes: boolean): Mesh {
  const quads = new Fours((n) => new Uint32Array(n));
  const faces = new Fours((n) => new Uint8Array(n));
  const { height, tall, top, shade, whole, under, crust, deep, stem } = p;
  const last = PAD + SQUARE;
  let low = DEEP;
  let high = 0;
  for (let k = 0; k < full.length; k++) full[k] = height[k]! + tall[k]!;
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

  const sides = (dir: 0 | 1 | 3): void => {
    const next = dir === 0 ? 1 : dir === 1 ? -1 : -N;
    const run = dir === 3 ? 1 : N;
    for (let v = PAD; v < last; v++)
      for (let u = PAD; u < last; u++) {
        const k = dir === 3 ? u + v * N : v + u * N;
        const h = full[k]!;
        const z = full[k + next]!;
        // a single block's step to the side is not to be told from the sheet under it
        if (z >= h || (dir !== 3 && h - z === 1 && z === low)) continue;
        let long = 1;
        for (let e = k + run; u + long < last && full[e] === h && full[e + next] === z; e += run)
          long++;
        const up = h - z;
        const x = dir === 3 ? u : v;
        const y = dir === 3 ? v : u;
        // for the ones that look west, up comes before along
        const f = dir === 1 ? rect(x, y, z, up, long, dir) : rect(x, y, z, long, up, dir);
        for (let s = 0, c = k; s < long; s++, c += run)
          for (let l = 0; l < up; l++)
            step(
              dir === 1,
              f + (dir === 1 ? s * up + l : l * long + s) * 4,
              c,
              next,
              run,
              z + l,
              z,
              h,
            );
        u += long - 1;
      }
  };

  /** One face of a step's side: `c` its column, `l` how high it is, from `z` up to `h`. */
  const step = (
    west: boolean,
    o: number,
    c: number,
    next: number,
    run: number,
    l: number,
    z: number,
    h: number,
  ): void => {
    const F = faces.all;
    const grown = height[c]!;
    F[o] =
      l === h - 1 ? top[c]! : l >= grown ? stem : l >= whole[c]! - crust[c]! ? under[c]! : deep[c]!;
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
    F[o + 1] = west
      ? lb | (ub << 2) | (ln << 4) | (un << 6)
      : lb | (ln << 2) | (ub << 4) | (un << 6);
    F[o + 2] = (Math.max(6, 15 - (h - 1 - l)) << 4) | shadeOf(c % N, (c / N) | 0, l);
    F[o + 3] = west
      ? ed | (eu << 2) | (eb << 4) | (en << 6)
      : eb | (en << 2) | (ed << 4) | (eu << 6);
  };

  // ---- the tops, a sheet for each height, the highest first

  const sheets = (): void => {
    done.fill(0);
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
      if (h === low) {
        // a block more all round, under the small steps whose sides are left out
        ax = Math.max(PAD, ax - 1);
        ay = Math.max(PAD, ay - 1);
        bx = Math.min(last - 1, bx + 1);
        by = Math.min(last - 1, by + 1);
      }
      if (h === low || !lower(ax, ay, bx, by, h)) {
        sheet(ax, ay, bx - ax + 1, by - ay + 1, h);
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
          sheet(i, j, w, l, h);
        }
    }
  };

  const sheet = (x: number, y: number, w: number, l: number, h: number): void => {
    let o = rect(x, y, h - 1, w, l, 4);
    const F = faces.all;
    for (let j = y; j < y + l; j++)
      for (let i = x, k = x + j * N; i < x + w; i++, k++, o += 4) {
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
        F[o + 2] = ((holes ? skyOver(k, h) : 15) << 4) | shade[k]!;
        F[o + 3] =
          (W ? 2 : we < h ? 1 : 0) |
          ((E ? 2 : ea < h ? 1 : 0) << 2) |
          ((S ? 2 : so < h ? 1 : 0) << 4) |
          ((O ? 2 : no < h ? 1 : 0) << 6);
      }
  };

  // in the order `sidesOf` has them: east, tops, south, west
  sides(0);
  sheets();
  sides(3);
  sides(1);
  return {
    quads: quads.done,
    quadCount: quads.n / 4,
    faces: faces.done,
    faceCount: faces.n / 4,
    size: [SQUARE, SQUARE, high],
  };
}

/** Whether any column of a stretch is lower than `h`. */
function lower(ax: number, ay: number, bx: number, by: number, h: number): boolean {
  for (let j = ay; j <= by; j++)
    for (let k = ax + j * N, e = bx + j * N; k <= e; k++) if (full[k]! < h) return true;
  return false;
}

const ROUND = [1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1] as const;

/** How much of the sky the bottom of a hole sees, 0 to 15, by how steeply its sides go up. */
function skyOver(k: number, h: number): number {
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
