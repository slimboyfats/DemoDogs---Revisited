import { ORDER } from './facing';
import { M, clear, leafy } from './materials';
import { empties as noSums, opens, sumUp } from './openness';
import { spent } from './spent';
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
  /** Its faces are a picture, as those are of what is only ever seen from afar (engine/prints.ts). */
  readonly printed?: true;
}

/** Set in the second number of a rectangle that has four faces for each of its blocks, two by two: those of
 * the blocks half as big that are there (`meshFiner`). */
export const FINER = 1 << 23;
/** Which way a rectangle looks, by its second number. */
export const wayOf = (shape: number): number => (shape >>> 20) & 7;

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
      spent(this.all);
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

/*
 * How all this is written: a big thing has a million cells and more, but a builder makes only two
 * hundred things, so it is done before a browser has found out how to go about one long function.
 * It makes a loop that goes on for long quick by itself, and throws that away where the loop ends
 * and it comes to what it has never seen: with loop after loop in one function that is all it did,
 * for every thing anew. So whatever goes over many cells is a small function here, called row by
 * row, with nothing left to do after its loop. Such a one is made quick once and for good.
 */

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

/** Give back all this room, which is as much as the biggest thing took: after a grandstand that is
 * ten times what a crate needs. The next thing makes as much as it takes. */
export function empties(): void {
  spent(grid, need, rows, sorted, quads.all, faces.all, ...lists.flatMap((l) => [l.all, l.at]));
  grid = new Uint8Array(0);
  need = new Uint8Array(0);
  rows = new Int32Array(0);
  sorted = new Int32Array(4096);
  for (const l of lists) {
    l.all = new Int32Array(4096);
    l.at = new Uint16Array(4096);
  }
  quads.all = new Uint32Array(4096);
  faces.all = new Uint8Array(4096);
  noSums();
}

export function meshVolume(vol: Volume, { floor = true, plain = false }: MeshOptions = {}): Mesh {
  if (!lay(vol, null)) return meshed(vol, floor, plain);
  lay(vol, true);
  const glass = meshed(vol, floor, true);
  lay(vol, false);
  return { ...meshed(vol, floor, plain), glass };
}

/** Lay a thing's blocks into the grid: its glass, or all but that, or (null) all there is. Whether there
 * is any glass in that: it is a mesh by itself. */
function lay({ cells, sx, sy, sz }: Volume, glass: boolean | null): boolean {
  const X = sx + 2;
  const Y = sy + 2;
  const L = X * Y;
  const all = L * (sz + 2);
  if (grid.length < all) {
    spent(grid, need);
    grid = new Uint8Array(all);
    need = new Uint8Array(all);
  } else {
    grid.fill(0, 0, all);
    need.fill(0, 0, all);
  }
  const many = Y * (sz + 2) * ROW;
  if (rows.length < many) {
    spent(rows);
    rows = new Int32Array(many);
  } else rows.fill(0, 0, many);
  let some = false;
  for (let z = 1, k = 0; z <= sz; z++, k += sx * sy)
    if (layLayer(cells, k, sx, sy, 1 + X + L * z, (z * Y + 1) * ROW, glass)) some = true;
  return some;
}

/** From cell `k` on into the grid from `i` on, and into the rows from `r` on. */
function layLayer(
  cells: Uint8Array,
  k: number,
  sx: number,
  sy: number,
  i: number,
  r: number,
  glass: boolean | null,
): boolean {
  let clears = false;
  for (let y = 0; y < sy; y++)
    if (layRow(cells, k + y * sx, sx, i + y * (sx + 2), r + y * ROW, glass)) clears = true;
  return clears;
}

function layRow(
  cells: Uint8Array,
  k: number,
  sx: number,
  i: number,
  r: number,
  glass: boolean | null,
): boolean {
  const g = grid;
  let first = 0;
  let last = 0;
  let some = 0;
  let clears = false;
  for (const end = i + sx; i < end; i++, k++) {
    const m = cells[k]!;
    if (m === 0) continue;
    if (glass === null) clears ||= clear(m);
    else if (clear(m) !== glass) continue;
    g[i] = m;
    if (some === 0) first = i;
    some++;
    last = i;
  }
  rows[r] = first;
  rows[r + 1] = last;
  rows[r + 2] = some === 0 ? 0 : last - first + 1 - some;
  return clears;
}

/**
 * A thing as it is from afar: with bigger blocks, `half` of `vol`, each of which is eight of its own; and on
 * each of their faces the four of its own that one sees there. So it takes no more corners than the one,
 * and letters, window bars and all that is dark in a corner are as fine as on the other.
 */
