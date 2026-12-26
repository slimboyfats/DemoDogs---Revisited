import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import type { DogLook } from './dog';
import { dice, within } from './kit';
import { write } from './letters';

/** What people put beside a race track. */

export const KERB = { long: 16, wide: 15 } as const;

/**
 * One stone of the kerb, its road side at y = 0: a white line let into the road, then the painted
 * stone, two blocks high and lower towards the road, so that a wheel rides up on it.
 */
export function kerb(m: number): Volume {
  const v = new Volume(KERB.long, KERB.wide, 4);
  v.shape((x, y, z) => {
    if (y < 4) return z < 1 ? M.line : 0;
    if (y < 5) return z < 1 ? M.asphaltDark : 0;
    const high = y < 8 ? 2 : 3;
    if (z > high || (z > 2 && y > KERB.wide - 1)) return 0;
    return x < 1 && z > 1 ? M.stoneDark : m;
  });
  return v;
}

/** Old tyres in a stack, chained to nothing. */
export function tyres(high: number, paint = 0): Volume {
  const v = new Volume(17, 17, high * 6);
  v.shape((x, y, z) => {
    const n = Math.floor(z / 6);
    const r = Math.hypot(
      x - 8.5 - (dice(n, high) - 0.5) * 1.6,
      y - 8.5 - (dice(n, high, 1) - 0.5) * 1.6,
    );
    const k = z % 6;
    const out = k < 1 || k > 5 ? 6.9 : 8;
    if (r > out || r < 3.6) return 0;
    if (paint && n === high - 1 && r > 6) return paint;
    if (r > 7 && (Math.atan2(y - 8.5, x - 8.5) * 5.2 + 40) % 2 < 0.7) return M.tread;
    return M.tyre;
  });
  return v;
}

/** A block of the wall beside the road: concrete, or painted red. */
export function barrier(paint: number, dark: number): Volume {
  const v = new Volume(40, 12, 19);
  v.shape((x, y, z) => {
    const a = Math.abs(y - 6);
    const w = z < 4 ? 6 : z < 7 ? 6 - (z - 4) * 0.7 : 3.9;
    if (a > w || x > 39) return 0;
    if (z < 2 && within(x % 20, 8, 12)) return 0;
    if (z > 18) return within(x % 20, 9, 11) && a < 1 ? M.steelDark : 0;
    if (x < 1 || x > 38) return dark;
    const n = dice(x, y, z);
    return n > 0.985 || (z < 5 && n > 0.86) ? dark : paint;
  });
  return v;
}

export function crate(): Volume {
  const n = 22;
  const v = new Volume(n, n, n);
  v.shape((x, y, z) => {
    const e = [Math.min(x, n - x), Math.min(y, n - y), Math.min(z, n - z)];
    const rims = e.filter((d) => d < 3).length;
    const skin = e.some((d) => d < 1);
    if (rims >= 2) return skin && dice(x, y, z) > 0.96 ? M.steelDark : M.wood;
    if (skin) return 0;
    if (!e.some((d) => d < 2)) return M.woodDark;
    // a brace from corner to corner on the sides, boards behind it
    const u = e[0]! < 2 ? y : x;
    if (e[2]! >= 2 && Math.abs(u - z) < 2.2) return M.woodLight;
    const board = Math.floor((e[2]! < 2 ? y : u) / 4);
    return (e[2]! < 2 ? y : u) % 4 < 1 ? M.seam : board % 2 ? M.woodDark : M.wood;
  });
  return v;
}

export function barrel(paint: number, band: number): Volume {
  const v = new Volume(15, 15, 22);
  v.shape((x, y, z) => {
    const r = Math.hypot(x - 7.5, y - 7.5);
    const rib = within(z, 7, 8) || within(z, 14, 15) || z < 1 || z > 21;
    if (r > (rib ? 7.4 : 6.8)) return 0;
    if (z > 20 && r < 6)
      return z > 21 ? 0 : Math.hypot(x - 10, y - 7.5) < 1.5 ? M.seam : M.steelDark;
    return within(z, 8, 14) ? band : paint;
  });
  return v;
}

/** One length of a wooden fence, its posts at both ends. */
export function fence(seed: number): Volume {
  const v = new Volume(42, 4, 17);
  for (const x of [0, 20]) v.box(x, 0, 0, x + 3, 4, 16 - (dice(seed, x) > 0.6 ? 2 : 0), M.woodDark);
  for (const z of [5, 11]) {
    const gone = dice(seed, z) > 0.85;
    v.box(0, 1, z, gone ? 24 : 42, 2, z + 3, M.wood);
  }
  v.paint((x, y, z, was) => (dice(x / 6, y, z) > 0.8 ? M.woodDark : was));
  return v;
}

