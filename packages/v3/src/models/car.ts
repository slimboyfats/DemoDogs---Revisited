import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { dog, DOG_AT, REX } from './dog';
import { dice, figure, wheel, within, type Vehicle } from './kit';

/**
 * The muscle car, sixty-four blocks long: a bonnet as long as the rest of it, a low roof set far
 * back, slab sides over fat wheels, a number on the door and a gun on the roof. Its slopes go down
 * in even steps, one up for so many along, which is what makes blocks read as a clean line.
 */
export interface CarPaint {
  readonly paint: number;
  readonly dark: number;
  /** The bulge on the bonnet and the stripe behind it. */
  readonly stripe: number;
  readonly number: number;
}

const L = 64;
const W = 30;
/** How far to the left of the middle the driver sits; the gun stands as far to the right. */
const DRIVER = 4.5;
/** Where the axles are along the car, the wheels' size, and how far out their faces stand. */
export const AXLES = { rear: 12, front: 50, r: 6.5, out: 14.2 } as const;

/** The top of the body: a tail kicked up a little, a level waist, a long flat bonnet. */
const deck = (x: number): number => (x < 7 ? 16 : x < 41 ? 15 : x < 61 ? 14 : 13);
const half = (x: number): number => (x < 1 || x > 63 ? 12 : 13);
/** The cabin: a long slope up from the boot, level, and a steeper one down to the bonnet. */
const ROOF = 21;
const roof = (x: number): number =>
  x < 7 || x > 41
    ? 0
    : x < 19
      ? 15 + Math.floor((x - 7) / 2)
      : x < 32
        ? ROOF
        : ROOF - 1 - Math.floor((x - 32) / 1.7);

