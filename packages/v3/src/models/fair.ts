import { pow, sq } from '../engine/exact';
import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { curve, dice, tube, within } from './kit';
import { write } from './letters';
import { fan, FANS } from './trackside';
import { star } from './wheel';

/**
 * What stands on a fair: the big top, a carousel, a tower with a slide round it, bumper cars, stalls
 * with something good to eat on their roofs, boxes of fireworks, presents, an ice cream van, and
 * skittles as high as a house for the giant wheel (wheel.ts) to roll through.
 */

/** How big the blocks of those are that have bigger ones. */
export const FAIRGROUND = { bigtop: 2, carousel: 2, slide: 2, skittle: 2 } as const;

const TURN = Math.PI * 2;

/** Which of so many slices round the middle a place is in. */
const slice = (dx: number, dy: number, n: number): number =>
  Math.floor((Math.atan2(dy, dx) / TURN + 1) * n);

/** A roof like a round tent: how far out it goes at a height, from `eave` at `foot` in to its tip,
 * hanging through a little. */
const tented =
  (foot: number, top: number, eave: number, sag = 1.3) =>
  (z: number): number =>
    z > top ? 0 : eave * pow(Math.max(0, 1 - (z - foot) / (top - foot)), sag);

// ---- the big top

/** How far the big top reaches from its middle, and how high it is without its flag; in its own
 * blocks. */
export const TOP = { r: 36, high: 46 } as const;

/** A circus tent in red and white, its ring in it, a way in to each end. */
export function bigTop(): Volume {
  const { r, high } = TOP;
  const n = r * 2 + 4;
  const v = new Volume(n, n, high + 10);
  const c = n / 2;
  const wall = 15;
  const roof = tented(wall, high, r + 1.6, 1.25);
  v.shape((x, y, z) => {
    const [dx, dy] = [x - c, y - c];
    const far = Math.hypot(dx, dy);
    if (far > r + 2) return 0;
    const paint = slice(dx, dy, 16) % 2 ? M.white : M.kerbRed;
    if (z < wall) {
      // what hangs down from the edge of the roof
      if (far > r - 0.4) {
        const hem = Math.abs((((Math.atan2(dy, dx) / TURN + 1) * 32) % 1) - 0.5) * 2;
        return z > wall - 1 - (1 - hem) * 3.4 ? M.yellow : 0;
      }
      if (far > r - 2.2) {
        const door = Math.abs(dy) < 8 - Math.max(0, z - 8) * 1.2;
        return door ? 0 : paint;
      }
      if (z < 1) {
        if (Math.abs(far - 21) < 1.6) return slice(dx, dy, 24) % 2 ? M.white : M.blue;
        return dice(x, y, 3) > 0.5 ? M.woodLight : M.sandDark;
      }
      if (z < 2 && Math.abs(far - 21) < 1.6) return slice(dx, dy, 24) % 2 ? M.white : M.blue;
      // benches along the wall, and what the lion would sit on
      if (far > 25 && Math.abs(dy) > 10 && z < 2 + Math.floor((far - 25) / 3) * 2)
        return Math.floor(far) % 3 === 1 ? M.blue : M.woodDark;
      if (far < 6 && z < 5) return z > 4 ? (star(dx, dy, 5) ? M.yellow : M.kerbRed) : M.kerbRed;
      return far < 1.2 ? M.wood : 0;
    }
    const out = roof(z);
    if (far < 1.3 && z < high + 2) return M.wood;
    if (far > out || far < roof(z + 1) - 1.1) return 0;
    return paint;
  });
  v.rod(2, high, high + 10, c, c, 0.9, M.steel);
  for (let i = 0; i < 13; i++) {
    const w = Math.max(0, 3 - Math.floor(i / 4));
    v.box(c + 1 + i, c - 1, high + 6 - w, c + 2 + i, c, high + 7 + w, M.yellow);
  }
  return v;
}

// ---- the carousel

const COATS = [
  [M.white, M.kerbRed],
  [M.fur, M.blue],
  [M.furLight, M.green],
  [M.white, M.purple],
  [M.furDark, M.yellow],
  [M.white, M.blue],
  [M.fur, M.kerbRed],
  [M.furLight, M.pink],
] as const;
/** How far out from the middle its horses are. */
const RIDE = 19.5;