export function meshFiner(vol: Volume, half: Volume): Mesh {
  let glass: Mesh | null = null;
  if (lay(half, null)) {
    lay(half, true);
    glass = meshed(half, true, true);
    lay(half, false);
  }
  const mesh = meshed(half, true, false);
  lay(vol, false);
  const { quads: Q } = mesh;
  const out = new Uint8Array(mesh.faceCount * 16);
  for (let q = 0; q < Q.length; q += 4) {
    finer(vol, Q[q]!, Q[q + 1]!, mesh.faces, Q[q + 2]! * 4, out, glass !== null);
    Q[q + 1]! |= FINER;
    Q[q + 2]! *= 4;
  }
  spent(mesh.faces);
  const fine = { ...mesh, faces: out, faceCount: mesh.faceCount * 4 };
  return glass ? { ...fine, glass } : fine;
}

/** The faces of a rectangle of bigger blocks, four for each of its own, which `big` has from `f` on.
 * `clears`: one can see through some of it. */
function finer(
  vol: Volume,
  place: number,
  shape: number,
  big: Uint8Array,
  f: number,
  out: Uint8Array,
  clears: boolean,
): void {
  const w = shape & 1023;
  const h = (shape >> 10) & 1023;
  towards(wayOf(shape), vol.sx + 2, (vol.sx + 2) * (vol.sy + 2));
  const { axis, sign, u, v } = way;
  const at: [number, number, number] = [
    (place & 1023) * 2 + 1,
    ((place >> 10) & 1023) * 2 + 1,
    ((place >> 20) & 1023) * 2 + 1,
  ];
  if (sign > 0) at[axis]!++;
  const [au, av] = [at[u]!, at[v]!];
  for (let b = 0, o = f * 4; b < h * 2; b++) {
    at[v] = av + b;
    const row = f + (b >> 1) * w * 4;
    for (let a = 0; a < w * 2; a++, o += 4) {
      at[u] = au + a;
      const k = row + (a >> 1) * 4;
      const look = lookAt(vol, at[0], at[1], at[2], big[k]!, big[k + 2]!, clears);
      out[o] = look & 255;
      out[o + 1] = (look >> 8) & 255;
      out[o + 2] = (look >> 16) & 255;
      // it ends where the bigger ones do
      out[o + 3] = big[k + 3]! & ((a & 1 ? 0x0c : 0x03) | (b & 1 ? 0xc0 : 0x30));
    }
  }
}

/** How far behind glass one looks for something, and how much lower that is for each step in from the side;
 * and what one sees who looks right through it, out at the other side or down on the ground: glass. */
const BEHIND = { steps: 110, down: 0.42 } as const;
const THROUGH = M.glassHi;

/** What one sees of a thing on a face of its bigger blocks, whose first own block there, with the rim, is at
 * a place: what stands out before it, or else the first that is there, or what `big` is made of, in the
 * light `sky` tells of. Material, corners, and sky and tone, as in the list of faces. */
function lookAt(
  vol: Volume,
  x: number,
  y: number,
  z: number,
  big: number,
  sky: number,
  clears: boolean,
): number {
  const { axis, sign, X, L, out } = way;
  const g = grid;
  const i = x + y * X + z * L;
  const before = axisOf(axis, x, y, z) + sign;
  const last = axis === 0 ? vol.sx : axis === 1 ? vol.sy : vol.sz;
  const dx = axis === 0 ? sign : 0;
  const dy = axis === 1 ? sign : 0;
  const dz = axis === 2 ? sign : 0;
  if (before > 0 && before <= last && g[i + out]) return own(i + out, x + dx, y + dy, z + dz, sky);
  if (g[i]) return own(i, x, y, z, sky);
  if (g[i - out]) return own(i - out, x - dx, y - dy, z - dz, sky);
  let m = 0;
  for (let k = 0; k < 2 && m === 0; k++)
    m = vol.get(x - 1 - dx * k, y - 1 - dy * k, z - 1 - dz * k);
  // a bar between panes is thin, and so it has to look on a bigger block
  if (m === M.pane || (m === 0 && clears)) return behind(vol, x, y, z, dx, dy, dz);
  // (water is as good as its own colour)
  return (m || big) | (sky << 16);
}

/** All of the sky, and nothing dark about it. */
const OPEN = 15 << 20;