const SEAT = { deep: 13, high: 9 } as const;
export const STAND = { rows: 6, long: 208, front: 14, deep: 14 + 6 * SEAT.deep + 4 } as const;

/** Its blocks of benches, from where to where along it, and their colour: between them one goes up. */
export const BENCHES = [
  [4, 58, M.tealDark],
  [74, 134, M.tealDark],
  [150, 204, M.tealDark],
] as const;

/** Where someone stands on the stand: `row` from the front, `x` along it. */
export const seat = (row: number): { y: number; z: number } => ({
  y: STAND.front + row * SEAT.deep + 7,
  z: 15 + row * SEAT.high,
});

/** The grandstand: steps of seats behind a wall with the game's name on it. Its front is at y = 0. */
export function stand(): Volume {
  const { rows, long, front, deep } = STAND;
  const back = front + rows * SEAT.deep;
  const high = 15 + rows * SEAT.high + 12;
  const v = new Volume(long, deep, high + 6);
  // the wall in front and the walk behind it; the one at the back with its posts
  v.box(0, 0, 0, long, 5, 15, M.tealDark).box(0, 0, 15, long, 5, 17, M.white);
  v.box(0, 5, 0, long, front, 12, M.stone);
  v.box(0, back, 0, long, deep, high, M.tealDark);
  for (let x = 0; x < long; x += 26) v.box(x, back, 0, x + 2, deep, high, M.steelDark);
  for (let row = 0; row < rows; row++) {
    const y = front + row * SEAT.deep;
    const top = 15 + row * SEAT.high;
    const on = y + SEAT.deep;
    v.box(0, y, 0, long, on, top - 1, M.stoneDark);
    v.box(0, y, top - 1, long, y + 1, top, M.white).box(0, y + 1, top - 1, long, on, top, M.stone);
    // the ways up between the blocks of seats, in steps half as high
    for (const x of [60, 136]) {
      v.box(x, y, 0, x + 12, on, top - 1, M.stone).box(
        x,
        y + 6,
        top - 1,
        x + 12,
        on,
        top,
        M.stoneLight,
      );
      v.box(x, y, top - 4, x + 12, y + 6, top, 0);
    }
    // open underneath, but for its ribs
    v.box(3, Math.max(y, front + 4), 0, long - 3, on, top - 8, 0);
  }
  // benches, a colour for each block of seats
  for (let row = 0; row < rows; row++) {
    const y = front + row * SEAT.deep;
    const z = 15 + row * SEAT.high;
    for (const [a, b, m] of BENCHES) {
      v.box(a, y + 9, z, b, y + 13, z + 4, m);
      v.box(a, y + 12, z + 4, b, y + 13, z + 7, m);
    }
  }
  // the rail along the front and down both ends
  const rail = (x: number, y: number, z: number, along: boolean): void => {
    v.box(x, y, z, x + 1, y + 1, z + 9, M.steel);
    const n = along ? 8 : 0;
    const k = along ? 0 : 8;
    for (const h of [4, 8]) v.box(x, y, z + h, x + (n || 1), y + (k || 1), z + h + 1, M.chrome);
  };
  for (let x = 0; x < long; x += 8) rail(x, 2, 17, true);
  for (let row = 0; row < rows; row++)
    for (const x of [0, long - 1]) {
      const y = front + row * SEAT.deep;
      rail(x, y, 15 + row * SEAT.high, false);
      rail(x, y + 7, 15 + row * SEAT.high, false);
    }
  write('DEMODOGS', 2, (u, w) => {
    const x = Math.round(long / 2 - 47) + u;
    v.box(x, 0, 3 + w, x + 1, 1, 4 + w, M.white);
  });
  write('WOOF', 1, (u, w) => {
    v.set(14 + u, 0, 5 + w, M.white);
    v.set(long - 38 + u, 0, 5 + w, M.white);
  });
  return v;
}

/** A flag on its pole; `n` of `frames` as the wind has it: chequered, or with a bone on it. The checks
 * are few and big, as from afar small ones are nothing but a flicker. */