/** A horse on its pole: `u` along it, `w` beside it, `q` up. */
function horse(u: number, w: number, q: number, coat: number, gear: number): number {
  const a = Math.abs(w);
  if (Math.hypot(u, w) < 0.7) return M.brass;
  if (within(q, 4, 7.2) && Math.abs(u) < 4.4 && a < 1.7)
    return q > 6 && Math.abs(u) < 1.6 ? gear : coat;
  if (within(q, 7.2, 8.2) && within(u, -2, 1.6) && a < 1.7) return gear;
  // legs, those in front in the air
  if (within(q, 0.6, 4) && a > 0.5 && a < 1.7) {
    if (within(u, -4.4, -3)) return q < 1.6 ? M.black : coat;
    if (within(u, 3, 4.4) && q > 2) return coat;
    if (within(u, 4.4, 5.8) && within(q, 1.4, 2.8)) return q < 2 ? M.black : coat;
  }
  if (within(q, 6, 11) && within(u, 2.6 + (q - 6) * 0.35, 5 + (q - 6) * 0.35) && a < 1.1)
    return u < 3.7 + (q - 6) * 0.35 ? gear : coat;
  if (within(q, 9, 11.6) && within(u, 4, 8.4 - (q - 9) * 0.5) && a < 1.1)
    return u > 7 ? M.black : coat;
  if (within(q, 11.6, 13) && within(u, 4, 5) && within(a, 0.4, 1.1)) return coat;
  if (within(q, 2.4, 7) && within(u, -6 + (q - 2) * 0.2, -4.4) && a < 0.8) return gear;
  return 0;
}

/** The carousel: a round floor with bulbs in its edge, mirrors about its middle, eight horses, a
 * roof in blue and white. */
export function carousel(): Volume {
  const r = 29;
  const n = r * 2 + 4;
  const v = new Volume(n, n, 52);
  const c = n / 2;
  const [eave, top] = [29, 46];
  const roof = tented(eave, top, r + 1.6, 1.15);
  v.shape((x, y, z) => {
    const [dx, dy] = [x - c, y - c];
    const far = Math.hypot(dx, dy);
    if (far > r + 2) return 0;
    const a = (Math.atan2(dy, dx) / TURN + 1) * 16;
    const paint = Math.floor(a) % 2 ? M.white : M.blue;
    if (z < 3) {
      if (far > r) return 0;
      if (far > r - 1.4) return z < 2 && Math.abs((a % 1) - 0.5) < 0.14 ? M.lamp : M.kerbRed;
      return z > 2 ? (Math.floor(far / 3) % 2 ? M.wood : M.woodLight) : M.woodDark;
    }
    if (z < eave) {
      if (far > r - 1 && z > eave - 5) {
        const hem = Math.abs((a % 1) - 0.5) * 2;
        if (z < eave - 5 + hem * 2) return 0;
        return z > eave - 3 && hem < 0.3 ? M.lamp : M.yellow;
      }
      // its middle: mirrors between pillars of gold
      if (far < 8) {
        const k = (Math.atan2(dy, dx) / TURN + 1) * 8;
        if (Math.abs((k % 1) - 0.5) > 0.36) return M.yellow;
        return within(z, 6, 24) ? M.glassHi : M.kerbRed;
      }
      if (far < RIDE - 9.5 || far > RIDE + 3) return 0;
      const k = Math.round((Math.atan2(dy, dx) / TURN + 1) * 8) % 8;
      const [s, t] = [Math.cos((k / 8) * TURN), Math.sin((k / 8) * TURN)];
      const [u, w] = [dy * s - dx * t, dx * s + dy * t - RIDE];
      const [coat, gear] = COATS[k]!;
      return horse(u, w, z - (k % 2 ? 9 : 5), coat, gear);
    }
    const out = roof(z);
    if (far > out || far < roof(z + 1) - 1.1) return z < eave + 1 && far < r ? M.sky : 0;
    return paint;
  });
  v.rod(2, top - 3, 50, c, c, 1.8, M.yellow).rod(2, 49, 52, c, c, 2.6, M.gold);
  return v;
}

// ---- the tower with a slide round it