function body({ paint, dark, stripe, number }: CarPaint): Volume {
  const v = new Volume(L + 1, W + 2, 26);
  const mid = v.sy / 2;
  const arch = (x: number, z: number): number =>
    Math.min(Math.hypot(x - AXLES.rear, z - 6.2), Math.hypot(x - AXLES.front, z - 6.2));

  // the lower body: slab sides tucked in at the sills, a flat top, wheels cut out under it
  v.shape((x, y, z) => {
    const a = Math.abs(y - mid);
    const top = deck(x);
    const w = arch(x, z);
    if (x > L || z < 3 || z > top || (z < 5 && (x > 60 || x < 3))) return 0;
    let h = half(x);
    // the wings swell over the wheels, up to the crease along the side
    if (w < 9.4 && within(z, 5, 13)) h = 14;
    if (z < 5) h -= 1;
    if (z > top - 1) h -= 1;
    if (a > h) return 0;
    if (w < 7.7 && a > 7 && z < 13) return a < 8 ? M.seam : 0;
    return z < 5 ? M.coal : paint;
  });

  // the cabin: dark inside, glass in the slopes and the sides, metal between
  v.shape((x, y, z, was) => {
    const a = Math.abs(y - mid);
    const top = roof(x);
    if (was || z < 14 || z > top) return was;
    const h = z < 17 ? 11 : z < 19 ? 10.5 : 10;
    if (a > h) return 0;
    if (x >= 19 && x < 32) {
      if (z > ROOF - 1) return paint;
      if (a < h - 1) return M.seam;
      return within(x, 21, 23) || z < 16 ? paint : M.glass;
    }
    if (a > h - (x < 19 ? 3 : 1)) return paint;
    return z > top - 1 ? M.glass : M.seam;
  });

  // a hatch over the driver's seat, on the left, for the head that looks out of it
  v.shape((x, y, z, was) => {
    const d = Math.max(Math.abs(x - 26.5) * 0.9, Math.abs(y - mid - DRIVER));
    if (z < 16 || d > 5.4) return was;
    return d < 4.6 ? 0 : was && z > ROOF - 1 ? M.black : was;
  });

  // a slanting glint in each pane, and slats over the rear one
  v.paint((x, y, z, was) => {
    if (was !== M.glass) return was;
    if (x < 19) return Math.floor(x - 7) % 2 ? M.black : was;
    if (x < 32) return within((x + z) % 8, 1, 3) ? M.glassHi : was;
    const s = y - mid + (x - 32) * 0.6;
    return within(s, -4, -1) || within(s, 1, 2) ? M.glassHi : was;
  });

  // the stripe from the nose over the roof to the tail, and the bonnet's bulge with its open mouth
  v.paint((x, y, z, was) => {
    const top = Math.max(deck(x), roof(x));
    return was === paint && Math.abs(y - mid) < 4 && z > top - 1 && Math.abs(y - mid) > 1
      ? stripe
      : was;
  });
  v.shape((x, y, z, was) => {
    const a = Math.abs(y - mid);
    const t = deck(x);
    if (!within(x, 44, 57) || a > 5 || z < t) return was;
    if (z < t + 1) return x > 56 && a < 4 ? M.seam : a > 4 ? paint : stripe;
    return z < t + 2 && within(x, 47, 56) && a < 4 ? (x > 55 && a < 3 ? M.seam : stripe) : was;
  });

  // seams: doors, bonnet, boot, and the crease along each side
  v.paint((x, y, z, was) => {
    if (was !== paint) return was;
    const a = Math.abs(y - mid);
    const ix = Math.floor(x);
    if (a > 11.5 && within(z, 5, 14) && (ix === 21 || ix === 38)) return M.seam;
    if (z > deck(x) - 1 && ix === 42 && a < 10) return M.seam;
    if (z > deck(x) - 1 && x > 42 && x < 61 && within(a, 9, 10)) return M.seam;
    if (z > deck(x) - 1 && ix === 6 && a < 11) return M.seam;
    return within(z, 12, 13) && a > 12 && a < 13 && x > 2 && x < 62 ? dark : was;
  });
  // the number on the doors, read from outside on both sides
  v.paint((x, y, z, was) => {
    const a = Math.abs(y - mid);
    if ((was !== paint && was !== dark) || a < 12 || !within(z, 5, 14)) return was;
    const cx = Math.floor(x) - 29;
    const cz = Math.floor(z) - 9;
    if (Math.abs(cx) > 4 || Math.abs(cx) + Math.abs(cz) > 6) return was;
    const c = (y < mid ? cx : -cx) + 1;
    return figure(number, c, 2 - cz) ? M.black : M.white;
  });
  // handles, mirrors, gills behind the front wheels
  v.pair(22, 13, 11, 25, 14, 12, M.chrome);
  v.pair(37, 11, 15, 40, 15, 17, paint);
  v.pair(37, 12, 15, 38, 15, 17, M.glassHi);
  v.paint((x, y, z, was) =>
    was === paint && Math.abs(y - mid) > 12 && within(x, 60, 62) && within(z, 8, 10)
      ? M.orange
      : was,
  );

  // a pipe along each sill
  for (const s of [-1, 1])
    v.shape((x, y, z, was) => {
      if (!within(x, 20, 42) || Math.hypot((y - mid) * s - 13, z - 4) > 1.1) return was;
      return Math.floor(x) % 7 === 2 ? M.steelDark : M.chrome;
    });

  // the face: a deep black grille with bars, a big square lamp each side, a chrome bumper
  v.shape((x, y, z, was) => {
    const a = Math.abs(y - mid);
    if (x < 62 || !within(z, 7, 12) || a > 12) return was;
    if (a < 7) {
      if (x > 63) return within(z, 9, 10) && x < 64 ? M.steelDark : 0;
      return Math.floor(y) % 2 && z < 11 ? M.coal : M.seam;
    }
    if (x < 63) return was;
    if (x > 64) return 0;
    return within(a, 8, 11) && within(z, 8, 11) ? M.lamp : a < 8 ? M.seam : M.chrome;
  });
  v.shape((x, y, z, was) => {
    const a = Math.abs(y - mid);
    if (within(z, 4, 7) && a < 13 && x > (a > 12 ? 60 : 63)) return z < 5 ? M.steelDark : M.chrome;
    if (x > 64 && within(z, 4, 8) && within(a, 4, 6)) return M.gun;
    return was;
  });

  // the tail: a black panel with three red lamps a side, the plate, a bumper, two pipes
  v.paint((x, y, z, was) => {
    const a = Math.abs(y - mid);
    if (x > 1 || !within(z, 9, 14) || a > 12) return was;
    if (!within(z, 10, 13)) return M.seam;
    return a < 3 ? M.white : Math.floor(a) % 3 === 0 ? M.seam : M.tail;
  });
  v.shape((x, y, z, was) => {
    const a = Math.abs(y - mid);
    if (x < 1 && within(z, 6, 8) && a < 13) return M.chrome;
    if (x < 5 && within(z, 3, 5) && within(a, 5, 7)) return x < 1 && z > 4 ? M.seam : M.steel;
    return was;
  });

  // knocks: bare steel where the paint is gone, dirt low on the flanks
  v.paint((x, y, z, was) => {
    if (was !== paint) return was;
    const n = dice(x, y, z);
    if (z < 7 && n < (7 - z) * 0.12) return dark;
    return n > 0.995 ? M.steel : was;
  });
  return v;
}

