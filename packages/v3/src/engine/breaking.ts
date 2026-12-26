import { shatters, tough } from './materials';
import { meshVolume, type Mesh } from './mesher';
import { spent } from './spent';
import { Volume } from './volume';

/**
 * How things of blocks come apart: a bite taken out of one, what then hangs on nothing and falls,
 * and a whole thing gone to pieces. All of it is plain work on volumes, so that the builders on
 * the phone's other cores can do it.
 */

/** Steady dice for a block: the same ragged edge whoever works it out. */
export function ragged(x: number, y: number, z: number): number {
  let n =
    Math.imul(x + 71, 374761393) ^ Math.imul(y + 13, 668265263) ^ Math.imul(z + 5, 2147483629);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/**
 * Take a ball of blocks out of a volume, less of it where they are tough. Every block that goes is
 * told to `out`: its place and its material. Gives back how many went. `under`: the same thing as it
 * is without its coat of paint, whose blocks say how tough they are.
 */
export function bite(
  v: Volume,
  x: number,
  y: number,
  z: number,
  r: number,
  out?: (x: number, y: number, z: number, m: number) => void,
  under = v,
): number {
  const far = r + 1;
  const x0 = Math.max(0, Math.floor(x - far));
  const y0 = Math.max(0, Math.floor(y - far));
  const z0 = Math.max(0, Math.floor(z - far));
  const x1 = Math.min(v.sx, Math.ceil(x + far));
  const y1 = Math.min(v.sy, Math.ceil(y + far));
  const z1 = Math.min(v.sz, Math.ceil(z + far));
  const { cells } = v;
  const stuff = under.cells;
  const edge = Math.min(1.6, r * 0.5);
  let n = 0;
  for (let k = z0; k < z1; k++)
    for (let j = y0; j < y1; j++)
      for (let i = x0, at = v.index(x0, j, k); i < x1; i++, at++) {
        const m = cells[at]!;
        if (!m) continue;
        const dx = i + 0.5 - x;
        const dy = j + 0.5 - y;
        const dz = k + 0.5 - z;
        const far = dx * dx + dy * dy + dz * dz;
        const hard = tough(stuff[at]!);
        // the dice only matter to one at the very edge
        const most = (r + 0.5 * edge) / hard;
        if (far > most * most) continue;
        const least = (r - 0.5 * edge) / hard;
        if (far > least * least) {
          const reach = (r + (ragged(i, j, k) - 0.5) * edge) / hard;
          if (far > reach * reach) continue;
        }
        cells[at] = 0;
        n++;
        out?.(i, j, k, m);
      }
  return n;
}

/** Everything about a loose thing that has to do with its weight and where it touches the ground. */
export interface Weight {
  readonly count: number;
  /** The middle of its weight, in its own blocks. */
  readonly middle: readonly [number, number, number];
  /** The places it can stand on: its farthest blocks every way round, three numbers each. */
  readonly feet: Float32Array;
}

/** A part of something that came away: its own small volume, and where that sat in the whole. */
export interface Bit extends Weight {
  readonly at: readonly [number, number, number];
  readonly size: readonly [number, number, number];
  readonly cells: Uint8Array;
  readonly mesh: Mesh;
}

/** The ways round a thing its feet are looked for in. */
const WAYS = ((): (readonly [number, number, number])[] => {
  const w: [number, number, number][] = [];
  for (const a of [-1, 0, 1])
    for (const b of [-1, 0, 1])
      for (const c of [-1, 0, 1]) {
        const far = Math.abs(a) + Math.abs(b) + Math.abs(c);
        if (far === 1 || far === 3) w.push([a, b, c]);
      }
  return w;
})();
/** The same one after another, as taking a small list apart is dearer than the sum with what is in it. */
const WAY = Int8Array.from(WAYS.flat());

export function weigh(v: Volume): Weight {
  const { cells, sx, sy, sz } = v;
  let count = 0;
  let mx = 0;
  let my = 0;
  let mz = 0;
  const best = new Float64Array(WAYS.length).fill(-Infinity);
  const feet = new Float32Array(WAYS.length * 3);
  let i = 0;
  for (let z = 0; z < sz; z++)
    for (let y = 0; y < sy; y++) {
      // only the ends of a row can be the farthest of it
      let first = -1;
      let last = 0;
      let n = 0;
      for (let x = 0; x < sx; x++, i++) {
        if (!cells[i]) continue;
        if (first < 0) first = x;
        last = x;
        n++;
        mx += x;
      }
      if (!n) continue;
      count += n;
      my += y * n;
      mz += z * n;
      for (let w = 0, k = 0; k < WAY.length; w++, k += 3) {
        const a = WAY[k]!;
        const b = WAY[k + 1]!;
        const c = WAY[k + 2]!;
        const x = a > 0 ? last : first;
        const d = a * x + b * y + c * z;
        if (d <= best[w]!) continue;
        best[w] = d;
        feet[k] = x + 0.5 + a * 0.5;
        feet[k + 1] = y + 0.5 + b * 0.5;
        feet[k + 2] = z + 0.5 + c * 0.5;
      }
    }
  const n = count || 1;
  return { count, middle: [mx / n + 0.5, my / n + 0.5, mz / n + 0.5], feet };
}

/** So many cells of a piece, from `i` on, are gone from the whole it came off, from its cell `to` on. */
function goneRow(cells: Uint8Array, to: number, bit: Uint8Array, i: number, n: number): number {
  let gone = 0;
  for (const end = i + n; i < end; i++, to++) {
    if (bit[i] === 0 || cells[to] === 0) continue;
    cells[to] = 0;
    gone++;
  }
  return gone;
}

/** What came away in one piece is no part of the whole any more. Gives back how many blocks that is. */
export function takeOut(v: Volume, { at: [x, y, z], size: [a, b, c], cells }: Bit): number {
  let gone = 0;
  for (let k = 0, i = 0; k < c; k++)
    for (let j = 0; j < b; j++, i += a)
      gone += goneRow(v.cells, v.index(x, y + j, z + k), cells, i, a);
  return gone;
}

/** The cells listed, cut out into a volume of their own. */
function cutOut(v: Volume, list: Int32Array | readonly number[]): Bit {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [0, 0, 0];
  const layer = v.sx * v.sy;
  for (const i of list) {
    const p = [i % v.sx, Math.floor((i % layer) / v.sx), Math.floor(i / layer)];
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k]!, p[k]!);
      hi[k] = Math.max(hi[k]!, p[k]!);
    }
  }
  const [ax, ay, az] = lo as [number, number, number];
  const own = new Volume(hi[0]! - ax + 1, hi[1]! - ay + 1, hi[2]! - az + 1);
  for (const i of list)
    own.cells[
      own.index((i % v.sx) - ax, Math.floor((i % layer) / v.sx) - ay, Math.floor(i / layer) - az)
    ] = v.cells[i]!;
  return {
    at: [ax, ay, az],
    size: [own.sx, own.sy, own.sz],
    cells: own.cells,
    ...weigh(own),
    mesh: meshVolume(own),
  };
}