export function slide(): Volume {
  const n = 54;
  const v = new Volume(n, n, 64);
  const c = n / 2;
  const body = curve([
    [0, 14],
    [46, 10.5],
  ]);
  const roof = tented(55, 63, 14, 1.1);
  /** Where the slide ends and begins, and how far down one goes in a turn round the tower. */
  const [from, to, each] = [2, 45, 17];
  return v.shape((x, y, z) => {
    const [dx, dy] = [x - c, y - c];
    const far = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx) / TURN + 1;
    if (z > 55) {
      const out = roof(z);
      return far > out || far < roof(z + 1) - 1.1 ? 0 : slice(dx, dy, 12) % 2 ? M.white : M.kerbRed;
    }
    if (z > 45) {
      // the room up there, open to all sides
      if (z < 47) return far < 14 ? (far > 12.6 ? M.yellow : M.wood) : 0;
      if (z < 50) return within(far, 12.6, 14) ? M.yellow : 0;
      if (within(far, 11, 13)) return Math.abs(((a * 8) % 1) - 0.5) < 0.1 ? M.white : 0;
      return far < 2 ? M.wood : 0;
    }
    const w = body(z);
    if (far < w) {
      if (far < w - 1.8) return z < 1 ? M.wood : 0;
      // a door to go up, and stripes that wind round it
      if (dx < 0 && Math.abs(dy) < 4.5 && z < 12)
        return Math.abs(dy) > 3.4 || z > 11 ? M.yellow : 0;
      return Math.floor(a * 3 + z / 15 + 8) % 2 ? M.white : M.kerbRed;
    }
    if (far > 25) return 0;
    // the slide itself, once round after another
    const low = from + (a % 1) * each;
    const on = low + Math.round((z - low) / each) * each;
    if (on < from || on > to) return 0;
    if (z >= on - 1.2 && z < on) return far > 23.6 ? M.blue : M.yellow;
    if (far > 23.6 && z >= on && z < on + 2.6) return M.blue;
    // what holds it up
    const post = Math.abs(((a * 8) % 1) - 0.5) * (TURN / 8) * far;
    return within(far, 22, 23.6) && post < 0.8 && z < on && on < from + each ? M.white : 0;
  });
}

// ---- bumper cars

const BUMPERS = [
  [M.kerbRed, M.white],
  [M.yellow, M.kerbRed],
  [M.blue, M.yellow],
  [M.lime, M.white],
  [M.purple, M.yellow],
] as const;
export const DODGEMS = BUMPERS.length;

/** A bumper car: a fat ring of rubber, a round body with two stripes on its nose, a bench, and the pole
 * it gets its current by. */
export function dodgem(i: number): Volume {
  const [paint, trim] = BUMPERS[i]!;
  const [long, wide] = [42, 30];
  const v = new Volume(long, wide, 40);
  const [c, d] = [long / 2, wide / 2];
  /** How far a place is inside of its outline, so much in from the ring. */
  const deep = (x: number, y: number): number => {
    const r = 11;
    const [a, b] = [Math.max(0, Math.abs(x - c) - c + r), Math.max(0, Math.abs(y - d) - d + r)];
    return r - Math.hypot(a, b);
  };
  v.shape((x, y, z) => {
    const e = deep(x, y);
    if (e < 0) return 0;
    if (within(z, 2, 9)) {
      if (e < 3) return within(z, 5, 6) ? M.white : e < 0.8 && !within(z, 3, 8) ? 0 : M.tyre;
      return z < 3 ? M.steelDark : e < 5 ? paint : z < 5 ? M.steelDark : 0;
    }
    if (z < 2) return 0;
    if (z > 18 || e < 3) return 0;
    // a nose in front that falls away, sides, and a high back
    const top = x > 28 ? 17 - (x - 28) * 0.55 : x < 10 ? 18 : 13;
    if (z > top) return 0;
    if (x < 28 && x > 10 && e > 5.5) return 0;
    if (e < 4.2 && z > top - 1.5) return trim;
    return paint;
  });
  // the bench, the wheel, two lamps and the stripes
  v.box(11, 7, 5, 18, 23, 9, M.black).box(10, 7, 9, 12, 23, 17, M.black);
  tube(v, [28, d, 11], [24, d, 15], 0.9, M.steel);
  v.rod(0, 23, 24.4, d, 15.5, 3.2, M.black).rod(0, 23, 24.4, d, 15.5, 1.6, M.steel);
  for (const y of [8, wide - 11]) v.box(long - 5, y, 9, long - 2, y + 3, 12, M.lamp);
  v.paint((x, y, z, was) =>
    was === paint && x > 28 && z > 9 && within(Math.abs(y - d), 1.5, 4) ? trim : was,
  );
  v.box(5, 14, 16, 7, 16, 38, M.steel);
  v.box(3, 12, 37, 9, 18, 39, M.yellow);
  return v;
}

