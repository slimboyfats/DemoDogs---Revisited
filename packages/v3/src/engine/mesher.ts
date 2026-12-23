import { ORDER } from './facing';
import { clear, leafy } from './materials';
import { Volume } from './volume';

/** What a face of the ground has in place of its edges when it is lit as the ground above it is: the
 * side of a step of one block, that is not to be seen. */
export const LEVEL_WITH = 255;

/**
 * Turns blocks into faces to draw. Faces that lie in one plane are joined into as few rectangles
 * as will do, whatever they are made of; what each block's face looks like goes into a list beside
 * them, one entry a face, which the shader looks up. So a car's flank is a handful of rectangles
 * and still shows every block, and a hole shot in it only needs that list and those rectangles again.
 *
 * A rectangle (four numbers): place (10 bits an axis), size and direction, where its faces start.
 * A face (four bytes): material; how dark its four corners are (2 bits each); how much sky it sees
 * (4 bits) and how much lighter or darker than its neighbours it is (4 bits); what its four edges
 * are (2 bits each: 0 goes on flat, 1 an outer edge, 2 an inner corner).
 */
export interface Mesh {
  /** Four numbers a rectangle, side by side (`ORDER`). The third counts faces from the mesh's own
   * first. */
  readonly quads: Uint32Array;
  readonly quadCount: number;
  /** Four bytes a face. */
  readonly faces: Uint8Array;
  readonly faceCount: number;
  readonly size: readonly [number, number, number];
  /** What of it one sees through, by itself: it is drawn over all the rest. */
  readonly glass?: Mesh;
}

/** For each direction: its normal's axis and sign, and the axes its rectangles run along (u × v = n). */
export const DIRS = [
  { axis: 0, sign: 1, u: 1, v: 2 },
  { axis: 0, sign: -1, u: 2, v: 1 },
  { axis: 1, sign: 1, u: 2, v: 0 },
  { axis: 1, sign: -1, u: 0, v: 2 },
  { axis: 2, sign: 1, u: 0, v: 1 },
  { axis: 2, sign: -1, u: 1, v: 0 },
] as const;

/** Numbers in fours that grow by doubling: much quicker than an array for the many a mesh has. */
export class Fours<T extends Uint32Array | Uint8Array> {
  n = 0;
  constructor(
    private readonly make: (n: number) => T,
    public all: T = make(4096),
  ) {}

  /** Make room for so many more fours, and give back where they begin. */
  room(fours: number): number {
    const at = this.n;
    this.n += fours * 4;
    if (this.n > this.all.length) {
      const more = this.make(Math.max(this.n, this.all.length * 2));
      more.set(this.all);
      this.all = more;
    }
    return at;
  }

  get done(): T {
    return this.all.slice(0, this.n) as T;
  }
}

/** How much lighter or darker than the next a block is, 0 to 15: patches of them, and each its own. */
const SHADES = ((): Uint8Array => {
  const t = new Uint8Array(1 << 12);
  const roll = (x: number, y: number, k: number): number => {
    let n = Math.imul(x + 71, 374761393) ^ Math.imul(y + 13, 668265263) ^ Math.imul(k, 2147483629);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++)
      t[x + y * 64] = Math.floor((roll(x, y, 5) * 0.75 + roll(x >> 2, y >> 2, 9) * 0.25) * 16);
  return t;
})();

export const shadeOf = (x: number, y: number, z: number): number =>
  SHADES[((x + z * 23) & 63) | (((y + z * 37) & 63) << 6)]!;

/** How far a leaf seems to stand out among those round it, 0 to 2: nothing does, but it is lit as if
 * it did, and a crown of a few smooth clumps looks like leaves all over. */
const outOf = (x: number, y: number, z: number): number => {
  const n = SHADES[((x * 7 + z * 31 + 11) & 63) | (((y * 5 + z * 19) & 63) << 6)]!;
  return n < 4 ? 0 : n < 11 ? 1 : 2;
};

export interface MeshOptions {
  /** Leave out the faces that look down, for what lies on the ground for good. */
  readonly floor?: boolean;
  /** Do without how much sky each face sees: for what is only looked at from far above. */
  readonly plain?: boolean;
}

/** How many hidden faces in a row a rectangle may run over to reach the next one that is seen. */
const OVER = 6;

