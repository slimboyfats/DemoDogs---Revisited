import { sq } from '../engine/exact';
import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import { Volume } from '../engine/volume';
import { curve, dice, tube, within } from './kit';

/**
 * What swims under the ice: a catfish as long as seven cars, with the ears and the eyes of a cat and
 * a mouth that takes a car in one bite. It is a few pieces that hang on one another, so that it can
 * wind as it swims (game/catfish-look.ts); and the bait, and the poles that hang over the hole in the
 * middle of the lake.
 */

/** How big the blocks of it are, of the bait and of the poles. */
export const COD = 4.2;
export const HOOKED = {
  'cod-head': COD,
  'cod-jaw': COD,
  'cod-body': COD,
  'cod-tail': COD,
  'cod-fluke': COD,
  'cod-fin': COD,
  'bait-poles': 4,
  'bait-pole': 4,
  bait: 1.7,
} as const;

/** How long each of its pieces is, and how broad the volume it is cut from. Its head looks to +x and
 * its neck is where x is 0; the others hang on the one before them by where x is most. */
export const COD_HEAD = { long: 34, wide: 52, high: 30, mid: 26 } as const;
export const COD_JAW = { long: 29, wide: 30, high: 12, mid: 15, hinge: 9 } as const;
export const COD_BODY = { long: 30, wide: 28, high: 40, mid: 14 } as const;
export const COD_TAIL = { long: 24, wide: 20, high: 24, mid: 10 } as const;
export const COD_FLUKE = { long: 22, wide: 6, high: 34, mid: 3 } as const;
export const COD_FIN = { long: 20, wide: 24, high: 4 } as const;
/** How high up in each of them the line lies that they hang on one another by. */
export const SPINE = 11;

/** Its skin: dark, with lighter clouds in it. */
function skin(x: number, y: number, z: number, own: number): number {
  const t = dice(x / 5, y / 5, z / 5 + own) * 0.7 + dice(x / 2, y / 2, z / 2 + own) * 0.3;
  return t > 0.7 ? M.codLight : t > 0.4 ? M.cod : M.codDark;
}

/** Rows of spots that glow, along its back on both sides. */
const spot = (x: number, a: number, each: number, at: number): boolean =>
  Math.hypot((((x % each) + each) % each) - each / 2, a - at) < 1.3;

const half = curve([
  [0, 11.5],
  [8, 13],
  [18, 13.6],
  [26, 11.4],
  [31, 6.4],
  [33.4, 0.5],
]);
const crown = curve([
  [0, 20],
  [12, 19.4],
  [22, 15.6],
  [30, 12],
  [34, 10],
]);

/** The head without the lower jaw: its mouth is red inside, with teeth all along it. */
export function codHead(): Volume {
  const { long, wide, high, mid } = COD_HEAD;
  const v = new Volume(long, wide, high);
  const gums = COD_JAW.hinge;
  v.shape((x, y, z) => {
    const a = Math.abs(y - mid);
    const [w, top] = [half(x), crown(x)];
    // teeth hang down from the edge of it
    if (z < gums) {
      if (x < 8 || z < 4) return 0;
      const rim = w - a;
      const each = Math.abs((((x + a * 0.8) / 3) % 1) - 0.5) * 2;
      return within(rim, 0.6, 2.6) && z > 4 + each * 4 ? M.white : 0;
    }
    // round above, flat below
    const up = (z - gums) / (top - gums);
    if (up > 1 || a > w * Math.sqrt(1 - sq(Math.max(0, up)) * 0.86)) return 0;
    if (z < gums + 1.4) return a < w - 2 ? M.red : M.codBelly;
    if (z < gums + 3 && a > w - 2.6) return M.codBelly;
    if (up > 0.5 && x < 14 && spot(x, a, 7, 4)) return M.codSpot;
    return skin(x, y, z, 1);
  });
  // the eyes of a cat, far out to its sides, and a brow over them
  for (const s of [-1, 1]) {
    const y = mid + s * 9.6;
    v.shape(
      (px, py, pz, was) => {
        const far = Math.hypot(px - 19.5, py - y, pz - 16);
        if (far > 4.3) return was;
        const out = (py - y) * s + (pz - 16) * 0.5 + (px - 19.5) * 0.4;
        if (out < 0.4) return M.codDark;
        return Math.abs(px - 20.2 - (pz - 16) * 0.15) < 0.95 ? M.black : M.catEye;
      },
      [14, Math.floor(y - 5), 11, 25, Math.ceil(y + 5), 21],
    );
    // its ears
    v.shape(
      (px, py, pz, was) => {
        const up = (pz - 17) / 12;
        const [u, w] = [Math.abs(px - 6.5 + up * 3), Math.abs(py - mid - s * (7.6 + up * 2))];
        if (up < 0 || up > 1 || w > 5.4 * (1 - up) + 0.5 || u > 1.9) return was;
        return px > 6.5 - up * 3 && w < 3.2 * (1 - up) ? M.catPink : M.codDark;
      },
      [0, 0, 17, 12, wide, high],
    );
    // whiskers: out to the side and back
    const at: Vec3[] = [
      [28, mid + s * 9, 11],
      [24, mid + s * 17, 12],
      [14, mid + s * 22, 11],
      [2, mid + s * 24, 9],
    ];
    for (let i = 0; i < 3; i++) tube(v, at[i]!, at[i + 1]!, 1.5 - i * 0.24, M.codLight, true);
    tube(v, [30, mid + s * 6, 10], [33, mid + s * 13, 9], 1.1, M.codLight, true);
    tube(v, [33, mid + s * 13, 9], [27, mid + s * 21, 7], 0.9, M.codLight, true);
  }
  // two holes for a nose
  for (const y of [mid - 3, mid + 2]) v.box(30, y, 12, 31, y + 1, 14, M.black);
  return v;
}