/** What there is behind a pane at a place, for one who looks down a little. */
function behind(
  { sx, sy, sz }: Volume,
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  dz: number,
): number {
  const { X, L } = way;
  const g = grid;
  for (let k = 1; k < BEHIND.steps; k++) {
    const a = x - dx * k;
    const b = y - dy * k;
    const c = dz ? z - dz * k : Math.round(z - k * BEHIND.down);
    // (out at the other side, or down on the ground)
    const out = a < 1 || a > sx || b < 1 || b > sy || c > sz || c < 1;
    const m = out ? THROUGH : g[a + b * X + c * L]!;
    if (m) return m | (Math.max(6, 13 - (k >> 3)) << 20) | (shadeOf(a, b, c) << 16);
  }
  return THROUGH | OPEN | (shadeOf(x, y, z) << 16);
}

/** How a block at a place, `c` in the grid, looks from the side that is being drawn. */
function own(c: number, x: number, y: number, z: number, sky: number): number {
  const { su, sv, out } = way;
  const g = grid;
  const e = c + out;
  let round =
    (g[e - su] ? 1 : 0) |
    (g[e + su] ? 2 : 0) |
    (g[e - sv] ? 4 : 0) |
    (g[e + sv] ? 8 : 0) |
    (g[e - su - sv] ? 16 : 0) |
    (g[e + su - sv] ? 32 : 0) |
    (g[e - su + sv] ? 64 : 0) |
    (g[e + su + sv] ? 128 : 0);
  const m = grid[c]!;
  let tone = shadeOf(x, y, z);
  if (leafy(m)) {
    const flat =
      (g[c - su] ? 1 : 0) | (g[c + su] ? 2 : 0) | (g[c - sv] ? 4 : 0) | (g[c + sv] ? 8 : 0);
    const l = asLeaf(c, round, flat, tone, x, y, z);
    round = l & 255;
    tone = l >> 12;
  }
  return m | (CORNERS[round]! << 8) | (((sky & 0xf0) | tone) << 16);
}

/** The blocks in the grid, turned into faces. */
function meshed({ sx, sy, sz }: Volume, floor: boolean, plain: boolean): Mesh {
  const X = sx + 2;
  const Y = sy + 2;
  for (let d = 0; d < 6; d++) lists[d]!.n = 0;
  let top = 0;
  for (let z = 1; z <= sz; z++) if (findLayer(z, X, Y, floor)) top = z;
  if (!plain) sumUp(need, X, Y, top + 2);
  quads.n = 0;
  faces.n = 0;
  const size = [sx, sy, top] as const;
  for (let k = 0; k < 6; k++) cover(ORDER[k]!, X, X * Y, size, plain);
  return {
    quads: quads.done,
    quadCount: quads.n / 4,
    faces: faces.done,
    faceCount: faces.n / 4,
    size,
  };
}

/** Find out which faces of a layer are to be seen at all, and whether there is anything in it. */
function findLayer(z: number, X: number, Y: number, floor: boolean): boolean {
  let some = false;
  for (let y = 1, r = (z * Y + 1) * ROW; y < Y - 1; y++, r += ROW)
    if (rows[r + 1] !== 0) {
      findRow(y, z, X, Y, r, floor);
      some = true;
    }
  return some;
}

function findRow(y: number, z: number, X: number, Y: number, r: number, floor: boolean): void {
  const l = rows;
  const L = X * Y;
  const first = l[r]!;
  const last = l[r + 1]!;
  const before = X * y + L * z;
  const by = r - ROW;
  const on = r + ROW;
  const under = r - Y * ROW;
  const over = r + Y * ROW;
  if ((l[r + 2]! | l[by + 2]! | l[on + 2]! | l[under + 2]! | l[over + 2]!) === 0) {
    // what most of a big thing is, blocks with others all round them, is passed over
    const from = Math.max(first + 1, l[by]! + X, l[on]! - X, l[under]! + L, l[over]! - L);
    const to = Math.min(
      last - 1,
      l[by + 1]! + X,
      l[on + 1]! - X,
      l[under + 1]! + L,
      l[over + 1]! - L,
    );
    if (to > from) {
      find(first, from - 1, before, y, z, X, L, floor);
      need.fill(HERE, from, to + 1);
      find(to + 1, last, before, y, z, X, L, floor);
      return;
    }
  }
  find(first, last, before, y, z, X, L, floor);
}

/** The same for the blocks of a row from one cell to another. */
function find(
  from: number,
  to: number,
  before: number,
  y: number,
  z: number,
  X: number,
  L: number,
  floor: boolean,
): void {
  const g = grid;
  const n = need;
  for (let i = from; i <= to; i++) {
    if (g[i] === 0) continue;
    const bits =
      (g[i + 1] === 0 ? 1 : 0) |
      (g[i - 1] === 0 ? 2 : 0) |
      (g[i + X] === 0 ? 4 : 0) |
      (g[i - X] === 0 ? 8 : 0) |
      (g[i + L] === 0 ? 16 : 0) |
      (floor && g[i - L] === 0 ? 32 : 0);
    n[i] = bits | HERE;
    if (bits !== 0) addAll(bits, i, i - before, y, z);
  }
}