/** Room for the blocks of one thing with a rim of nothing round it, and what is worked out of
 * them. It is used again for the next, as making it anew costs more than all the rest. */
let grid = new Uint8Array(0);
let need = new Uint8Array(0);
let sums = new Int32Array(0);
/** The cells with a face to be seen in each direction, in the order they lie in the grid. */
const lists = ORDER.map(() => ({ all: new Int32Array(4096), n: 0 }));
let sorted = new Int32Array(4096);
let layers = new Int32Array(64);

/** A volume's glass and all the rest of it, each by itself; null when it has none. */
function parted(vol: Volume): readonly [glass: Volume, rest: Volume] | null {
  const { cells, sx, sy, sz } = vol;
  let rest: Uint8Array | null = null;
  let glass: Uint8Array | null = null;
  for (let i = 0; i < cells.length; i++) {
    if (!clear(cells[i]!)) continue;
    rest ??= cells.slice();
    glass ??= new Uint8Array(cells.length);
    glass[i] = cells[i]!;
    rest[i] = 0;
  }
  return glass && rest && [new Volume(sx, sy, sz, glass), new Volume(sx, sy, sz, rest)];
}

export function meshVolume(vol: Volume, options: MeshOptions = {}): Mesh {
  const both = parted(vol);
  if (!both) return meshSolid(vol, options);
  const [glass, rest] = both;
  const mesh = meshSolid(rest, options);
  return { ...mesh, glass: meshSolid(glass, { ...options, plain: true }) };
}

