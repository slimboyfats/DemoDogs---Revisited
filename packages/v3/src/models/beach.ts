import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import { Volume } from '../engine/volume';
import { dice, tube, within } from './kit';
import { fan, FANS } from './trackside';
import { star } from './wheel';

/**
 * What stands on the beach the fair is on: palms, castles of sand, parasols with a towel under them,
 * huts in stripes, and a roller coaster that goes by behind the grandstands, in pieces, with the
 * train that runs on it.
 */

/** How big the blocks of those are that have bigger ones. */
export const BEACH = { palm: 3, sandcastle: 2, hut: 2, coaster: 3 } as const;

const TURN = Math.PI * 2;

// ---- palms

const FRONDS = [M.leafDark, M.leaf, M.leafLight, M.leafPale] as const;

/** A palm: its trunk leans over and up again, and long leaves hang down from its top all round. */
export function palm(i: number): Volume {
  const n = 30;
  const high = 26 + i * 4;
  const v = new Volume(n, n, high + 9);
  const c = n / 2;
  const lean = 5 - i * 1.5;
  /** Where its trunk is at a height. */
  const at = (z: number): number => {
    const t = z / high;
    return c - lean / 2 + lean * t * t;
  };
  const top = at(high);
  // the leaves first, so that the trunk goes up into them
  const leaves = 9;
  for (let k = 0; k < leaves; k++) {
    const a = ((k + dice(i, k) * 0.5) / leaves) * TURN + i;
    const [s, t] = [Math.cos(a), Math.sin(a)];
    const long = 11.5 + dice(i, k, 2) * 2.5;
    const up = 0.5 + dice(i, k, 3) * 0.35;
    for (let d = 0.4; d < long; d += 0.4) {
      const k1 = d / long;
      const z = high + 1.2 + d * up - d * d * 0.088;
      const wide = 1.9 * Math.sqrt(Math.max(0, 1 - k1 * k1)) * Math.min(1, 0.4 + k1 * 3);
      for (let w = -wide; w <= wide; w += 0.5) {
        const [x, y] = [top + s * d - t * w, c + t * d + s * w];
        const low = z - Math.abs(w) * 0.55;
        // it is cut into fingers at its edge
        if (Math.abs(w) > 1 && Math.floor(d * 1.3) % 3 === 0) continue;
        const tone = 1.1 + (1 - k1) * 0.8 - Math.abs(w) * 0.35 + dice(x, y, low) * 1.3;
        v.set(
          Math.floor(x),
          Math.floor(y),
          Math.floor(low),
          FRONDS[Math.max(0, Math.min(3, Math.floor(tone)))]!,
        );
      }
    }
  }
  v.shape((x, y, z, was) => {
    if (z > high + 1) return was;
    const far = Math.max(Math.abs(x - at(z)), Math.abs(y - c));
    const wide = z < 2 ? 2 : 1.5;
    if (far < wide) return Math.floor(z) % 3 ? M.bark : M.barkDark;
    // nuts under the leaves
    if (within(z, high - 1.6, high) && far < 2.6 && dice(x, y, 7) > 0.45) return M.leather;
    return was;
  });
  return v;
}

// ---- in the sand

/** A castle of sand: four towers with a wall between them, a keep in its middle, flags of paper. */
export function sandcastle(): Volume {
  const n = 46;
  const v = new Volume(n, n, 34);
  const c = n / 2;
  const tone = (x: number, y: number, z: number): number =>
    dice(x / 2, y / 2, z) > 0.8 ? M.beachDark : z % 5 < 1 ? M.beachDark : M.beach;
  /** A tower: how far it is from its middle, how broad, how high, with teeth round its top. */
  const tower = (far: number, a: number, z: number, r: number, high: number): boolean => {
    if (z > high) return z < high + 2 && within(far, r - 2, r) && (((a * 6) % 1) + 1) % 1 < 0.55;
    return far < r + (z < 3 ? (3 - z) * 0.6 : 0);
  };
  v.shape((x, y, z) => {
    const [dx, dy] = [x - c, y - c];
    const [a, b] = [Math.abs(dx), Math.abs(dy)];
    const [u, w] = [a - 15.5, b - 15.5];
    if (tower(Math.hypot(u, w), Math.atan2(w, u) / TURN, z, 6, 17)) return tone(x, y, z);
    const mid = Math.hypot(dx, dy);
    if (tower(mid, Math.atan2(dy, dx) / TURN, z, 8.5, 23)) {
      // a door, and windows
      if (mid > 6.4 && Math.min(a, b) < 2.4 && z < 6) return M.beachDeep;
      if (mid > 7.4 && Math.min(a, b) < 1 && within(z, 13, 17)) return M.beachDeep;
      return tone(x, y, z);
    }
    const wall = Math.max(a, b);
    if (within(wall, 13, 17.5) && Math.min(a, b) < 13) {
      if (z < 9) return Math.min(a, b) < 3 && z < 6 && b < a ? 0 : tone(x, y, z);
      if (z < 11 && wall > 15.5 && Math.floor(Math.min(a, b) / 2) % 2) return tone(x, y, z);
    }
    // shells pressed into the ground before it
    if (z < 1 && Math.max(a, b) < 21) return dice(x, y) > 0.985 ? M.white : M.beachDark;
    return 0;
  });
  const flags = [M.kerbRed, M.teal, M.yellow, M.lime, M.kerbRed] as const;
  [
    [-15.5, -15.5, 17],
    [15.5, -15.5, 17],
    [-15.5, 15.5, 17],
    [15.5, 15.5, 17],
    [0, 0, 23],
  ].forEach(([a, b, z], k) => {
    const [x, y] = [Math.floor(c + a!), Math.floor(c + b!)];
    v.box(x, y, z!, x + 1, y + 1, z! + 10, M.wood);
    v.box(x + 1, y, z! + 6, x + 6, y + 1, z! + 10, flags[k]!);
    v.set(x + 5, y, z! + 7, 0);
    v.set(x + 5, y, z! + 8, 0);
  });
  return v;
}

