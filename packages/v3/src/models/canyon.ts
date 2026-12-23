import { parts } from '../engine/breaking';
import { cube, pow } from '../engine/exact';
import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { cloud, dice, tube, within } from './kit';
import { write } from './letters';

/**
 * What stands in the canyon: rock in its layers, with ledges and flutes, arches of it over the
 * road, and what people brought there to get at the oil.
 */
export const HEWN = {
  cliff: 3,
  mesa: 3,
  spire: 3,
  arch: 3,
  boulder: 2,
  cactus: 2,
  derrick: 2,
} as const;

/**
 * The layers the whole canyon is cut out of, from the ground up: what of, how thick, how far each lies
 * back. They are at the same height in every rock, as they were one before the river came.
 */
const LAYERS: readonly (readonly [number, number, number])[] = [
  [M.rust1, 3, 0],
  [M.rust2, 4, 0],
  [M.rust4, 1, 1],
  [M.rust2, 3, 0.4],
  [M.rust3, 4, 0],
  [M.rust1, 3, 1.4],
  [M.rust2, 2, 0.8],
  [M.rust4, 2, 0],
  [M.rust3, 4, 1],
  [M.rust1, 4, 0.3],
  [M.rust2, 5, 1.2],
  [M.rust4, 1, 0.4],
  [M.rust3, 4, 0],
  [M.rust1, 3, 1.4],
  [M.rust2, 5, 0.6],
];
interface Layer {
  readonly m: number;
  readonly back: number;
  /** Which of them it is. */
  readonly n: number;
}
const AT: readonly Layer[] = LAYERS.flatMap(([m, thick, back], n) =>
  Array.from({ length: thick }, () => ({ m, back, n })),
);

/** What a block of rock is made of: its layer, darker in streaks where water ran down it. */
const stained = (l: Layer, x: number, y: number, seed: number): number =>
  l.m !== M.rust4 && dice(Math.floor((x + y) / 3), seed, 9) > 0.84 ? M.rustDark : l.m;

/**
 * A rock with steep sides: scree at its foot, flutes down its faces, ledges, a flat top. `open`: how
 * much of that its two short ends have; a wall's lengths run into one another there.
 */
function rock(
  seed: number,
  long: number,
  deep: number,
  high: number,
  { foot = 5, scree = 3, open = 1, flutes = 2.8 } = {},
): Volume {
  const v = new Volume(long, deep, high);
  const flute = (a: number, side: number): number => dice(Math.floor(a / 4), seed, side) * flutes;
  const bump = (a: number, n: number): number => dice(Math.floor(a / 5), n, seed + 5) * 1.3;
  v.shape((x, y, z) => {
    const l = AT[Math.floor(z)]!;
    const top = high - Math.floor(dice(Math.floor(x / 7), Math.floor(y / 6), seed) * 3.4);
    if (z > top) return 0;
    const low = z < foot;
    const lump = dice(Math.floor(x / 3), Math.floor(y / 3), Math.floor(z / 2) + seed) * 1.5;
    const side = (d: number, a: number, i: number): number =>
      low ? d - (scree * z) / foot - lump : d - scree - l.back - flute(a, i) - bump(a, l.n);
    const end = (d: number, i: number): number => d + (side(d, y, i) - d) * open;
    const p = Math.min(end(x, 0), end(long - x, 1));
    const q = Math.min(side(y, x, 2), side(deep - y, x, 3));
    // its corners are worn off
    if (p < 0 || q < 0 || p + q < 4 * open) return 0;
    if (z > top - 1) return cloud(x / 8, y / 8, seed) > 0.4 ? M.rust4 : M.rust3;
    return low ? (lump > 0.75 ? M.rust1 : M.rust2) : stained(l, x, y, seed);
  });
  // what the ledges left hanging on nothing
  for (const l of parts(v, 'floor').loose) for (const i of l) v.cells[i] = 0;
  return v;
}

/** A length of the canyon's wall, low ones and high ones. */
export const cliff = (i: number): Volume =>
  rock(i + 3, 42 + (i % 3) * 3, 21 + (i % 3) * 2, 18 + (i % 3) * 7, { open: 0.25 });
/** A table of rock that stands by itself, and one that is all but worn away. */
export const mesa = (i: number): Volume =>
  rock(i + 11, 36 + i * 6, 30 + i * 3, 26 + i * 6, { foot: 7 });
export const spire = (i: number): Volume =>
  rock(i + 23, 19 + i, 19 + i, 34 + i * 5, { foot: 8, scree: 3, flutes: 1.6 });