function meshSolid(vol: Volume, { floor = true, plain = false }: MeshOptions): Mesh {
  const { cells, sx, sy } = vol;
  const layer = sx * sy;
  let top = vol.sz;
  while (top > 0 && !cells.subarray((top - 1) * layer, top * layer).some(filled)) top--;
  const X = sx + 2;
  const Y = sy + 2;
  const L = X * Y;
  const all = L * (top + 2);
  if (grid.length < all) {
    grid = new Uint8Array(all);
    need = new Uint8Array(all);
  } else {
    grid.fill(0, 0, all);
    need.fill(0, 0, all);
  }
  for (let z = 0; z < top; z++)
    for (let y = 0; y < sy; y++) {
      const from = (y + sy * z) * sx;
      grid.set(cells.subarray(from, from + sx), 1 + X * (y + 1) + L * (z + 1));
    }
  if (!plain) sumUp(X, Y, top + 2);

  // which faces are to be seen at all, one bit for each direction
  for (const l of lists) l.n = 0;
  const g = grid;
  for (let z = 1; z <= top; z++)
    for (let y = 1; y <= sy; y++) {
      let i = 1 + X * y + L * z;
      for (const end = i + sx; i < end; i++) {
        if (!g[i]) continue;
        const bits =
          (g[i + 1] ? 0 : 1) |
          (g[i - 1] ? 0 : 2) |
          (g[i + X] ? 0 : 4) |
          (g[i - X] ? 0 : 8) |
          (g[i + L] ? 0 : 16) |
          (g[i - L] || !floor ? 0 : 32);
        if (!bits) continue;
        need[i] = bits;
        for (let d = 0; d < 6; d++) if (bits & (1 << d)) add(lists[d]!, i);
      }
    }

  const quads = new Fours((n) => new Uint32Array(n));
  const faces = new Fours((n) => new Uint8Array(n));
  const stride = [1, X, L] as const;
  for (const dir of ORDER) {
    const list = lists[dir]!;
    if (!list.n) continue;
    const { axis, sign, u, v } = DIRS[dir];
    const bit = 1 << dir;
    const su = stride[u];
    const sv = stride[v];
    const out = stride[axis] * sign;
    const [ux, uy, uz] = UNIT[u];
    const [vx, vy, vz] = UNIT[v];
    // the layers from the outside in, so that what lies behind is not worked out in vain
    const l = byLayer(list, axis, sign, X, L, [sx, sy, top][axis]!);
    for (let k = 0; k < list.n; k++) {
      const i = l[k]!;
      if (!(need[i]! & bit)) continue;
      // as wide as it goes, over faces that something stands on too, but not to end on one
      let w = 1;
      for (let a = 1, at = i + su; ; a++, at += su)
        if (need[at]! & bit) w = a + 1;
        else if (!g[at + out] || a - w >= OVER) break;
      let h = 1;
      grow: for (let b = 1, at = i + sv; ; b++, at += sv) {
        let some = 0;
        for (let a = 0, c = at; a < w; a++, c += su)
          if (need[c]! & bit) some = 1;
          else if (!g[c + out]) break grow;
        if (some) h = b + 1;
        else if (b - h >= OVER) break;
      }
      const z = Math.floor(i / L);
      const y = Math.floor((i - z * L) / X);
      const x = i - z * L - y * X;
      const q = quads.room(1);
      const f = faces.room(w * h);
      quads.all[q] = ((x - 1) | ((y - 1) << 10) | ((z - 1) << 20)) >>> 0;
      quads.all[q + 1] = (w | (h << 10) | (dir << 20)) >>> 0;
      quads.all[q + 2] = f / 4;
      const F = faces.all;
      for (let b = 0, o = f; b < h; b++) {
        let cx = x + b * vx;
        let cy = y + b * vy;
        let cz = z + b * vz;
        for (let a = 0, c = i + b * sv; a < w; a++, c += su, o += 4) {
          need[c]! &= ~bit;
          const e = c + out;
          // the eight cells round it, one step out: what stands there darkens its corners
          let we = g[e - su] ? 1 : 0;
          let ea = g[e + su] ? 1 : 0;
          let so = g[e - sv] ? 1 : 0;
          let no = g[e + sv] ? 1 : 0;
          let sw = g[e - su - sv] ? 1 : 0;
          let se = g[e + su - sv] ? 1 : 0;
          let nw = g[e - su + sv] ? 1 : 0;
          let ne = g[e + su + sv] ? 1 : 0;
          F[o] = g[c] || g[e]!;
          let tone = shadeOf(cx, cy, cz);
          let drops = 0;
          if (!plain && leafy(F[o]!)) {
            const me = outOf(cx, cy, cz);
            tone = Math.min(15, Math.round(tone * 0.62 + me * 3));
            const by = (a: number, b: number): number =>
              outOf(cx + a * ux + b * vx, cy + a * uy + b * vy, cz + a * uz + b * vz);
            const [w1, e1, s1, n1] = [by(-1, 0), by(1, 0), by(0, -1), by(0, 1)];
            drops = (w1 < me ? 1 : 0) | (e1 < me ? 2 : 0) | (s1 < me ? 4 : 0) | (n1 < me ? 8 : 0);
            if (g[c - su] && w1 > me) we = 1;
            if (g[c + su] && e1 > me) ea = 1;
            if (g[c - sv] && s1 > me) so = 1;
            if (g[c + sv] && n1 > me) no = 1;
            if (g[c - su - sv] && by(-1, -1) > me) sw = 1;
            if (g[c + su - sv] && by(1, -1) > me) se = 1;
            if (g[c - su + sv] && by(-1, 1) > me) nw = 1;
            if (g[c + su + sv] && by(1, 1) > me) ne = 1;
          }
          if (we | ea | so | no | sw | se | nw | ne)
            F[o + 1] =
              (we & so ? 3 : we + so + sw) |
              ((ea & so ? 3 : ea + so + se) << 2) |
              ((we & no ? 3 : we + no + nw) << 4) |
              ((ea & no ? 3 : ea + no + ne) << 6);
          F[o + 2] = ((plain ? 15 : openness(cx, cy, cz, axis, sign, X, Y, top + 2)) << 4) | tone;
          // each side: 2 where a wall goes up from it, 1 where it is the edge of a drop
          F[o + 3] =
            (we ? 2 : g[c - su] ? drops & 1 : 1) |
            ((ea ? 2 : g[c + su] ? (drops >> 1) & 1 : 1) << 2) |
            ((so ? 2 : g[c - sv] ? (drops >> 2) & 1 : 1) << 4) |
            ((no ? 2 : g[c + sv] ? drops >> 3 : 1) << 6);
          cx += ux;
          cy += uy;
          cz += uz;
        }
      }
    }
  }
  return {
    quads: quads.done,
    quadCount: quads.n / 4,
    faces: faces.done,
    faceCount: faces.n / 4,
    size: [sx, sy, top],
  };
}

const filled = (c: number): boolean => c !== 0;
const UNIT = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
] as const;

