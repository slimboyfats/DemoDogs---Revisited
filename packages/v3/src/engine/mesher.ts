import { ORDER } from './facing';
import { clear, leafy } from './materials';
import { opens, sumUp } from './openness';
import type { Volume } from './volume';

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
const JUTS = SHADES.map((n) => (n < 4 ? 0 : n < 11 ? 1 : 2));
const outOf = (x: number, y: number, z: number): number =>
  JUTS[((x * 7 + z * 31 + 11) & 63) | (((y * 5 + z * 19) & 63) << 6)]!;

export interface MeshOptions {
  /** Leave out the faces that look down, for what lies on the ground for good. */
  readonly floor?: boolean;
  /** Do without how much sky each face sees: for what is only looked at from far above. */
  readonly plain?: boolean;
}

/** How many hidden faces in a row a rectangle may run over to reach the next one that is seen. */
const OVER = 6;

/** Room for the blocks of one thing with a rim of nothing round it. All of this is used again for the
 * next, as making it anew costs more than all the rest. */
let grid = new Uint8Array(0);
/** For each of them a bit for every side of it that is still to be drawn, and `HERE` for being there. */
let need = new Uint8Array(0);
const HERE = 64;
/** The rows of blocks along x in there, one after another with the rim's: in which cells the first and
 * the last block of each are (0: it has none), and how many are missing in between. */
let rows = new Int32Array(0);
const ROW = 3;
/** The faces to be seen in each direction, in the order they lie in the grid: which block's, how far
 * along the direction's axis that is, and how many there are at each step along it. */
const lists = DIRS.map(() => ({
  all: new Int32Array(4096),
  at: new Uint16Array(4096),
  n: 0,
  steps: new Int32Array(1026),
}));
type List = (typeof lists)[number];
let sorted = new Int32Array(4096);
const quads = new Fours((n) => new Uint32Array(n));
const faces = new Fours((n) => new Uint8Array(n));
/** How much sky each face of a row sees. */
const open = new Uint8Array(1024);

export function meshVolume(vol: Volume, { floor = true, plain = false }: MeshOptions = {}): Mesh {
  if (!lay(vol, null)) return meshed(vol, floor, plain);
  lay(vol, true);
  const glass = meshed(vol, floor, true);
  lay(vol, false);
  return { ...meshed(vol, floor, plain), glass };
}

/** Lay a thing's blocks into the grid: its glass, or all but that, or (null) all there is. That stops
 * at the first pane, and says so: glass is a mesh by itself. */
function lay({ cells, sx, sy, sz }: Volume, glass: boolean | null): boolean {
  const X = sx + 2;
  const L = X * (sy + 2);
  const all = L * (sz + 2);
  if (grid.length < all) {
    grid = new Uint8Array(all);
    need = new Uint8Array(all);
  } else {
    grid.fill(0, 0, all);
    need.fill(0, 0, all);
  }
  const Y = sy + 2;
  if (rows.length < Y * (sz + 2) * ROW) rows = new Int32Array(Y * (sz + 2) * ROW);
  rows.fill(0, 0, Y * (sz + 2) * ROW);
  for (let z = 1, k = 0; z <= sz; z++)
    for (let y = 1, r = (z * Y + 1) * ROW; y <= sy; y++, r += ROW) {
      let i = 1 + X * y + L * z;
      let first = 0;
      let last = 0;
      let some = 0;
      for (const end = i + sx; i < end; i++, k++) {
        const m = cells[k]!;
        if (!m) continue;
        if (clear(m) !== (glass ?? false)) {
          if (glass === null) return true;
          continue;
        }
        grid[i] = m;
        if (!some++) first = i;
        last = i;
      }
      if (!some) continue;
      rows[r] = first;
      rows[r + 1] = last;
      rows[r + 2] = last - first + 1 - some;
    }
  return false;
}

