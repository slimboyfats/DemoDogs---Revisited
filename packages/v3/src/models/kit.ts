import { sq } from '../engine/exact';
import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import { Volume } from '../engine/volume';

/**
 * What the models are built with. A vehicle is a few volumes: its body, and whatever moves by
 * itself (wheels, a turret, a leg), each hung in the body at its own pivot. A vehicle faces +x,
 * stands on z = 0 and is the same on both sides of its middle.
 */
export interface Part {
  readonly name: string;
  readonly vol: Volume;
  /** The point it turns about, in its own blocks. */
  readonly pivot: Vec3;
  /** Where that point sits in the part it hangs on (`on`), or in the vehicle. */
  readonly at: Vec3;
  readonly on?: string;
  /** Turned half round, as the same thing on the vehicle's left side is. */
  readonly flip?: boolean;
  /** The same part a moment later, and so on round again: a track running, one block a frame. Or a dog that
   * has its ears another way. */
  readonly frames?: readonly Volume[];
}

export interface Vehicle {
  readonly name: string;
  readonly parts: readonly Part[];
  /** Length, width, height. */
  readonly size: Vec3;
}

/** A line through points, straight between them and level past its ends. */
export function curve(points: readonly (readonly [number, number])[]): (x: number) => number {
  return (x) => {
    let a = points[0]!;
    if (x <= a[0]) return a[1];
    for (const b of points) {
      if (x <= b[0]) return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1);
      a = b;
    }
    return a[1];
  };
}

/** Whether a number lies from `a` up to `b`. */
export const within = (v: number, a: number, b: number): boolean => v >= a && v < b;

/** A number that belongs to a place: always the same, 0 to 1. For wear, never for rules. */
export function dice(x: number, y = 0, z = 0): number {
  let n =
    Math.imul(Math.floor(x) + 71, 374761393) ^
    Math.imul(Math.floor(y) + 13, 668265263) ^
    Math.imul(Math.floor(z) + 5, 2147483629);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** The dice at the corners of the square (or cube) that was asked about last, for some of the numbers
 * these are told apart by: where it is, that number, the corners. Who asks about one place after
 * another stays in one for a while, and throwing the dice anew is nearly all of the work. */
const OWN = 128;
const cubes = new Float64Array(OWN * 12).fill(NaN);
const squares = new Float64Array(OWN * 8).fill(NaN);

/** Smooth hills of `dice`, 0 to 1: for camouflage, moss, patches of wear. */
export function cloud(x: number, y: number, z = 0): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const o = (iz & (OWN - 1)) * 12;
  if (cubes[o] !== ix || cubes[o + 1] !== iy || cubes[o + 2] !== iz) {
    cubes[o] = ix;
    cubes[o + 1] = iy;
    cubes[o + 2] = iz;
    for (let k = 0; k < 8; k++)
      cubes[o + 4 + k] = dice(ix + (k & 1), iy + ((k >> 1) & 1), iz + (k >> 2));
  }
  const fx = soft(x - ix);
  const fy = soft(y - iy);
  const fz = soft(z - iz);
  const gx = 1 - fx;
  const gy = 1 - fy;
  const gz = 1 - fz;
  return (
    cubes[o + 4]! * gx * gy * gz +
    cubes[o + 5]! * fx * gy * gz +
    cubes[o + 6]! * gx * fy * gz +
    cubes[o + 7]! * fx * fy * gz +
    cubes[o + 8]! * gx * gy * fz +
    cubes[o + 9]! * fx * gy * fz +
    cubes[o + 10]! * gx * fy * fz +
    cubes[o + 11]! * fx * fy * fz
  );
}
const soft = (t: number): number => t * t * (3 - 2 * t);