const SHADES = [
  [M.kerbRed, M.white, M.sky],
  [M.teal, M.white, M.coral],
  [M.yellow, M.white, M.pink],
  [M.lime, M.white, M.butter],
] as const;
export const PARASOLS = SHADES.length;

/** A parasol, a towel in its shade, and a ball. */
export function parasol(i: number): Volume {
  const n = 44;
  const [paint, light, towel] = SHADES[i]!;
  const v = new Volume(n, n, 41);
  const c = n / 2;
  v.box(c - 7, 3, 0, c + 7, 33, 1, towel);
  for (let y = 5; y < 33; y += 7) v.box(c - 7, y, 0, c + 7, y + 2, 1, M.white);
  v.rod(2, 0, 40, c, c, 1.2, M.white);
  v.shape(
    (x, y, z) => {
      const [dx, dy] = [x - c, y - c];
      const far = Math.max(Math.abs(dx), Math.abs(dy), (Math.abs(dx) + Math.abs(dy)) * 0.7071);
      const out = (h: number): number =>
        h > 39 ? 0 : 20.5 * Math.sqrt(Math.max(0, (39 - h) / 11));
      if (z < 28) return 0;
      if (far > out(z) || far < out(z + 1) - 1.2) return Math.hypot(dx, dy) < 1.2 ? M.white : 0;
      return Math.floor((Math.atan2(dy, dx) / TURN + 1) * 8) % 2 ? light : paint;
    },
    [0, 0, 28, n, n, 41],
  );
  v.shape(
    (x, y, z, was) => {
      const [dx, dy, q] = [x - 8, y - 35, z - 5];
      if (Math.hypot(dx, dy, q) > 5) return was;
      const k = Math.floor((Math.atan2(dy, dx) / TURN + 1) * 6) % 3;
      return q > 4 ? M.white : [M.kerbRed, M.white, M.teal][k]!;
    },
    [2, 29, 0, 14, 41, 11],
  );
  return v;
}

const HUTS = [
  [M.mint, M.white, M.kerbRed],
  [M.butter, M.white, M.teal],
  [M.pink, M.white, M.kerbRed],
  [M.mint, M.white, M.pink],
] as const;
export const HUT = { long: 26, wide: 24, high: 34 } as const;
export const HUTTED = HUTS.length;

/** A beach hut in stripes, its door to the front, where x is greatest, and a star over that. */
export function hut(i: number): Volume {
  const { long, wide, high } = HUT;
  const [paint, light, roof] = HUTS[i]!;
  const v = new Volume(long, wide, high);
  const d = wide / 2;
  v.shape((x, y, z) => {
    const b = Math.abs(y - d);
    // it stands on short legs, with a step before it
    if (z < 2)
      return b > 7 && (x < 5 || within(x, 17, 21)) ? M.woodDark : x > 22 && b < 5 ? M.wood : 0;
    if (z < 3) return x < 23 && b < 10.5 ? M.wood : 0;
    const eave = 19 + (10.5 - b) * 1.05;
    if (within(z, eave, eave + 1.9) && b < 12 && x < 24.5) return roof;
    if (z > eave || b > 10 || !within(x, 1, 22)) return 0;
    const skin = b > 8.6 || x < 2.4 || x > 20.6;
    if (!skin) return 0;
    if (x > 20.6) {
      if (star(y - d, z - 23, 3.6)) return x > 21 ? roof : light;
      if (b < 4 && z < 17) {
        if (b > 3 || z > 16) return light;
        return within(y - d, 1, 2) && within(z, 9, 10) ? M.brass : roof;
      }
    }
    if (within(z, 9, 14) && within(x, 8, 14) && b > 8.6)
      return within(z, 10, 13) && within(x, 9, 13) ? M.glassHi : light;
    return Math.floor((b > 8.6 ? x : y) / 3) % 2 ? light : paint;
  });
  return v;
}