/** The gun on the roof: a ring, a cradle, two barrels with their jackets, and a belt from its box. */
export function roofGun(): Volume {
  const v = new Volume(24, 12, 9);
  const c = 6;
  v.shape((x, y, z) => {
    const r = Math.hypot(x - 6, y - c);
    if (z < 1) return r < 4.6 ? (r > 3.6 ? M.steel : M.gun) : 0;
    return z < 3 && r < 2.8 ? M.steelDark : 0;
  });
  // the cradle, open at the top, and the breech in it
  v.box(3, 3, 2, 10, 4, 6, M.steelDark);
  v.box(3, 8, 2, 10, 9, 6, M.steelDark);
  v.box(2, 4, 3, 12, 8, 7, M.gun);
  v.box(4, 4, 7, 9, 8, 8, M.steelDark);
  v.box(5, 5, 7, 8, 7, 8, M.steel);
  v.box(0, 4, 4, 2, 5, 7, M.gun);
  v.box(0, 7, 4, 2, 8, 7, M.gun);
  // the box of rounds and its belt
  v.box(4, 0, 3, 9, 3, 7, M.olive);
  v.box(4, 0, 6, 9, 3, 7, M.oliveDark);
  v.box(6, 3, 6, 8, 5, 7, M.brass);
  // the barrels
  for (const y of [4, 7]) {
    v.box(12, y, 4, 23, y + 1, 5, M.steel);
    v.box(12, y, 4, 17, y + 1, 6, M.gun);
    v.box(21, y, 4, 24, y + 1, 6, M.gun);
  }
  v.box(12, 4, 3, 13, 8, 7, M.steelDark);
  v.box(16, 4, 4, 17, 8, 6, M.steelDark);
  return v;
}

export function car(p: CarPaint): Vehicle {
  const w = wheel({ r: 6.5, wide: 7, rim: 4, lugs: 18 });
  const at = (name: string, x: number, side: number, flip: boolean): Vehicle['parts'][number] => ({
    name,
    vol: w,
    pivot: [6.5, 0, 6.5],
    at: [x - L / 2, side * AXLES.out, 6.4],
    flip,
  });
  return {
    name: 'muscle car',
    size: [L, W, 30],
    parts: [
      { name: 'body', vol: body(p), pivot: [L / 2, W / 2 + 1, 0], at: [0, 0, 0] },
      at('wheel-rr', AXLES.rear, -1, false),
      at('wheel-rl', AXLES.rear, 1, true),
      at('wheel-fr', AXLES.front, -1, false),
      at('wheel-fl', AXLES.front, 1, true),
      { name: 'dog', vol: dog(REX), pivot: DOG_AT, at: [27 - L / 2, DRIVER, 15.5], on: 'body' },
      {
        name: 'gun',
        vol: roofGun(),
        pivot: [6, 6, 0],
        at: [24 - L / 2, -DRIVER, ROOF],
        on: 'body',
      },
    ],
  };
}