/** `cloud` for a whole stretch at once, `n` places a side from `x0`, `y0`, its hills `size` wide. */
export function clouds(
  out: Float32Array,
  x0: number,
  y0: number,
  n: number,
  size: number,
  z: number,
): void {
  const first = Math.floor((x0 + 0.5) / size);
  const m = Math.floor((x0 + n - 0.5) / size) - first + 2;
  const line = new Float32Array(m);
  for (let j = 0; j < n; j++) {
    const y = (y0 + j + 0.5) / size;
    const iy = Math.floor(y);
    const f = y - iy;
    const v = f * f * (3 - 2 * f);
    for (let a = 0; a < m; a++)
      line[a] = dice(first + a, iy, z) * (1 - v) + dice(first + a, iy + 1, z) * v;
    for (let i = 0, k = j * n; i < n; i++, k++) {
      const x = (x0 + i + 0.5) / size;
      const ix = Math.floor(x);
      const e = x - ix;
      const a = line[ix - first]!;
      out[k] = a + (line[ix - first + 1]! - a) * e * e * (3 - 2 * e);
    }
  }
}

/** Hills of `dice` over a plane: `cloud` where nothing goes up or down. */
export function waves(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const o = cornersOf(ix, iy, z);
  let u = x - ix;
  let v = y - iy;
  u *= u * (3 - 2 * u);
  v *= v * (3 - 2 * v);
  const a = squares[o + 4]!;
  const b = squares[o + 6]!;
  const low = a + (squares[o + 5]! - a) * u;
  return low + (b + (squares[o + 7]! - b) * u - low) * v;
}

/** What `swell` told last: how high it is there, and how much it goes up for each step along x and y. */
const swelling = { at: 0, x: 0, y: 0 };

/** `waves` once more, and how much they go up there. It is the same thing each time that is given
 * back: to be read before the next call. */
export function swell(x: number, y: number, z: number): Readonly<typeof swelling> {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const o = cornersOf(ix, iy, z);
  const u = x - ix;
  const v = y - iy;
  const a = squares[o + 4]!;
  const b = squares[o + 6]!;
  const da = squares[o + 5]! - a;
  const db = squares[o + 7]! - b;
  const su = u * u * (3 - 2 * u);
  const sv = v * v * (3 - 2 * v);
  const low = a + da * su;
  const more = b + db * su - low;
  swelling.at = low + more * sv;
  swelling.x = (da + (db - da) * sv) * 6 * u * (1 - u);
  swelling.y = more * 6 * v * (1 - v);
  return swelling;
}

/** How much `waves` goes up at a place for each step the way `ax`, `ay`, which is of length one. */
export function rises(x: number, y: number, z: number, ax: number, ay: number): number {
  const { x: u, y: v } = swell(x, y, z);
  return u * ax + v * ay;
}

/** Have the dice at the corners of that square ready, and tell where they are. */
function cornersOf(ix: number, iy: number, z: number): number {
  const o = (z & (OWN - 1)) * 8;
  if (squares[o] !== ix || squares[o + 1] !== iy || squares[o + 2] !== z) {
    squares[o] = ix;
    squares[o + 1] = iy;
    squares[o + 2] = z;
    for (let k = 0; k < 4; k++) squares[o + 4 + k] = dice(ix + (k & 1), iy + (k >> 1), z);
  }
  return o;
}

export interface WheelLook {
  readonly r: number;
  readonly wide: number;
  readonly rim: number;
  /** Blocks cut out round the tyre for its tread. */
  readonly lugs?: number;
  readonly hub?: number;
}