function addAll(bits: number, i: number, x: number, y: number, z: number): void {
  if (bits & 1) add(lists[0]!, i, x);
  if (bits & 2) add(lists[1]!, i, x);
  if (bits & 4) add(lists[2]!, i, y);
  if (bits & 8) add(lists[3]!, i, y);
  if (bits & 16) add(lists[4]!, i, z);
  if (bits & 32) add(lists[5]!, i, z);
}

function add(l: List, i: number, at: number): void {
  if (l.n === l.all.length) {
    const all = new Int32Array(l.n * 2);
    all.set(l.all);
    const ats = new Uint16Array(l.n * 2);
    ats.set(l.at);
    spent(l.all, l.at);
    l.all = all;
    l.at = ats;
  }
  l.all[l.n] = i;
  l.at[l.n++] = at;
  l.steps[at]!++;
}

/** What goes for all faces of the direction that is being drawn: its number, its axis and which way it
 * looks along that, and along which axes its rectangles run; how far apart in the grid two cells are
 * that lie side by side along those, and how far off what lies before a face is. */
const way = {
  dir: 0,
  axis: 0,
  sign: 0,
  u: 0,
  v: 0,
  su: 0,
  sv: 0,
  out: 0,
  X: 0,
  L: 0,
  plain: false,
};

function towards(dir: number, X: number, L: number): void {
  const { axis, sign, u, v } = DIRS[dir]!;
  const apart = [1, X, L] as const;
  way.dir = dir;
  way.axis = axis;
  way.sign = sign;
  way.u = u;
  way.v = v;
  way.su = apart[u];
  way.sv = apart[v];
  way.out = apart[axis] * sign;
  way.X = X;
  way.L = L;
}

/** All that is to be seen of a thing from one side, in as few rectangles as will do. */
function cover(dir: number, X: number, L: number, size: Mesh['size'], plain: boolean): void {
  const list = lists[dir]!;
  if (list.n === 0) return;
  towards(dir, X, L);
  way.plain = plain;
  // the layers from the outside in, so that what lies behind is not worked out in vain
  if (sorted.length < list.n) {
    spent(sorted);
    sorted = new Int32Array(list.n * 2);
  }
  outsideIn(list, way.sign, size[way.axis]!);
  coverAll(sorted, list.n, need, 1 << dir);
}

function coverAll(order: Int32Array, many: number, n: Uint8Array, bit: number): void {
  for (let k = 0; k < many; k++) if ((n[order[k]!]! & bit) !== 0) rectangle(order[k]!, bit);
}

const axisOf = (axis: number, x: number, y: number, z: number): number =>
  axis === 0 ? x : axis === 1 ? y : z;

/** One rectangle, with its corner at a block whose face is still to be drawn. */
function rectangle(i: number, bit: number): void {
  const { dir, axis, sign, u, v, sv, X, L, plain } = way;
  const w = wide(i, bit);
  const h = high(i, w, bit);
  const z = (i / L) | 0;
  const y = ((i - z * L) / X) | 0;
  const x = i - z * L - y * X;
  const f = faces.room(w * h);
  const q = quads.room(1);
  const Q = quads.all;
  Q[q] = ((x - 1) | ((y - 1) << 10) | ((z - 1) << 20)) >>> 0;
  Q[q + 1] = w | (h << 10) | (dir << 20);
  Q[q + 2] = f / 4;
  Q[q + 3] = 0;
  const deep = axisOf(axis, x, y, z);
  const along = axisOf(u, x, y, z);
  const across = axisOf(v, x, y, z);
  if (plain) open.fill(15, 0, w);
  for (let b = 0; b < h; b++) {
    if (!plain) opens(open, w, axis, u, v, sign, deep, along, across + b);
    faceRow(
      i + b * sv,
      f + b * w * 4,
      w,
      bit,
      v === 0 ? x + b : x,
      v === 1 ? y + b : y,
      v === 2 ? z + b : z,
    );
  }
}

/** How wide it goes: over faces that something stands on too, but not to end on one. */
function wide(i: number, bit: number): number {
  const { su, out } = way;
  const n = need;
  const g = grid;
  let w = 1;
  for (let a = 1, at = i + su; ; a++, at += su)
    if ((n[at]! & bit) !== 0) w = a + 1;
    else if (g[at + out] === 0 || a - w >= OVER) return w;
}

