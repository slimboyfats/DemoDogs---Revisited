import { spent } from './spent';

/** How far one looks from a face for what stands before it, so deep and so far to the sides: near by,
 * and further off; and how much of the sky that takes away where it is all full. */
const NEAR = { deep: 3, side: 2, takes: 0.5 } as const;
const FAR = { deep: 10, side: 7, takes: 0.62 } as const;
type Look = typeof NEAR | typeof FAR;

/** How much of the sky is gone by how many blocks there are in there. */
const gone = ({ deep, side, takes }: Look): Float64Array => {
  const all = deep * (side * 2 + 1) * (side * 2 + 1);
  return Float64Array.from({ length: all + 1 }, (_, n) => (n / all) * takes);
};
const NEARS = gone(NEAR);
const FARS = gone(FAR);

/** The most cells along an axis: a mesh has ten bits for a place, and there is a rim. */
const MOST = 1026;
/** For each corner of the cells of a grid how many blocks lie before it on all three axes, so how
 * many there are in any box is eight look-ups. No box asked about holds more blocks than there is
 * room for in 16 bits, so the sums may well run over. */
let sums = new Uint16Array(0);
const line = new Int32Array(MOST);

/** Give the room they take back. */
export function empties(): void {
  spent(sums);
  sums = new Uint16Array(0);
}

/** Where in the sums a box begins and ends along an axis, for each step along that. */
interface Span {
  readonly from: Int32Array;
  readonly to: Int32Array;
}
const span = (): Span => ({ from: new Int32Array(MOST), to: new Int32Array(MOST) });
/** By axis: a box so far to both sides, one that begins a step ahead, one that ends a step before. */
const SPANS = [0, 1, 2].map(() =>
  [NEAR, FAR].map((look) => ({ look, sides: span(), ahead: span(), behind: span() })),
);

/** From `lo` to `hi` steps away, both taken in, in a grid of `n` cells that lie `stride` apart. */
function lay({ from, to }: Span, lo: number, hi: number, n: number, stride: number): void {
  for (let p = 0; p < n; p++) {
    from[p] = Math.min(n - 1, Math.max(0, p + lo - 1)) * stride;
    to[p] = Math.min(n - 1, Math.max(0, p + hi)) * stride;
  }
}

/** Add up a grid of so many cells each way with a rim of nothing round it, 64 and more where there is
 * a block: `opens` tells of its faces then. */
export function sumUp(cells: Uint8Array, X: number, Y: number, Z: number): void {
  const L = X * Y;
  if (sums.length < L * Z) {
    spent(sums);
    sums = new Uint16Array(L * Z);
  }
  // the grid's first cells along each axis are the empty rim, so they stand for the zeros
  sums.fill(0, 0, L);
  for (let z = 1; z < Z; z++) sumLayer(cells, L * z, X, Y);
  reach(0, X, 1);
  reach(1, Y, X);
  reach(2, Z, L);
}

function sumLayer(cells: Uint8Array, i: number, X: number, Y: number): void {
  sums.fill(0, i, i + X);
  line.fill(0, 0, X);
  for (let y = 1; y < Y; y++) sumRow(cells, sums, line, i + y * X, X, X * Y);
}

function sumRow(
  cells: Uint8Array,
  s: Uint16Array,
  before: Int32Array,
  i: number,
  X: number,
  L: number,
): void {
  s[i] = 0;
  for (let x = 1, row = 0; x < X; x++) {
    row += cells[i + x]! >> 6;
    const all = before[x]! + row;
    before[x] = all;
    s[i + x] = s[i + x - L]! + all;
  }
}

/** Where the boxes lie along an axis of a grid with `n` cells along that, `stride` apart. */
function reach(axis: number, n: number, stride: number): void {
  const spans = SPANS[axis]!;
  for (let k = 0; k < 2; k++) {
    const { look, sides, ahead, behind } = spans[k]!;
    lay(sides, -look.side, look.side, n, stride);
    lay(ahead, 1, look.deep, n, stride);
    lay(behind, -look.deep, -1, n, stride);
  }
}

/**
 * How much of the sky each of a row of faces sees past the rest of its own thing, 0 to 15: what stands
 * right in front of it takes most away, what stands round there further off some. The faces look along
 * `axis`, `sign` which way, and the row runs along the axis `along`: its first is at (w, u, v) on
 * those two and the third, `across`.
 */
export function opens(
  out: Uint8Array,
  n: number,
  axis: number,
  along: number,
  across: number,
  sign: number,
  w: number,
  u: number,
  v: number,
): void {
  const s = sums;
  const near = SPANS[axis]![0]!;
  const far = SPANS[axis]![1]!;
  const nw = sign > 0 ? near.ahead : near.behind;
  const fw = sign > 0 ? far.ahead : far.behind;
  const nv = SPANS[across]![0]!.sides;
  const fv = SPANS[across]![1]!.sides;
  const nu = SPANS[along]![0]!.sides;
  const fu = SPANS[along]![1]!.sides;
  const na = nu.from;
  const nb = nu.to;
  const fa = fu.from;
  const fb = fu.to;
  const n00 = nw.from[w]! + nv.from[v]!;
  const n01 = nw.from[w]! + nv.to[v]!;
  const n10 = nw.to[w]! + nv.from[v]!;
  const n11 = nw.to[w]! + nv.to[v]!;
  const f00 = fw.from[w]! + fv.from[v]!;
  const f01 = fw.from[w]! + fv.to[v]!;
  const f10 = fw.to[w]! + fv.from[v]!;
  const f11 = fw.to[w]! + fv.to[v]!;
  for (let k = 0; k < n; k++) {
    const c = fa[u + k]!;
    const d = fb[u + k]!;
    const round =
      s[f11 + d]! -
      s[f11 + c]! -
      s[f10 + d]! +
      s[f10 + c]! -
      (s[f01 + d]! - s[f01 + c]! - s[f00 + d]! + s[f00 + c]!);
    // nothing far and wide, so nothing near by either
    if ((round & 0xffff) === 0) {
      out[k] = 15;
      continue;
    }
    const a = na[u + k]!;
    const b = nb[u + k]!;
    const close =
      s[n11 + b]! -
      s[n11 + a]! -
      s[n10 + b]! +
      s[n10 + a]! -
      (s[n01 + b]! - s[n01 + a]! - s[n00 + b]! + s[n00 + a]!);
    out[k] = Math.round(Math.max(0, 1 - NEARS[close & 0xffff]! - FARS[round & 0xffff]!) * 15);
  }
}