/** How wide the road's opening through an arch is, how thick its legs are, how high it is inside and
 * in all: in its own blocks. */
export const ARCH = { open: 62, leg: 14, deep: 13, inside: 33, high: 43 } as const;

/** An arch of rock over the road: it runs along y, so that the road goes through it along x. */
export function arch(seed: number): Volume {
  const { open, leg, deep, inside, high } = ARCH;
  const wide = open + leg * 2;
  const v = new Volume(deep, wide, high);
  v.shape((x, y, z) => {
    const l = AT[Math.floor(z)]!;
    const a = Math.abs(y - wide / 2);
    // the opening: a flat round, a little ragged
    const rag = (dice(Math.floor(y / 4), Math.floor(z / 3), seed) - 0.5) * 2;
    const up = inside * Math.sqrt(Math.max(0, 1 - pow(a / (open / 2 + 0.5), 2.6)));
    if (a < open / 2 && z < up + rag) return 0;
    // the outside falls off to both ends, and its sides lie back as they go up
    const top = high - cube(a / (wide / 2)) * 13 - dice(Math.floor(y / 5), seed, 3) * 2.4;
    if (z > top) return 0;
    const back = l.back * 0.8 + dice(Math.floor(y / 4), Math.floor(z / 4), seed + 1) * 1.5;
    if (Math.min(x, deep - x) < back) return 0;
    if (wide / 2 - a < dice(Math.floor(z / 3), seed, 4) * 2) return 0;
    return z > top - 1 ? M.rust4 : stained(l, x, y, seed);
  });
  return v;
}

export function boulder(seed: number): Volume {
  const n = 9 + seed * 3;
  const v = new Volume(n, n, Math.round(n * 0.7));
  const c = n / 2;
  return v.shape((x, y, z) => {
    const q = Math.hypot((x - c) / c, (y - c) / c, z / (n * 0.66));
    const lump = dice(Math.floor(x / 3), Math.floor(y / 3), Math.floor(z / 3) + seed) * 0.34;
    if (q + lump > 1.04) return 0;
    return lump > 0.2 ? M.rust1 : lump > 0.08 ? M.rust2 : M.rust3;
  });
}

/** A cactus with its arms up. */
export function cactus(seed: number): Volume {
  const high = 19 + seed * 5;
  const v = new Volume(17, 7, high + 1);
  const c = 8.5;
  const rib = (a: number): number => (Math.floor(a) % 2 ? M.cactusDark : M.cactus);
  const post = (x: number, r: number, z0: number, z1: number): void => {
    v.shape((px, py, pz, was) => {
      const [dx, dy] = [Math.abs(px - x), Math.abs(py - 3.5)];
      const round = pz > z1 - 1 ? r - 1 : r;
      if (pz < z0 || pz > z1 || dx > round || dy > round || dx + dy > round * 1.55) return was;
      return rib(px + py);
    });
  };
  post(c, 2.6, 0, high);
  for (const side of [-1, 1]) {
    const low = Math.round(high * (0.28 + 0.24 * dice(seed, side + 2)));
    const x = c + side * 6;
    v.box(Math.round(Math.min(x, c)), 2, low, Math.round(Math.max(x, c)), 5, low + 3, M.cactus);
    post(x, 1.6, low, low + 6 + Math.floor(dice(seed, side + 5) * 6));
    if (dice(seed, side + 8) > 0.4) v.set(Math.floor(x), 3, low + 13, M.pink);
  }
  if (seed !== 1) v.box(7, 2, high, 10, 5, high + 1, M.petalRed);
  return v;
}

/** A tower over an oil well: four legs that lean in, ties across, a hut at its foot. */
export function derrick(): Volume {
  const [n, high] = [26, 62];
  const v = new Volume(n, n, high + 4);
  const c = n / 2;
  const at = (z: number): number => 11.5 - (z / high) * 9;
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    const foot = [c + sx * at(0), c + sy * at(0), 0] as const;
    tube(v, foot, [c + sx * at(high), c + sy * at(high), high], 1.2, M.steelDark);
    // ties: along x or y to the next leg, and slanting from one level to the next
    for (let z = 0; z < high - 8; z += 13) {
      const [a, b] = [at(z), at(z + 13)];
      const [tx, ty] = sx === sy ? [-sx, sy] : [sx, -sy];
      tube(v, [c + sx * a, c + sy * a, z + 1], [c + tx * a, c + ty * a, z + 1], 0.8, M.rust);
      tube(v, [c + sx * a, c + sy * a, z], [c + tx * b, c + ty * b, z + 13], 0.7, M.steel, true);
    }
  }
  v.box(c - 4, c - 4, high, c + 4, c + 4, high + 1, M.woodDark);
  v.box(c - 2, c - 2, high + 1, c + 2, c + 2, high + 4, M.kerbRed);
  v.rod(2, 0, high, c, c, 1, M.gun);
  v.box(c - 5, c - 5, 0, c + 5, c + 5, 3, M.woodDark).box(
    c - 4,
    c - 4,
    3,
    c + 4,
    c + 4,
    5,
    M.steelDark,
  );
  return v;
}