/** And how high, being so wide. */
function high(i: number, w: number, bit: number): number {
  const { su, sv, out } = way;
  let h = 1;
  for (let b = 1, at = i + sv; ; b++, at += sv) {
    const some = goesOn(at, w, su, out, bit);
    if (some > 0) h = b + 1;
    else if (some < 0 || b - h >= OVER) return h;
  }
}

/** Whether a rectangle may go on over a row of so many faces: -1 not, 1 there is one among them that
 * is still to be drawn. */
function goesOn(at: number, w: number, su: number, out: number, bit: number): number {
  const n = need;
  const g = grid;
  let some = 0;
  for (let a = 0; a < w; a++, at += su)
    if ((n[at]! & bit) !== 0) some = 1;
    else if (g[at + out] === 0) return -1;
  return some;
}

/** What the faces of one row of a rectangle look like: `w` of them from cell `c` on, which is at
 * (x, y, z) in the grid, into the list from `o` on. */
function faceRow(
  c: number,
  o: number,
  w: number,
  bit: number,
  x: number,
  y: number,
  z: number,
): void {
  const { u, su, sv, out, plain } = way;
  const n = need;
  const g = grid;
  const F = faces.all;
  const ux = u === 0 ? 1 : 0;
  const uy = u === 1 ? 1 : 0;
  const uz = u === 2 ? 1 : 0;
  for (let a = 0; a < w; a++, c += su, o += 4) {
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
    let tone = shadeOf(x + a * ux, y + a * uy, z + a * uz);
    if (!plain && leafy(m)) {
      const l = asLeaf(c, stands, flat, tone, x + a * ux, y + a * uy, z + a * uz);
      stands = l & 255;
      flat = (l >> 8) & 15;
      tone = l >> 12;
    }
    F[o] = m;
    F[o + 1] = CORNERS[stands]!;
    F[o + 2] = (open[a]! << 4) | tone;
    F[o + 3] = EDGES[(stands & 15) | (flat << 4)]!;
  }
}

/** The same for a leaf, which seems to stand out among those round it or to lie behind them: what
 * stands round it, on which sides it goes on flat, and how light it is, one after another in one
 * number. */
function asLeaf(
  c: number,
  stands: number,
  flat: number,
  tone: number,
  x: number,
  y: number,
  z: number,
): number {
  const { su, sv } = way;
  const g = grid;
  const me = outOf(x, y, z);
  const west = beside(x, y, z, -1, 0);
  const east = beside(x, y, z, 1, 0);
  const south = beside(x, y, z, 0, -1);
  const north = beside(x, y, z, 0, 1);
  let dark = stands;
  if (flat & 1 && west > me) dark |= 1;
  if (flat & 2 && east > me) dark |= 2;
  if (flat & 4 && south > me) dark |= 4;
  if (flat & 8 && north > me) dark |= 8;
  if (g[c - su - sv] && beside(x, y, z, -1, -1) > me) dark |= 16;
  if (g[c + su - sv] && beside(x, y, z, 1, -1) > me) dark |= 32;
  if (g[c - su + sv] && beside(x, y, z, -1, 1) > me) dark |= 64;
  if (g[c + su + sv] && beside(x, y, z, 1, 1) > me) dark |= 128;
  let on = flat;
  if (west < me) on &= ~1;
  if (east < me) on &= ~2;
  if (south < me) on &= ~4;
  if (north < me) on &= ~8;
  return dark | (on << 8) | (Math.min(15, Math.round(tone * 0.62 + me * 3)) << 12);
}

/** How far the leaf so far along and across from a place stands out. */
function beside(x: number, y: number, z: number, a: number, b: number): number {
  const { u, v } = way;
  return outOf(
    x + (u === 0 ? a : v === 0 ? b : 0),
    y + (u === 1 ? a : v === 1 ? b : 0),
    z + (u === 2 ? a : v === 2 ? b : 0),
  );
}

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

/** The blocks of a list a layer at a time along its axis, the outermost first, else as they were. */
function outsideIn({ all, at, n, steps }: List, sign: number, deep: number): void {
  for (let k = 0, sum = 0; k < deep; k++) {
    const layer = sign > 0 ? deep - k : k + 1;
    const some = steps[layer]!;
    steps[layer] = sum;
    sum += some;
  }
  sortInto(sorted, all, at, n, steps);
  steps.fill(0, 0, deep + 1);
}

function sortInto(
  out: Int32Array,
  all: Int32Array,
  at: Uint16Array,
  n: number,
  next: Int32Array,
): void {
  for (let k = 0; k < n; k++) out[next[at[k]!]!++] = all[k]!;
}