/** What holds a thing up: what of it touches the ground, or simply the most of it. */
export type Root = 'floor' | 'most';

/** The parts a volume is in, each a list of its cells, those that are held first. */
export function parts(v: Volume, root: Root): { held: Int32Array[]; loose: Int32Array[] } {
  const { cells, sx, sy, sz } = v;
  const seen = new Uint8Array(cells.length);
  const queue = new Int32Array(cells.length);
  const layer = sx * sy;
  const held: Int32Array[] = [];
  const loose: Int32Array[] = [];
  let end = 0;
  for (let start = 0; start < cells.length; start++) {
    if (!cells[start] || seen[start]) continue;
    const from = end;
    let head = end;
    let low = false;
    seen[start] = 1;
    queue[end++] = start;
    while (head < end) {
      const i = queue[head++]!;
      const x = i % sx;
      const y = Math.floor((i % layer) / sx);
      const z = Math.floor(i / layer);
      if (z < 2) low = true;
      const add = (k: number): void => {
        if (!cells[k] || seen[k]) return;
        seen[k] = 1;
        queue[end++] = k;
      };
      if (x > 0) add(i - 1);
      if (x < sx - 1) add(i + 1);
      if (y > 0) add(i - sx);
      if (y < sy - 1) add(i + sx);
      if (z > 0) add(i - layer);
      if (z < sz - 1) add(i + layer);
    }
    (root === 'floor' && low ? held : loose).push(queue.subarray(from, end));
  }
  spent(seen);
  if (root === 'most' && loose.length) {
    let big = 0;
    loose.forEach((l, i) => {
      if (l.length > loose[big]!.length) big = i;
    });
    held.push(...loose.splice(big, 1));
  }
  return { held, loose };
}

/** What became of a thing that lost blocks. */
export interface Broken {
  /** What is left, as it looks now; null when nothing is. */
  readonly mesh: Mesh | null;
  /** The same in coarse, if it was asked for. */
  readonly rough: Mesh | null;
  readonly weight: Weight;
  /** What came away in one piece. */
  readonly bits: readonly Bit[];
  /** Blocks that came away in crumbs: place in the whole, one number each. */
  readonly crumbs: Int32Array;
  /** The level where what is left is too weak for what rests on it; 0 where it holds. */
  readonly weak: number;
}