// ---- the roller coaster

/** So many pieces make it up, each so long, deep and high; in its own blocks. */
export const COASTER = { pieces: 8, long: 84, deep: 30, high: 84 } as const;
const ALL = COASTER.pieces * COASTER.long;

/** How high its line goes, one point after another along it; between two of them it is a curve that
 * is level at both. */
const HILLS = [
  [0, 9],
  [36, 9],
  [138, 74],
  [158, 74],
  [216, 14],
  [272, 58],
  [330, 12],
  [452, 10],
  [512, 44],
  [560, 12],
  [600, 26],
  [640, 9],
  [ALL, 9],
] as const;
/** Where it goes over once, and how big that loop is. */
const LOOP = { x: 392, r: 21 } as const;

const line = (x: number): number => {
  for (let i = 1; i < HILLS.length; i++) {
    const [a, b] = [HILLS[i - 1]!, HILLS[i]!];
    if (x > b[0]) continue;
    const t = (x - a[0]) / (b[0] - a[0]);
    return a[1] + (b[1] - a[1]) * t * t * (3 - 2 * t);
  }
  return HILLS.at(-1)![1];
};

/** A place on its line: where, how high, how far to the side, and how steep it is there. */
interface On {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly a: number;
}

/** The whole line, a point a block. */
export const RAILS: readonly On[] = (() => {
  const out: On[] = [];
  const climb = (x: number): number => Math.atan2(line(x + 0.5) - line(x - 0.5), 1);
  /** How far aside it is so that it does not run into itself in the loop. */
  const aside = (x: number): number => {
    const t = Math.max(0, Math.min(1, (x - LOOP.x + 40) / 40));
    const u = Math.max(0, Math.min(1, (x - LOOP.x) / 40));
    const s = (k: number): number => k * k * (3 - 2 * k);
    return x < LOOP.x ? -3.5 * s(t) : 3.5 * (1 - s(u));
  };
  let x = 0;
  while (x < LOOP.x) {
    const a = climb(x);
    out.push({ x, y: aside(x), z: line(x), a });
    x += Math.cos(a);
  }
  const foot = line(LOOP.x);
  const n = Math.round(LOOP.r * TURN);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TURN;
    out.push({
      x: LOOP.x + Math.sin(a) * LOOP.r,
      y: -3.5 + (7 * i) / n,
      z: foot + (1 - Math.cos(a)) * LOOP.r,
      a,
    });
  }
  x = LOOP.x;
  while (x < ALL) {
    const a = climb(x);
    out.push({ x, y: aside(x), z: line(x), a });
    x += Math.cos(a);
  }
  return out;
})();