export function flag(
  paint: number,
  other: number,
  n: number,
  frames: number,
  boned = false,
): Volume {
  const v = new Volume(28, 9, 62);
  v.box(0, 4, 0, 2, 6, 60, M.steel);
  v.box(0, 4, 60, 2, 6, 62, M.brass);
  for (let x = 2; x < 28; x++) {
    const w = Math.sin((x / 26) * 6.3 - (n / frames) * Math.PI * 2) * Math.min(1, x / 10) * 2.6;
    const y = Math.round(4.5 + w);
    for (let z = 42; z < 59; z++) {
      const [u, up] = [Math.abs(x - 14.5), Math.abs(z - 50)];
      const bone = u < 7 && (up < 1.6 || (u > 4 && Math.hypot(u - 6, up - 2) < 2.4));
      const check = (Math.floor((x - 2) / 8.7) + Math.floor((z - 42) / 8.5)) % 2 > 0;
      v.set(x, y, z - Math.round(x * 0.08), (boned ? !bone : check) ? paint : other);
    }
  }
  return v;
}

/** A board beside the road that points the way round a bend. */
export function arrows(right: boolean): Volume {
  const v = new Volume(46, 5, 26);
  v.box(6, 2, 0, 9, 4, 12, M.steelDark);
  v.box(37, 2, 0, 40, 4, 12, M.steelDark);
  v.shape((x, y, z, was) => {
    if (!within(y, 0, 2) || z < 8) return was;
    const u = right ? x : 46 - x;
    const k = (u - Math.abs(z - 17) * -1 + 100) % 15;
    return z > 25 || z < 9 || x < 1 || x > 45 ? M.white : k < 7 ? M.white : M.red;
  });
  return v;
}

/** Someone who came to watch: a dog on its hind legs in a shirt. Facing +x; `up`: paws in the air. */
export function fan(look: DogLook, shirt: number, up: boolean, legs: number = M.denim): Volume {
  const v = new Volume(9, 13, 21);
  const c = 6.5;
  v.pair(2, 0.5, 0, 6, 3.5, 5, legs);
  v.box(2, 3, 5, 6, 10, 11, shirt);
  // the paws
  if (up) v.pair(3, 3.5, 8, 5, 5.5, 17, shirt).pair(3, 3.5, 16, 5, 5.5, 18, look.fur);
  else v.pair(3, 3.5, 5, 5, 5.5, 11, shirt).pair(4, 3.5, 4, 7, 5.5, 6, look.fur);
  v.shape((x, y, z, was) => {
    const a = Math.abs(y - c);
    if (within(x, 2, 6) && within(a, 3, 4) && within(z, 12, 17)) return look.ears;
    if (within(x, 2, 7) && a < 3 && within(z, 11, 17))
      return z > 16 && a < 1 ? look.mask : look.fur;
    if (within(x, 6, 9) && a < 1.6 && within(z, 12, 14))
      return x > 8 && z > 13 ? M.black : look.mask;
    if (within(x, 6, 7) && within(a, 1.4, 2.6) && within(z, 14, 15)) return M.black;
    return was;
  });
  return v;
}

export const FANS: readonly DogLook[] = [
  { fur: M.fur, mask: M.furLight, ears: M.furDark, scarf: M.red },
  { fur: M.furLight, mask: M.white, ears: M.fur, scarf: M.red },
  { fur: M.white, mask: M.furLight, ears: M.black, scarf: M.red },
  { fur: M.furDark, mask: M.fur, ears: M.black, scarf: M.red },
  { fur: M.steelDark, mask: M.white, ears: M.coal, scarf: M.red },
];

/** Those who sit in the stands, whom one is not to look at all the time: none of them has a coat much
 * darker than the next one's. */
export const WATCHERS: readonly DogLook[] = [
  { fur: M.fur, mask: M.furLight, ears: M.wood, scarf: M.red },
  { fur: M.furLight, mask: M.white, ears: M.fur, scarf: M.red },
  { fur: M.white, mask: M.furLight, ears: M.fur, scarf: M.red },
  { fur: M.wood, mask: M.furLight, ears: M.woodDark, scarf: M.red },
  { fur: M.stone, mask: M.white, ears: M.stoneDark, scarf: M.red },
];

/** What is shot out of a rocket launcher, its nose at the far end. */
export function rocket(): Volume {
  return new Volume(14, 5, 5).shape((x, y, z) => {
    const [a, b] = [Math.abs(y - 2.5), Math.abs(z - 2.5)];
    if (x < 3 && Math.min(a, b) < 0.6) return M.steelDark;
    if (Math.hypot(a, b) > (x > 12 ? 1 : 1.7)) return 0;
    return x > 9 ? M.kerbRed : x > 8 ? M.yellow : M.white;
  });
}