/** A wheel lying along y, its outer side at y = 0 (put it on the car's right; turn it for the left). */
export function wheel({ r, wide, rim, lugs = 0, hub = M.steel }: WheelLook): Volume {
  const n = Math.ceil(r * 2);
  const v = new Volume(n, wide, n);
  const c = n / 2;
  v.shape((x, y, z) => {
    const dx = x - c;
    const dz = z - c;
    const d = Math.hypot(dx, dz);
    if (d > r) return 0;
    const a = Math.atan2(dz, dx);
    const side = Math.min(y, wide - y);
    if (d > r - 1 && side < 1) return 0;
    if (d > r - 1.1) {
      if (!lugs) return M.tyre;
      const t = ((a / (Math.PI * 2) + 1) * lugs + (y > wide / 2 ? 0.5 : 0)) % 1;
      return t < 0.34 ? 0 : M.tyre;
    }
    if (d > rim) return side < 1 && d > rim + 0.9 ? M.tyre : M.tread;
    // the rim lies back in the tyre, with spokes and a nut in the middle
    if (y < 1) return d > rim - 0.9 ? M.chrome : 0;
    if (y < 2) {
      if (d < 1.3) return M.chrome;
      const spoke = Math.abs(((a / (Math.PI * 2)) * 5 + 5) % 1) < 0.5;
      return spoke ? hub : M.seam;
    }
    return M.tread;
  });
  return v;
}

/** A rod from one point to another, its ends round; only where nothing is yet if `under`. */
export function tube(v: Volume, a: Vec3, b: Vec3, r: number, m: number, under = false): void {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
  const l = sq(d[0]) + sq(d[1]) + sq(d[2]) || 1;
  const from = (i: 0 | 1 | 2): number => Math.floor(Math.min(a[i], b[i]) - r);
  const to = (i: 0 | 1 | 2): number => Math.ceil(Math.max(a[i], b[i]) + r);
  for (let z = from(2); z < to(2); z++)
    for (let y = from(1); y < to(1); y++)
      for (let x = from(0); x < to(0); x++) {
        const p = [x + 0.5 - a[0], y + 0.5 - a[1], z + 0.5 - a[2]] as const;
        const t = Math.max(0, Math.min(1, (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / l));
        const far = sq(p[0] - d[0] * t) + sq(p[1] - d[1] * t) + sq(p[2] - d[2] * t);
        if (far < r * r && !(under && v.get(x, y, z))) v.set(x, y, z, m);
      }
}

/** Where a car's axles are along it, how far out its wheels' faces stand, and how big they are. */
export interface Axles {
  readonly rear: number;
  readonly front: number;
  readonly out: number;
  readonly r: number;
  /** The rear ones, where they are bigger. */
  readonly rr?: number;
}

/** Four wheels hung on a car `long` blocks long: named as the rules of the game know them. */
export function wheels(long: number, a: Axles, front: Volume, rear = front): Part[] {
  const at = (name: string, x: number, side: number, vol: Volume, r: number): Part => ({
    name,
    vol,
    pivot: [vol.sx / 2, 0, vol.sz / 2],
    at: [x - long / 2, side * a.out, r],
    flip: side > 0,
  });
  const rr = a.rr ?? a.r;
  return [
    at('wheel-rr', a.rear, -1, rear, rr),
    at('wheel-rl', a.rear, 1, rear, rr),
    at('wheel-fr', a.front, -1, front, a.r),
    at('wheel-fl', a.front, 1, front, a.r),
  ];
}

/** A row of bolts along a line of places. */
export function bolts(v: Volume, places: readonly Vec3[], m = M.steel): void {
  for (const [x, y, z] of places) v.set(x, y, z, m);
}

/** Figures five blocks high and three wide, a row a string, from the top. */
const FIGURES: Record<string, string> = {
  0: '###|#.#|#.#|#.#|###',
  1: '.#.|##.|.#.|.#.|###',
  2: '###|..#|###|#..|###',
  3: '###|..#|.##|..#|###',
  4: '#.#|#.#|###|..#|..#',
  5: '###|#..|###|..#|###',
  6: '###|#..|###|#.#|###',
  7: '###|..#|..#|..#|..#',
  8: '###|#.#|###|#.#|###',
  9: '###|#.#|###|..#|###',
};

/** Whether a figure has a block at column `c` from its left and row `r` from its top. */
export function figure(n: number, c: number, r: number): boolean {
  return FIGURES[n]?.split('|')[r]?.[c] === '#';
}
