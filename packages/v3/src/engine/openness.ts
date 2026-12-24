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
  if (sums.length < L * Z) sums = new Uint16Array(L * Z);
  const s = sums;
  // the grid's first cells along each axis are the empty rim, so they stand for the zeros
  s.fill(0, 0, L);
  for (let z = 1, i = L; z < Z; z++) {
    s.fill(0, i, i + X);
    line.fill(0, 0, X);
    i += X;
    for (let y = 1; y < Y; y++) {
      s[i++] = 0;
      for (let x = 1, row = 0; x < X; x++, i++) {
        row += cells[i]! >> 6;
        const all = line[x]! + row;
        line[x] = all;
        s[i] = s[i - L]! + all;
      }
    }
  }
  for (const [axis, n, stride] of [
    [0, X, 1],
    [1, Y, X],
    [2, Z, L],
  ] as const)
    for (const { look, sides, ahead, behind } of SPANS[axis]!) {
      lay(sides, -look.side, look.side, n, stride);
      lay(ahead, 1, look.deep, n, stride);
      lay(behind, -look.deep, -1, n, stride);
    }
}

/**
 * How much of the sky each of a row of faces sees past the rest of its own thing, 0 to 15: what stands
 * right in front of it takes most away, what stands round there further off some. The row runs along
 * axis `u` from a place on it, `v` is how far it is along the other axis, `w` along the one the faces
 * look along, `sign` which way.
 */
export function opens(
  out: Uint8Array,
  n: number,
  [axis, along, across]: readonly [axis: number, along: number, across: number],
  sign: number,
  [w, u, v]: readonly [w: number, u: number, v: number],
): void {
  const s = sums;
  const [near, far] = SPANS[axis]! as [(typeof SPANS)[0][0], (typeof SPANS)[0][0]];
  const nw = sign > 0 ? near.ahead : near.behind;
  const fw = sign > 0 ? far.ahead : far.behind;
  const nv = SPANS[across]![0]!.sides;
  const fv = SPANS[across]![1]!.sides;
  const { from: na, to: nb } = SPANS[along]![0]!.sides;
  const { from: fa, to: fb } = SPANS[along]![1]!.sides;
  const n00 = nw.from[w]! + nv.from[v]!;
  const n01 = nw.from[w]! + nv.to[v]!;
  const n10 = nw.to[w]! + nv.from[v]!;
  const n11 = nw.to[w]! + nv.to[v]!;
  const f00 = fw.from[w]! + fv.from[v]!;
  const f01 = fw.from[w]! + fv.to[v]!;
  const f10 = fw.to[w]! + fv.from[v]!;
  const f11 = fw.to[w]! + fv.to[v]!;
  for (let k = 0; k < n; k++) {
    const [a, b, c, d] = [na[u + k]!, nb[u + k]!, fa[u + k]!, fb[u + k]!];
    const close =
      s[n11 + b]! -
      s[n11 + a]! -
      s[n10 + b]! +
      s[n10 + a]! -
      (s[n01 + b]! - s[n01 + a]! - s[n00 + b]! + s[n00 + a]!);
    const round =
      s[f11 + d]! -
      s[f11 + c]! -
      s[f10 + d]! +
      s[f10 + c]! -
      (s[f01 + d]! - s[f01 + c]! - s[f00 + d]! + s[f00 + c]!);
    out[k] = Math.round(Math.max(0, 1 - NEARS[close & 0xffff]! - FARS[round & 0xffff]!) * 15);
  }
}