// ---- stalls

const STRIPES = [M.pink, M.sky, M.kerbRed, M.orange] as const;
export const BOOTHS = STRIPES.length;

/** A round stall with a counter all about it, somebody in it, and what it sells on its roof, as big
 * as a car. */
export function booth(i: number): Volume {
  const n = 48;
  const v = new Volume(n, n, 74);
  const c = n / 2;
  const stripe = STRIPES[i]!;
  const roof = tented(30, 44, 23.5, 1.1);
  v.shape(
    (x, y, z) => {
      const [dx, dy] = [x - c, y - c];
      const far = Math.max(Math.hypot(dx, dy), 0);
      const paint = slice(dx, dy, 16) % 2 ? M.white : stripe;
      if (z < 14) {
        if (far > 19 || far < 12.5) return z < 1 && far < 13 ? M.wood : 0;
        if (z > 12) return M.woodLight;
        return far < 18 ? (far < 14 ? M.woodDark : 0) : z < 2 ? M.woodDark : paint;
      }
      if (z < 30) {
        if (z > 25 && within(far, 22, 23.6)) {
          const hem = Math.abs((((Math.atan2(dy, dx) / TURN + 1) * 16) % 1) - 0.5) * 2;
          return z > 27 + hem * 2.4 ? paint : 0;
        }
        const k = Math.abs((((Math.atan2(dy, dx) / TURN + 1) * 4) % 1) - 0.5) * (TURN / 4) * far;
        return within(far, 17, 19) && k < 1.1 ? M.white : 0;
      }
      const out = roof(z);
      return far > out || far < roof(z + 1) - 1.1 ? 0 : paint;
    },
    [0, 0, 0, n, n, 44],
  );
  // who sells it
  const f = fan(FANS[(i + 1) % FANS.length]!, M.white, true);
  v.stamp(f, c - 4, c - 6, 1);
  sells(v, c, i);
  return v;
}

/** What a stall has on its roof, from 40 up. */
function sells(v: Volume, c: number, i: number): void {
  const at = 40;
  const all = [4, 4, at, v.sx - 4, v.sy - 4, v.sz] as const;
  if (i === 0) {
    // candy floss: a pink cloud on a stick
    v.rod(2, at, at + 14, c, c, 1.6, M.white);
    const puffs = [
      [0, 0, 20, 9],
      [-6, 2, 17, 6],
      [6, -2, 18, 6.5],
      [0, 6, 22, 6],
      [1, -6, 23, 6],
      [-2, -1, 27, 6],
    ] as const;
    v.shape((x, y, z, was) => {
      for (const [a, b, q, r] of puffs)
        if (Math.hypot(x - c - a, y - c - b, z - at - q) < r)
          return dice(x / 2, y / 2, z / 2) > 0.72
            ? M.white
            : dice(x, y, z) > 0.5
              ? M.pink
              : M.blossom;
      return was;
    }, all);
  } else if (i === 1) {
    // an ice cream: a wafer, three scoops, a cherry
    v.shape((x, y, z, was) => {
      const [dx, dy, q] = [x - c, y - c, z - at];
      const far = Math.hypot(dx, dy);
      if (q < 15) {
        if (far > 1.5 + q * 0.52) return was;
        return Math.floor((dx + q) / 3) % 2 !== Math.floor((dy + q) / 3) % 2 ? M.wood : M.woodLight;
      }
      for (const [a, b, h, m] of [
        [-4, -3, 18, M.pink],
        [4.4, -1.6, 18, M.cream],
        [0, 4.4, 18, M.mint],
        [0, 0, 25, M.leather],
      ] as const)
        if (Math.hypot(dx - a, dy - b, q - h) < 6.2) return m;
      return Math.hypot(dx, dy, q - 32) < 2 ? M.kerbRed : was;
    }, all);
  } else if (i === 2) {
    // popcorn: a box in stripes, and it runs over
    v.shape((x, y, z, was) => {
      const [dx, dy, q] = [Math.abs(x - c), Math.abs(y - c), z - at];
      const w = 7 + q * 0.17;
      const far = Math.max(dx, dy);
      if (q < 20) {
        if (far > w) return was;
        return Math.floor((dx > dy ? y : x) / 3) % 2 ? M.white : M.kerbRed;
      }
      const heap = 11.5 - Math.max(0, q - 20) * 1.15 + dice(x / 3, y / 3, z / 3) * 2.4;
      if (Math.hypot(dx, dy) > heap) return was;
      return dice(x / 2, y / 2, z / 2) > 0.6 ? M.butter : M.cream;
    }, all);
  } else {
    // a hot dog, as long as the stall is wide
    v.rod(2, at, at + 8, c, c, 2, M.white);
    v.shape((x, y, z, was) => {
      const [dy, q] = [y - c, z - at - 15];
      const end = Math.max(0, Math.abs(x - c) - 13);
      if (Math.hypot(end, dy, q - 2) < 5) {
        const wave = Math.abs(dy - Math.sin(x * 0.75) * 2.6) < 1.1 && q > 5;
        return wave ? M.yellow : M.brick;
      }
      const bun = Math.hypot(Math.max(0, Math.abs(x - c) - 10), Math.abs(dy) - 5, q * 0.9);
      return bun < 6.4 && Math.abs(dy) > 1 && q < 4.6 ? (q > 1 ? M.wood : M.woodLight) : was;
    }, all);
  }
}