function add(l: { all: Int32Array; n: number }, i: number): void {
  if (l.n === l.all.length) {
    const more = new Int32Array(l.n * 2);
    more.set(l.all);
    l.all = more;
  }
  l.all[l.n++] = i;
}

/** The cells of a list a layer at a time along an axis, the outermost first, else as they were. */
function byLayer(
  { all, n }: { readonly all: Int32Array; readonly n: number },
  axis: number,
  sign: number,
  X: number,
  L: number,
  deep: number,
): Int32Array {
  if (sorted.length < n) sorted = new Int32Array(n * 2);
  if (layers.length < deep + 2) layers = new Int32Array(deep + 64);
  layers.fill(0, 0, deep + 2);
  const at = (i: number): number => {
    const k = axis === 2 ? Math.floor(i / L) : axis === 1 ? Math.floor((i % L) / X) : (i % L) % X;
    return sign > 0 ? deep - k : k - 1;
  };
  for (let k = 0; k < n; k++) layers[at(all[k]!) + 1]!++;
  for (let k = 0; k < deep; k++) layers[k + 1]! += layers[k]!;
  for (let k = 0; k < n; k++) sorted[layers[at(all[k]!)]!++] = all[k]!;
  return sorted;
}

/** For each corner of the grid's cells how many blocks lie before it on all three axes: so how many
 * there are in any box is eight look-ups. */
function sumUp(X: number, Y: number, Z: number): void {
  const L = X * Y;
  if (sums.length < L * Z) sums = new Int32Array(L * Z);
  const s = sums;
  const g = grid;
  s.fill(0, 0, L);
  // the grid's first cells along each axis are the empty rim, so they stand for the zeros
  for (let z = 1; z < Z; z++) {
    const from = z * L;
    s.fill(0, from, from + X);
    for (let y = 1; y < Y; y++) {
      let i = from + y * X;
      let row = 0;
      s[i] = 0;
      for (const end = i + X; ++i < end;) {
        if (g[i]) row++;
        s[i] = row + s[i - X]! + s[i - L]! - s[i - L - X]!;
      }
    }
  }
}

/** How many blocks there are from one cell of the grid to another, both taken in. */
function count(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  X: number,
  Y: number,
  Z: number,
): number {
  const L = X * Y;
  const a = x0 > 1 ? x0 - 1 : 0;
  const b = (y0 > 1 ? y0 - 1 : 0) * X;
  const c = (z0 > 1 ? z0 - 1 : 0) * L;
  const d = x1 < X ? x1 : X - 1;
  const e = (y1 < Y ? y1 : Y - 1) * X;
  const f = (z1 < Z ? z1 : Z - 1) * L;
  if (d <= a || e <= b || f <= c) return 0;
  const s = sums;
  return (
    s[d + e + f]! -
    s[a + e + f]! -
    s[d + b + f]! -
    s[d + e + c]! +
    s[a + b + f]! +
    s[a + e + c]! +
    s[d + b + c]! -
    s[a + b + c]!
  );
}

/** How much of the sky a face sees past the rest of its own thing, 0 to 15: what stands right in
 * front of it takes most away, what stands round there further off some. */
function openness(
  x: number,
  y: number,
  z: number,
  axis: number,
  sign: number,
  X: number,
  Y: number,
  Z: number,
): number {
  const near = before(x, y, z, axis, sign, 3, 2, X, Y, Z) / 75;
  const far = before(x, y, z, axis, sign, 10, 7, X, Y, Z) / 2250;
  return Math.round(Math.max(0, 1 - near * 0.5 - far * 0.62) * 15);
}

/** How many blocks there are in a box in front of a face, so deep and so far to the sides. */
function before(
  x: number,
  y: number,
  z: number,
  axis: number,
  sign: number,
  deep: number,
  side: number,
  X: number,
  Y: number,
  Z: number,
): number {
  const lo = sign > 0 ? 1 : -deep;
  const hi = sign > 0 ? deep : -1;
  return axis === 0
    ? count(x + lo, y - side, z - side, x + hi, y + side, z + side, X, Y, Z)
    : axis === 1
      ? count(x - side, y + lo, z - side, x + side, y + hi, z + side, X, Y, Z)
      : count(x - side, y - side, z + lo, x + side, y + side, z + hi, X, Y, Z);
}