/** Its lower jaw, hinged where x is 0: teeth, and a tongue. */
export function codJaw(): Volume {
  const { long, wide, high, mid, hinge } = COD_JAW;
  const v = new Volume(long, wide, high);
  return v.shape((x, y, z) => {
    const a = Math.abs(y - mid);
    const w = half(x + 3.4) - 0.6;
    const rim = w - a;
    if (rim < 0) return 0;
    if (z >= hinge - 1) {
      const each = Math.abs((((x + a * 0.8) / 3 + 0.5) % 1) - 0.5) * 2;
      return within(rim, 1, 3) && x > 7 && z < hinge + 3 - each * 4 ? M.white : 0;
    }
    // a bowl, deeper in the middle
    const low = 1 + sq(a / w) * 4 + (x / long) * 1.6;
    if (z < low) return 0;
    if (rim > 2.4 && z > low + 2) {
      if (a < 4.6 && x < 21 && z < hinge - 1.4) return M.catPink;
      return z < low + 3 ? M.redDark : 0;
    }
    return z > hinge - 2.4 ? M.codBelly : z > hinge - 4 ? M.cod : M.codBelly;
  });
}

/** Its body, with a sail on its back that cuts through the ice. */
export function codBody(): Volume {
  const { long, wide, high, mid } = COD_BODY;
  const v = new Volume(long, wide, high);
  const [w, h] = [
    curve([
      [0, 8.6],
      [14, 11.6],
      [30, 11.6],
    ]),
    curve([
      [0, 7],
      [14, 9.4],
      [30, 9.6],
    ]),
  ];
  return v.shape((x, y, z) => {
    const a = Math.abs(y - mid);
    const [u, q] = [a / w(x), (z - SPINE) / h(x)];
    if (Math.hypot(u, q) < 1) {
      if (q < -0.45) return M.codBelly;
      if (q > 0.35 && spot(x, a, 7.5, 4.4)) return M.codSpot;
      return skin(x, y, z, 2);
    }
    // the sail: high in front, a spine every few blocks, cut out between them
    const up = z - SPINE - h(x) + 1;
    if (a > 1.6 || up < 0 || x < 2 || x > 27) return 0;
    const ray = ((x + up * 0.34) % 5) / 5;
    const top = (x < 21 ? 4 + x * 0.86 : 22 - (x - 21) * 2.6) - Math.sin(ray * Math.PI) * 3.4;
    if (up > top) return 0;
    return ray < 0.24 ? M.codLight : a < 1 ? M.catPink : 0;
  });
}

/** The thin part before its tail. */
export function codTail(): Volume {
  const { long, wide, high, mid } = COD_TAIL;
  const v = new Volume(long, wide, high);
  return v.shape((x, y, z) => {
    const t = x / long;
    const [w, h] = [3 + t * 5.6, 3.4 + t * 3.6];
    const a = Math.abs(y - mid);
    const q = (z - SPINE) / h;
    if (Math.hypot(a / w, q) < 1) {
      if (q < -0.5) return M.codBelly;
      return q > 0.3 && spot(x, a, 8, 2.6 + t) ? M.codSpot : skin(x, y, z, 3);
    }
    const up = z - SPINE - h + 1;
    return a < 1 && up >= 0 && up < 5 - Math.abs(x - 12) * 0.5 ? M.codLight : 0;
  });
}

/** The fin it drives itself on with: upright, cut in two. */
export function codFluke(): Volume {
  const { long, wide, high, mid } = COD_FLUKE;
  const v = new Volume(long, wide, high);
  return v.shape((x, y, z) => {
    const a = Math.abs(y - mid);
    const back = long - x;
    const up = Math.abs(z - SPINE - 5);
    if (a > (back < 6 ? 2.4 : 1.5)) return 0;
    const most = 3 + back * 0.68;
    if (up > most || back > 11 + up * 0.72) return 0;
    const ray = Math.floor((up / (back + 3)) * 9) % 2;
    return a < 1 ? (ray ? M.catPink : M.codLight) : ray ? 0 : M.cod;
  });
}