/** Fewer blocks than this are crumbs, not a piece. */
export const CRUMB = 28;

/**
 * Whether a load whose middle is at `c` can rest on a row of blocks when it takes `need` of them to
 * carry it: as many of them from either end must reach past its middle, or it tips over the other.
 */
function rests(row: Int32Array, need: number, c: number): boolean {
  const n = row.length;
  for (const back of [false, true]) {
    let [left, sum] = [need, 0];
    for (let i = 0; i < n && left > 0; i++) {
      const at = back ? n - 1 - i : i;
      const some = Math.min(left, row[at]!);
      left -= some;
      sum += some * at;
    }
    if (left > 0 || (back ? sum < c * need : sum > c * need)) return false;
  }
  return true;
}

/**
 * How high up a part that stands gives way: where too little of it is left for all that rests on it
 * (`bears`: how many blocks each block can carry), or its load leans out over what is left. 0 where
 * it holds.
 */
function snaps(v: Volume, part: Int32Array, bears: number): number {
  const { sx, sy, sz } = v;
  const layer = sx * sy;
  // the blocks of each level, by how far they are along it and across it; a pane bears nothing
  const along = new Int32Array(sz * sx);
  const across = new Int32Array(sz * sy);
  let all = 0;
  for (const i of part) {
    if (shatters(v.cells[i]!)) continue;
    all++;
    const z = Math.floor(i / layer);
    along[z * sx + (i % sx)]!++;
    across[z * sy + Math.floor((i % layer) / sx)]!++;
  }
  let [load, mx, my] = [0, 0, 0];
  let [weak, least] = [0, Infinity];
  for (let z = sz - 1; z > 0; z--) {
    const [xs, ys] = [along.subarray(z * sx, (z + 1) * sx), across.subarray(z * sy, (z + 1) * sy)];
    const own = xs.reduce((a, n) => a + n, 0);
    if (load > all * 0.2 && own < least) {
      const need = load / bears;
      if (!rests(xs, need, mx / load) || !rests(ys, need, my / load)) [weak, least] = [z, own];
    }
    load += own;
    xs.forEach((n, x) => (mx += n * x));
    ys.forEach((n, y) => (my += n * y));
  }
  return weak;
}

/**
 * How many blocks each block of a thing must be able to carry for it to stand, and to go on
 * standing until `frail` (0 to 1) of what holds it up is gone, where there is least of that.
 */
export function carries(v: Volume, frail: number): number {
  const layer = v.sx * v.sy;
  const all: number[] = [];
  const level = new Int32Array(v.sz);
  for (let i = 0; i < v.cells.length; i++) {
    if (!v.cells[i] || shatters(v.cells[i]!)) continue;
    all.push(i);
    level[Math.floor(i / layer)]!++;
  }
  let [load, most] = [0, 1];
  for (let z = v.sz - 1; z > 0; z--) {
    if (load > all.length * 0.2 && level[z]) most = Math.max(most, load / level[z]!);
    load += level[z]!;
  }
  // its weight need not be over the middle of what is under it
  const part = Int32Array.from(all);
  let bears = most / (1 - frail);
  for (let i = 0; i < 12 && snaps(v, part, bears * (1 - frail * 0.5)); i++) bears *= 1.2;
  return bears;
}

/**
 * Look a thing over after it was hit: what hangs on nothing comes away, and what stays is meshed
 * again. The volume handed over loses what came away. Less than `crumb` blocks are crumbs. With
 * `bears` what stands comes down too, where it is too weak for what rests on it; `propped`: not
 * yet, it is only told that it will.
 */
export function settle(
  v: Volume,
  root: Root,
  coarse = 0,
  crumb = CRUMB,
  bears = 0,
  propped = false,
): Broken {
  const { held, loose } = parts(v, root);
  let weak = 0;
  if (bears)
    for (const h of held) {
      const z = snaps(v, h, bears);
      weak ||= z;
      if (z && !propped) loose.push(h.filter((i) => i >= (z + 1) * v.sx * v.sy));
    }
  const bits: Bit[] = [];
  const crumbs: number[] = [];
  for (const l of loose) {
    if (l.length < crumb) for (const i of l) crumbs.push(i);
    else bits.push(cutOut(v, l));
    for (const i of l) v.cells[i] = 0;
  }
  spent(...held, ...loose);
  const weight = weigh(v);
  return {
    mesh: weight.count ? meshVolume(v) : null,
    rough: weight.count && coarse ? meshVolume(v.coarse(coarse), { plain: true }) : null,
    weight,
    bits,
    crumbs: Int32Array.from(crumbs),
    weak,
  };
}