/** One piece of it: two rails on ties, trestles under them, and at both its ends a tunnel. */
export function coaster(i: number): Volume {
  const { long, deep, high, pieces } = COASTER;
  const v = new Volume(long, deep, high);
  const x0 = i * long;
  const d = deep / 2;
  // what holds it up, but for where it goes over
  for (let k = Math.floor(x0 / 14); k * 14 < x0 + long + 14; k++) {
    const at = k * 14 + 7;
    if (Math.abs(at - LOOP.x) < LOOP.r - 4) continue;
    const [x, top] = [at - x0, line(at) - 1];
    const out = 3 + top * 0.13;
    const side = at > LOOP.x - 40 && at < LOOP.x ? -2 : at >= LOOP.x && at < LOOP.x + 40 ? 2 : 0;
    for (const s of [-1, 1]) {
      tube(v, [x, d + side + s * 2.4, top], [x, d + s * out, 0], 1, M.white);
      // braces to the next one
      for (let z = 12; z + 14 < Math.min(top, line(at + 14) - 1); z += 16) {
        const w = (h: number): number => d + s * (2.4 + ((top - h) / top) * (out - 2.4));
        tube(v, [x, w(z), z], [x + 14, w(z + 14), z + 14], 0.72, M.white, true);
      }
    }
    for (let z = 12; z < top - 4; z += 16) {
      const w = 2.4 + ((top - z) / top) * (out - 2.4);
      tube(v, [x, d - w, z], [x, d + w, z], 0.72, M.white, true);
    }
  }
  // the loop hangs in a frame of its own
  const { r } = LOOP;
  const foot = line(LOOP.x);
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      const at = LOOP.x + s * (r + 7) - x0;
      tube(v, [at, d + t * 8, 0], [LOOP.x + s * 7 - x0, d + t * 5, foot + r * 2], 1.2, M.white);
    }
  tube(
    v,
    [LOOP.x - 9 - x0, d - 5, foot + r * 2 + 1],
    [LOOP.x + 9 - x0, d - 5, foot + r * 2 + 1],
    1,
    M.white,
  );
  tube(
    v,
    [LOOP.x - 9 - x0, d + 5, foot + r * 2 + 1],
    [LOOP.x + 9 - x0, d + 5, foot + r * 2 + 1],
    1,
    M.white,
  );
  // the line itself
  for (const [k, p] of RAILS.entries()) {
    const x = p.x - x0;
    if (x < -3 || x > long + 3) continue;
    const [c, s] = [Math.cos(p.a), Math.sin(p.a)];
    const put = (w: number, up: number, m: number): void => {
      v.set(Math.floor(x - s * up), Math.floor(d + p.y + w), Math.floor(p.z + c * up), m);
    };
    for (const w of [-2.5, 2.4]) {
      put(w, 0.5, M.kerbRed);
      put(w, -0.5, M.kerbRed);
    }
    if (k % 4 === 0) for (let w = -2; w <= 2; w++) put(w, -0.6, M.yellow);
  }
  // a tent over each end, that the train comes out of and goes into
  const end = i === 0 ? 0 : i === pieces - 1 ? long - 26 : -1;
  if (end >= 0)
    v.shape(
      (x, y, z, was) => {
        const b = Math.abs(y - d);
        const out = z < 18 ? 13 : 13 - (z - 18) * 1.05;
        if (b > out) return was;
        const mouth = i === 0 ? x > end + 25 : x < end + 1;
        const stripe = Math.floor(x / 4) % 2 ? M.white : M.blue;
        if (mouth && b < 8.5 && z < 24 - b * 0.4)
          return b > 7.4 || z > 22.8 - b * 0.4 ? M.yellow : was;
        if (b > out - 1.4 || mouth) return mouth && z < 18 ? M.white : stripe;
        return z > 26 ? stripe : M.black;
      },
      [end, 0, 0, end + 26, deep, 32],
    );
  return v;
}

/** One car of the train that runs on it, two dogs in it with their paws up. */
export function coasterCar(): Volume {
  const v = new Volume(34, 24, 34);
  const d = 12;
  v.shape((x, y, z) => {
    const b = Math.abs(y - d);
    if (z < 3) return within(b, 6, 9) && (within(x, 5, 10) || within(x, 24, 29)) ? M.gun : 0;
    const nose = x > 26 ? 13 - (x - 26) * 0.9 : x < 4 ? 17 : 12;
    if (z > nose || b > 11 - (x > 28 ? (x - 28) * 0.8 : 0)) return 0;
    if (within(x, 6, 26) && b < 9.4 && z > 5) return 0;
    if (within(z, 7, 9)) return M.yellow;
    return z < 5 ? M.redDark : M.kerbRed;
  });
  const f = [FANS[0]!, FANS[2]!].map((look, k) => fan(look, k ? M.blue : M.yellow, true));
  f.forEach((dog, k) => {
    for (let z = 4; z < dog.sz; z++)
      for (let y = 0; y < dog.sy; y++)
        for (let x = 0; x < dog.sx; x++) {
          const m = dog.get(x, y, z);
          if (m) v.set(8 + k * 9 + x, 6 + y, z + 3, m);
        }
  });
  return v;
}

/** Where on its line the train is after so many blocks of it: a point of `RAILS`. */
export const railed = (far: number): On =>
  RAILS[Math.max(0, Math.min(RAILS.length - 1, Math.floor(far)))]!;

/** The way a car there stands: how it leans back or forward. */
export const pitched = (p: On): Vec3 => [Math.cos(p.a), 0, Math.sin(p.a)];

/** All of it, by name. */
export const SEASIDE: Readonly<Record<string, () => Volume>> = {
  ...Object.fromEntries([0, 1, 2].map((i) => [`palm${i}`, () => palm(i)])),
  sandcastle,
  ...Object.fromEntries(SHADES.map((_, i) => [`parasol${i}`, () => parasol(i)])),
  ...Object.fromEntries(HUTS.map((_, i) => [`hut${i}`, () => hut(i)])),
  ...Object.fromEntries(
    Array.from({ length: COASTER.pieces }, (_, i) => [`coaster${i}`, () => coaster(i)]),
  ),
  'train-car': coasterCar,
};