/** A tank of fuel on its side, on two stands: one good shot and it is gone. */
export function fuel(): Volume {
  const v = new Volume(56, 26, 31);
  v.shape((x, y, z) => {
    if (z < 9 && (within(x, 8, 13) || within(x, 43, 48)))
      return Math.abs(y - 13) < 10 - z * 0.3 ? M.steelDark : 0;
    const r = Math.hypot(y - 13, z - 18);
    const end = Math.min(x, 56 - x);
    if (r > (end < 1 ? 9.5 : end < 2 ? 11.2 : 12.4)) return 0;
    if (within(x % 20, 3, 5)) return M.steel;
    return within(x, 21, 35) ? M.white : M.kerbRed;
  });
  // on both its sides, round as they are
  for (const back of [false, true])
    write('FUEL', 1, (u, w) => {
      const x = back ? 31 - u : 24 + u;
      for (let i = 0; i < 12; i++) {
        const y = back ? 25 - i : i;
        if (!v.get(x, y, 16 + w)) continue;
        v.set(x, y, 16 + w, M.black);
        return;
      }
    });
  v.box(26, 11, 30, 30, 15, 31, M.steelDark);
  return v;
}

/** A crate that is full of what it says. */
export function tnt(): Volume {
  const n = 23;
  const v = new Volume(n, n, n);
  v.shape((x, y, z) => {
    const e = [Math.min(x, n - x), Math.min(y, n - y), Math.min(z, n - z)];
    const rims = e.filter((d) => d < 3).length;
    if (rims >= 2) return e.filter((d) => d < 1).length > 2 ? 0 : M.woodDark;
    if (e.some((d) => d < 1)) return 0;
    return within(z, 7, 16) ? M.white : M.kerbRed;
  });
  const [near, far] = [1, n - 2];
  write('TNT', 1, (u, w) => {
    v.set(3 + u, near, 8 + w, M.black);
    v.set(19 - u, far, 8 + w, M.black);
    v.set(far, 3 + u, 8 + w, M.black);
    v.set(near, 19 - u, 8 + w, M.black);
    v.set(3 + u, 8 + w, far, M.white);
  });
  return v;
}

/** A tank of water high up on four legs, a roof over it. */
export function waterTower(): Volume {
  const v = new Volume(60, 60, 112);
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    tube(v, [30 + sx * 23, 30 + sy * 23, 0], [30 + sx * 17, 30 + sy * 17, 62], 2.4, M.woodDark);
    const [tx, ty] = sx === sy ? [-sx, sy] : [sx, -sy];
    tube(v, [30 + sx * 22, 30 + sy * 22, 8], [30 + tx * 18, 30 + ty * 18, 54], 1.5, M.wood, true);
    tube(v, [30 + sx * 20, 30 + sy * 20, 30], [30 + tx * 20, 30 + ty * 20, 30], 1.5, M.wood);
  }
  v.box(6, 6, 60, 54, 54, 64, M.woodDark);
  v.shape(
    (x, y, z, was) => {
      const r = Math.hypot(x - 30, y - 30);
      if (z > 98) {
        // the roof, in rings
        const out = 27 - Math.floor((z - 98) / 2) * 4;
        return r < out ? (Math.floor((z - 98) / 2) % 2 ? M.tealDark : M.teal) : was;
      }
      if (r > 24) return was;
      if (r < 21.5) return z < 67 ? M.woodDark : was;
      if (within(z, 69, 71) || within(z, 82, 84) || within(z, 94, 96)) return M.steelDark;
      const plank = Math.floor((Math.atan2(y - 30, x - 30) / Math.PI + 1) * 22) % 2;
      return plank ? M.wood : M.woodLight;
    },
    [3, 3, 64, 57, 57, 112],
  );
  return v;
}