// ---- what goes up, and what is given away

const NOSES = [M.kerbRed, M.yellow, M.blue, M.lime, M.pink] as const;

/** A box of fireworks, their noses out of it: it goes up in one great bouquet. */
export function fireworks(): Volume {
  const n = 30;
  const v = new Volume(n, n, 44);
  v.shape(
    (x, y, z) => {
      const e = [Math.min(x, n - x), Math.min(y, n - y)] as const;
      const near = Math.min(...e);
      if (near > 2.4) return z < 2 ? M.woodDark : 0;
      if (Math.max(...e) < 3 || z < 2 || z > 14) return M.wood;
      return within(z, 4, 13) ? (near < 1 ? M.kerbRed : M.woodDark) : M.woodLight;
    },
    [0, 0, 0, n, n, 17],
  );
  for (let k = 0; k < 4; k++)
    write('BOOM', 1, (u, w) => {
      const a = 3.5 + u;
      const [x, y] = [
        [a, 0],
        [n - 1, a],
        [n - 1 - a, n - 1],
        [0, n - 1 - a],
      ][k] as [number, number];
      v.set(Math.floor(x), Math.floor(y), 5 + w, M.yellow);
    });
  for (let i = 0; i < 9; i++) {
    const [x, y] = [7 + (i % 3) * 8, 7 + Math.floor(i / 3) * 8];
    const high = 29 + Math.floor(dice(i, 4) * 6);
    const nose = NOSES[i % 5]!;
    v.shape(
      (a, b, z, was) => {
        const far = Math.hypot(a - x, b - y);
        if (z > high) return far < 3.2 - (z - high) * 0.5 ? nose : was;
        if (far > 2.6) return was;
        return Math.floor((z + slice(a - x, b - y, 4)) / 3) % 2 ? M.white : nose;
      },
      [x - 4, y - 4, 2, x + 4, y + 4, 44],
    );
  }
  return v;
}

const WRAPS = [
  [M.kerbRed, M.yellow],
  [M.blue, M.white],
  [M.lime, M.kerbRed],
  [M.purple, M.yellow],
] as const;
export const PRESENTS = WRAPS.length;

/** A present: a box in one colour with a ribbon in another, and a bow on it. */
export function present(i: number): Volume {
  const n = 24;
  const [paint, ribbon] = WRAPS[i]!;
  const v = new Volume(n, n, 29);
  const c = n / 2;
  return v.shape((x, y, z) => {
    const [a, b] = [Math.abs(x - c), Math.abs(y - c)];
    if (z < 22) {
      const lid = z > 16;
      if (!lid && Math.max(a, b) > 11) return 0;
      if (Math.min(a, b) < 2.2) return ribbon;
      if (lid && z < 17) return ribbon;
      return i % 2 && dice(x / 4, y / 4, z / 4) > 0.78 ? M.white : paint;
    }
    // two loops to each side
    const q = z - 22;
    const loop = Math.hypot((a + b) * 0.7 - 5, (q - 3) * 1.1);
    return Math.abs(a - b) < 2.4 && loop < 4 && (loop > 1.4 || q < 1) ? ribbon : 0;
  });
}

// ---- the ice cream van