/** Break a whole thing into about `n` pieces, along ragged lines round as many points in it. */
export function shatter(v: Volume, n: number, seed: number): Bit[] {
  const full: number[] = [];
  for (let i = 0; i < v.cells.length; i++) if (v.cells[i]) full.push(i);
  if (!full.length) return [];
  const layer = v.sx * v.sy;
  const place = (i: number): [number, number, number] => [
    i % v.sx,
    Math.floor((i % layer) / v.sx),
    Math.floor(i / layer),
  ];
  const seeds = Array.from({ length: n }, (_, i) =>
    place(full[Math.floor(ragged(seed, i, 3) * full.length)]!),
  );
  const lists: number[][] = seeds.map(() => []);
  for (const i of full) {
    const [x, y, z] = place(i);
    const off = (ragged(x >> 1, y >> 1, z >> 1) - 0.5) * 5;
    let best = 0;
    let near = Infinity;
    for (let k = 0; k < n; k++) {
      const [a, b, c] = seeds[k]!;
      const d = Math.hypot(x - a, y - b, z - c) + (k & 1 ? off : -off);
      if (d < near) [best, near] = [k, d];
    }
    lists[best]!.push(i);
  }
  return lists.filter((l) => l.length >= CRUMB).map((l) => cutOut(v, l));
}

/** Cut a whole thing up into cubes, about so many blocks along each side. */
export function cut(v: Volume, edge: number): Bit[] {
  const { cells, sx, sy, sz } = v;
  const [a, b, c] = [sx, sy, sz].map((s) => Math.max(1, Math.round(s / edge)) / s) as [
    number,
    number,
    number,
  ];
  const lists = new Map<number, number[]>();
  let i = 0;
  for (let z = 0; z < sz; z++)
    for (let y = 0; y < sy; y++)
      for (let x = 0; x < sx; x++, i++) {
        if (!cells[i]) continue;
        const [p, q, r] = [(x + 0.5) * a, (y + 0.5) * b, (z + 0.5) * c].map(Math.floor);
        const which = p! + 64 * (q! + 64 * r!);
        const l = lists.get(which);
        if (l) l.push(i);
        else lists.set(which, [i]);
      }
  return [...lists.values()].map((l) => cutOut(v, l));
}

/** The first block on a straight way through a volume. */
export interface Hit {
  /** How far along the way, 0 to 1. */
  t: number;
  /** The block. */
  x: number;
  y: number;
  z: number;
  m: number;
}

/** Walk from one place to another, block by block, both in the volume's own blocks. */
export function march(
  v: Volume,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): Hit | null {
  const d = [bx - ax, by - ay, bz - az];
  const a = [ax, ay, az];
  const size = [v.sx, v.sy, v.sz];
  // first to where the way comes into the box
  let t0 = 0;
  let t1 = 1;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]!) < 1e-9) {
      if (a[k]! < 0 || a[k]! >= size[k]!) return null;
      continue;
    }
    const p = -a[k]! / d[k]!;
    const q = (size[k]! - a[k]!) / d[k]!;
    t0 = Math.max(t0, Math.min(p, q));
    t1 = Math.min(t1, Math.max(p, q));
  }
  if (t0 > t1) return null;
  const at = [0, 0, 0];
  const step = [0, 0, 0];
  const next = [0, 0, 0];
  const each = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const p = a[k]! + d[k]! * t0;
    at[k] = Math.min(size[k]! - 1, Math.max(0, Math.floor(p + d[k]! * 1e-9)));
    step[k] = Math.sign(d[k]!);
    each[k] = step[k] ? Math.abs(1 / d[k]!) : Infinity;
    next[k] = step[k] ? (at[k]! + (step[k]! > 0 ? 1 : 0) - a[k]!) / d[k]! : Infinity;
  }
  let t = t0;
  for (;;) {
    const m = v.cells[at[0]! + v.sx * (at[1]! + v.sy * at[2]!)]!;
    if (m) return { t, x: at[0]!, y: at[1]!, z: at[2]!, m };
    const k = next[0]! < next[1]! ? (next[0]! < next[2]! ? 0 : 2) : next[1]! < next[2]! ? 1 : 2;
    t = next[k]!;
    if (t > t1) return null;
    at[k] = at[k]! + step[k]!;
    if (at[k]! < 0 || at[k]! >= size[k]!) return null;
    next[k] = next[k]! + each[k]!;
  }
}