/** The blocks in the grid, turned into faces. */
function meshed({ sx, sy, sz }: Volume, floor: boolean, plain: boolean): Mesh {
  const X = sx + 2;
  const Y = sy + 2;
  const L = X * Y;
  const g = grid;
  const n = need;

  // which faces are to be seen at all
  let top = 0;
  for (const l of lists) l.n = 0;
  for (let z = 1; z <= sz; z++)
    for (let y = 1, r = (z * Y + 1) * ROW; y <= sy; y++, r += ROW) {
      const last = rows[r + 1]!;
      if (!last) continue;
      top = z;
      const before = X * y + L * z;
      // what most of a big thing is, blocks with others all round them, is passed over
      let [from, to] = [0, -1];
      const by = r - ROW;
      const on = r + ROW;
      const under = r - Y * ROW;
      const over = r + Y * ROW;
      if (!(rows[r + 2]! | rows[by + 2]! | rows[on + 2]! | rows[under + 2]! | rows[over + 2]!)) {
        from = Math.max(
          rows[r]! + 1,
          rows[by]! + X,
          rows[on]! - X,
          rows[under]! + L,
          rows[over]! - L,
        );
        to = Math.min(
          last - 1,
          rows[by + 1]! + X,
          rows[on + 1]! - X,
          rows[under + 1]! + L,
          rows[over + 1]! - L,
        );
      }
      for (let i = rows[r]!; i <= last; i++) {
        if (i === from && to > from) {
          n.fill(HERE, from, to + 1);
          i = to;
          continue;
        }
        if (!g[i]) continue;
        let bits =
          (g[i + 1] ? 0 : 1) |
          (g[i - 1] ? 0 : 2) |
          (g[i + X] ? 0 : 4) |
          (g[i - X] ? 0 : 8) |
          (g[i + L] ? 0 : 16) |
          (g[i - L] || !floor ? 0 : 32);
        n[i] = bits | HERE;
        for (let d = 0; bits; d++, bits >>= 1)
          if (bits & 1) add(lists[d]!, i, d < 2 ? i - before : d < 4 ? y : z);
      }
    }
  if (!plain) sumUp(n, X, Y, top + 2);

  quads.n = 0;
  faces.n = 0;
  const stride = [1, X, L] as const;
  for (const dir of ORDER) {
    const list = lists[dir]!;
    if (!list.n) continue;
    const { axis, sign, u, v } = DIRS[dir];
    const bit = 1 << dir;
    const su = stride[u];
    const sv = stride[v];
    const out = stride[axis] * sign;
    // the layers from the outside in, so that what lies behind is not worked out in vain
    const order = outsideIn(list, sign, [sx, sy, top][axis]!);
    for (let k = 0; k < list.n; k++) {
      const i = order[k]!;
      if (!(n[i]! & bit)) continue;
      // as wide as it goes, over faces that something stands on too, but not to end on one
      let w = 1;
      for (let a = 1, at = i + su; ; a++, at += su)
        if (n[at]! & bit) w = a + 1;
        else if (!g[at + out] || a - w >= OVER) break;
      let h = 1;
      grow: for (let b = 1, at = i + sv; ; b++, at += sv) {
        let some = 0;
        for (let a = 0, c = at; a < w; a++, c += su)
          if (n[c]! & bit) some = 1;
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
      quads.all[q + 3] = 0;
      const [ux, uy, uz] = UNIT[u];
      const [vx, vy, vz] = UNIT[v];
      const F = faces.all;
      for (let b = 0, o = f; b < h; b++) {
        let cx = x + b * vx;
        let cy = y + b * vy;
        let cz = z + b * vz;
        if (plain) open.fill(15, 0, w);
        else {
          const at = [cx, cy, cz] as const;
          opens(open, w, [axis, u, v], sign, [at[axis], at[u], at[v]]);
        }
        for (let a = 0, c = i + b * sv; a < w; a++, c += su, o += 4) {
          n[c]! &= ~bit;
          const e = c + out;
          const m = g[c] || g[e]!;
          // the eight cells round it, one step out: what stands there darkens its corners
          let stands =
            (n[e - su]! >> 6) |
            ((n[e + su]! >> 6) << 1) |
            ((n[e - sv]! >> 6) << 2) |
            ((n[e + sv]! >> 6) << 3) |
            ((n[e - su - sv]! >> 6) << 4) |
            ((n[e + su - sv]! >> 6) << 5) |
            ((n[e - su + sv]! >> 6) << 6) |
            ((n[e + su + sv]! >> 6) << 7);
          // and on which of its sides it goes on flat
          let flat =
            (n[c - su]! >> 6) |
            ((n[c + su]! >> 6) << 1) |
            ((n[c - sv]! >> 6) << 2) |
            ((n[c + sv]! >> 6) << 3);
          let tone = shadeOf(cx, cy, cz);
          if (!plain && leafy(m)) {
            const me = outOf(cx, cy, cz);
            tone = Math.min(15, Math.round(tone * 0.62 + me * 3));
            const west = outOf(cx - ux, cy - uy, cz - uz);
            const east = outOf(cx + ux, cy + uy, cz + uz);
            const south = outOf(cx - vx, cy - vy, cz - vz);
            const north = outOf(cx + vx, cy + vy, cz + vz);
            if (flat & 1 && west > me) stands |= 1;
            if (flat & 2 && east > me) stands |= 2;
            if (flat & 4 && south > me) stands |= 4;
            if (flat & 8 && north > me) stands |= 8;
            const by = (a: number, b: number): number =>
              outOf(cx + a * ux + b * vx, cy + a * uy + b * vy, cz + a * uz + b * vz);
            if (g[c - su - sv] && by(-1, -1) > me) stands |= 16;
            if (g[c + su - sv] && by(1, -1) > me) stands |= 32;
            if (g[c - su + sv] && by(-1, 1) > me) stands |= 64;
            if (g[c + su + sv] && by(1, 1) > me) stands |= 128;
            if (west < me) flat &= ~1;
            if (east < me) flat &= ~2;
            if (south < me) flat &= ~4;
            if (north < me) flat &= ~8;
          }
          F[o] = m;
          F[o + 1] = CORNERS[stands]!;
          F[o + 2] = (open[a]! << 4) | tone;
          F[o + 3] = EDGES[(stands & 15) | (flat << 4)]!;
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

const UNIT = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
] as const;

/** How dark the four corners of a face are by what stands round it one step out, a bit for each of
 * those: west, east, south, north, then the corners between them. */
const CORNERS = Uint8Array.from({ length: 256 }, (_, k) => {
  const bit = (n: number): number => (k >> n) & 1;
  const dark = (a: number, b: number, c: number): number =>
    bit(a) & bit(b) ? 3 : bit(a) + bit(b) + bit(c);
  return dark(0, 2, 4) | (dark(1, 2, 5) << 2) | (dark(0, 3, 6) << 4) | (dark(1, 3, 7) << 6);
});

/** What the four edges of a face are: 2 where a wall goes up from it (the first four bits, as above),
 * else 0 where it goes on flat (the next four), else 1, the edge of a drop. */
const EDGES = Uint8Array.from({ length: 256 }, (_, k) =>
  [0, 1, 2, 3].reduce(
    (all, n) => all | (((k >> n) & 1 ? 2 : (k >> (n + 4)) & 1 ? 0 : 1) << (n * 2)),
    0,
  ),
);

function add(l: List, i: number, at: number): void {
  if (l.n === l.all.length) {
    const all = new Int32Array(l.n * 2);
    all.set(l.all);
    l.all = all;
    const ats = new Uint16Array(l.n * 2);
    ats.set(l.at);
    l.at = ats;
  }
  l.all[l.n] = i;
  l.at[l.n++] = at;
  l.steps[at]!++;
}

/** The blocks of a list a layer at a time along its axis, the outermost first, else as they were. */
function outsideIn({ all, at, n, steps }: List, sign: number, deep: number): Int32Array {
  if (sorted.length < n) sorted = new Int32Array(n * 2);
  for (let k = 0, sum = 0; k < deep; k++) {
    const layer = sign > 0 ? deep - k : k + 1;
    const some = steps[layer]!;
    steps[layer] = sum;
    sum += some;
  }
  for (let k = 0; k < n; k++) sorted[steps[at[k]!]!++] = all[k]!;
  steps.fill(0, 0, deep + 1);
  return sorted;
}