/** A van in pink and white: an awning over its hatch, and a cone on its roof. */
export function iceVan(): Volume {
  const [long, wide, high] = [66, 30, 34];
  const v = new Volume(long, wide, high + 26);
  const c = wide / 2;
  const axles = [13, long - 14];
  v.shape(
    (x, y, z) => {
      const a = Math.abs(y - c);
      const e = Math.min(x, long - x);
      for (const w of axles) {
        const r = Math.hypot(x - w, z - 6);
        if (r < 6 && a > 10) return a > 13.5 && r < 2.8 ? M.chrome : M.tyre;
        if (r < 7.4 && a > 10) return 0;
      }
      if (z < 3) return 0;
      const front = Math.max(0, z - 16) * 0.42;
      if (x > long - 1 - front) return 0;
      const round = 15 - (e < 3 ? (3 - e) * 1.1 : 0) - (z > high - 2 ? z - high + 2 : 0);
      if (a > round) return 0;
      if (z < 5) return M.steelDark;
      const skin = a > round - 1.6 || e < 2 || x > long - 2.6 - front || z > high - 2;
      if (!skin) return z < 6 ? M.steelDark : 0;
      if (z < 15) {
        if (x > long - 1.6 && within(a, 8, 13) && within(z, 8, 12)) return M.lamp;
        if (x < 1.4 && within(a, 9, 13) && within(z, 8, 12)) return M.tail;
        return M.pink;
      }
      if (z < 16) return M.white;
      // panes in front, and at the sides of the cab; the hatch
      if (z < 29 && x > long - 4 - front) return a < 12 ? M.glassHi : M.white;
      if (within(z, 18, 28) && within(x, long - 20, long - 9) && a > 12) return M.glassHi;
      if (within(z, 18, 28) && within(x, 12, 38) && a > 12) return 0;
      return z > high - 2 ? M.pink : M.white;
    },
    [0, 0, 0, long, wide, high],
  );
  for (const s of [-1, 1]) {
    const y0 = s > 0 ? wide - 3 : 1;
    v.box(11, y0, 16, 39, y0 + 2, 18, M.woodLight);
    for (let x = 10; x < 40; x++) {
      const m = Math.floor(x / 4) % 2 ? M.white : M.kerbRed;
      for (let k = 0; k < 4; k++) v.set(x, s > 0 ? wide - 1 - k : k, 28 + (k >> 1), m);
    }
  }
  const at = 24;
  v.shape(
    (x, y, z, was) => {
      const [dx, dy, q] = [x - at, y - c, z - high];
      const far = Math.hypot(dx, dy);
      if (q < 12) {
        if (far > 2 + q * 0.42) return was;
        return Math.floor((dx + q) / 3) % 2 !== Math.floor((dy + q) / 3) % 2 ? M.wood : M.woodLight;
      }
      // soft ice, round and round
      const k = q - 12;
      const w = 8.4 - Math.floor(k / 3) * 2.2 - (k % 3) * 0.5;
      if (far < w) return k % 3 < 1 ? M.cream : M.white;
      return was;
    },
    [at - 10, 4, high, at + 10, wide - 4, high + 26],
  );
  v.box(at + 3, Math.round(c) - 1, high + 16, at + 5, Math.round(c) + 1, high + 26, M.leather);
  return v;
}

// ---- the skittles

/** How high one stands, in its own blocks. */
export const SKITTLE = 38;
const PIN = curve([
  [0, 3.8],
  [4, 5.2],
  [11, 6.4],
  [16, 5.8],
  [23, 2.9],
  [26, 2.9],
  [31, 4.3],
  [34, 4],
  [38, 1.2],
]);

/** A skittle, white, two red bands round its neck. */
export function skittle(): Volume {
  const v = new Volume(14, 14, SKITTLE);
  return v.shape((x, y, z) => {
    const r = PIN(z);
    if (sq(x - 7) + sq(y - 7) > r * r) return 0;
    return within(z, 21, 23) || within(z, 25, 27) ? M.kerbRed : M.hull;
  });
}

/** All of it, by name. */
export const FAIR: Readonly<Record<string, () => Volume>> = {
  bigtop: bigTop,
  carousel,
  slide,
  ...Object.fromEntries(BUMPERS.map((_, i) => [`dodgem${i}`, () => dodgem(i)])),
  ...Object.fromEntries(STRIPES.map((_, i) => [`booth${i}`, () => booth(i)])),
  fireworks,
  ...Object.fromEntries(WRAPS.map((_, i) => [`present${i}`, () => present(i)])),
  icevan: iceVan,
  skittle,
};