/** One of the two at its sides, the one to its left; it hangs on by where y is 0. */
export function codFin(): Volume {
  const { long, wide, high } = COD_FIN;
  const v = new Volume(long, wide, high);
  return v.shape((x, y, z) => {
    const t = y / wide;
    const front = long - 1 - t * t * 11;
    const back = 9 - t * 9 + Math.abs((((x + y * 1.3) / 5) % 1) - 0.5) * 3 * t;
    if (x > front || x < back || Math.abs(z - 2) > 1.6 - t) return 0;
    return Math.floor((x + y * 1.3) / 5) % 2 ? M.codLight : M.cod;
  });
}

// ---- what it comes for

export const BAIT = { long: 30, wide: 12, high: 20 } as const;

/** A fat golden fish with a hook in its mouth, its nose to +x. */
export function bait(): Volume {
  const { long, wide, high } = BAIT;
  const v = new Volume(long, wide, high);
  const [c, h] = [wide / 2, 9];
  v.shape((x, y, z) => {
    const a = Math.abs(y - c);
    const far = Math.hypot((x - 18) / 9.4, a / 5.2, (z - h) / 7);
    if (far < 1) {
      if (x > 23 && Math.hypot(x - 23.6, z - h - 2) < 1.5 && a > 2) return M.black;
      if (x > 26 && z < h && z > h - 2) return M.kerbRed;
      if (z < h - 3) return M.goldLight;
      return Math.floor((x + z * 0.4) / 3) % 3 === 0 ? M.yellow : M.gold;
    }
    // the tail and the fins, red
    const up = z - h;
    if (
      a < 1.2 &&
      x < 11 &&
      Math.abs(up) < 2 + (11 - x) * 0.62 &&
      x > 1 + Math.max(0, 4 - Math.abs(up)) * 0.8
    )
      return Math.floor(up + 20) % 3 ? M.kerbRed : M.yellow;
    if (a < 1.2 && within(up, 5, 10) && within(x, 11 + (up - 5) * 0.6, 21 - (up - 5) * 0.9))
      return Math.floor(x) % 3 ? M.kerbRed : M.yellow;
    return a > 4 && a < 6 && within(x, 13, 18) && within(up, -3, 0) ? M.kerbRed : 0;
  });
  return v;
}

export const POLES = { wide: 40, high: 46 } as const;

/** Which way the foot of one of the three poles is from the middle. */
export const poleAt = (k: number): number => (k / 3) * Math.PI * 2 + 0.5;

/** One of them, from its foot in the snow up to where they are tied together. */
function pole(v: Volume, k: number): Volume {
  const { wide, high } = POLES;
  const c = wide / 2;
  const a = poleAt(k);
  const foot: Vec3 = [c + Math.cos(a) * 17, c + Math.sin(a) * 17, 0];
  const top: Vec3 = [c - Math.cos(a) * 2.4, c - Math.sin(a) * 2.4, high - 1];
  tube(v, foot, top, 1.5, M.wood);
  // painted red and white low down, so that nobody runs into them
  v.paint((x, y, z, was) =>
    was === M.wood && z < 16 ? (Math.floor(z / 4) % 2 ? M.white : M.kerbRed) : was,
  );
  const [x, y] = [Math.floor(foot[0]), Math.floor(foot[1])];
  return v.box(x - 2, y - 2, 0, x + 3, y + 3, 2, M.snow);
}

const poles = (): Volume => new Volume(POLES.wide, POLES.wide, POLES.high);

/** Three long poles tied together at the top, and a rope with a hook down from there. */
export function baitPoles(): Volume {
  const { wide, high } = POLES;
  const v = poles();
  const c = wide / 2;
  for (let k = 0; k < 3; k++) pole(v, k);
  v.rod(2, high - 9, high - 5, c, c, 3, M.yellow);
  v.rod(2, 25, high - 6, c, c, 0.7, M.cream);
  v.rod(2, 23, 25, c, c, 1.4, M.steel);
  return v;
}

/** One block of the line it hangs on: as long as it has to be. */
const line = (): Volume => new Volume(1, 1, 1).shape(() => M.cream);

export const ANGLING: Readonly<Record<string, () => Volume>> = {
  'cod-head': codHead,
  'cod-jaw': codJaw,
  'cod-body': codBody,
  'cod-tail': codTail,
  'cod-fluke': codFluke,
  'cod-fin': codFin,
  bait,
  'bait-poles': baitPoles,
  // the first of them by itself, as they fly apart
  'bait-pole': () => pole(poles(), 0),
  'bait-line': line,
};
