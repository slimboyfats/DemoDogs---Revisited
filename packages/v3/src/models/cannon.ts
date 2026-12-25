import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import { Volume } from '../engine/volume';
import { curve, dice, tube, within } from './kit';

/**
 * The cannon in the middle of the stadium: a barrel of black iron that ends in the head of a bulldog,
 * and its open mouth is the muzzle. It is made of parts, as it turns on its base, lifts its barrel and
 * opens its mouth: the round `base` stands on the ground and never turns, the `mount` turns on that,
 * the `barrel` hangs in it, and on the barrel hang the lower jaw and the ears.
 */

/** How big its blocks are. */
export const IRON = 2;
/** How far the base reaches from its middle and how high it is; how high up the barrel hangs; how far
 * it is from there to where the mouth begins and to the tip of the nose; and how wide the mouth is.
 * All of it in blocks of the world. */
export const CANNON = { r: 62, floor: 16, hangs: 62, mouth: 62, nose: 112, bore: 21 } as const;

/** Where the barrel hangs in its own blocks, where the jaw hangs on it, and where an ear does. */
const AXLE: Vec3 = [30, 25, 22];
const JAW: Vec3 = [60, 25, 13];
const EAR: Vec3 = [57, 13, 40];

/** Whose place in its own blocks is what turns about what. */
export const PIVOTS = {
  barrel: AXLE,
  jaw: [2, 17, 10] as Vec3,
  ear: [5, 9, 13] as Vec3,
  mount: [29, 24, 0] as Vec3,
  base: [31, 31, 0] as Vec3,
} as const;
/** Where on the barrel those hang, from where it hangs itself. */
export const HANGS = {
  jaw: [JAW[0] - AXLE[0], 0, JAW[2] - AXLE[2]] as Vec3,
  ear: [EAR[0] - AXLE[0], AXLE[1] - EAR[1], EAR[2] - AXLE[2]] as Vec3,
} as const;

/** How thick the barrel is along its length. */
const THICK = curve([
  [3, 7],
  [7, 13],
  [12, 16],
  [40, 15],
  [54, 13.5],
]);

const ball = (dx: number, dy: number, dz: number, a: number, b: number, c: number): number =>
  Math.hypot(dx / a, dy / b, dz / c);

/** The barrel with its bands, its collar full of spikes, and the head but for the lower jaw. */
export function barrel(): Volume {
  const v = new Volume(88, 50, 54);
  const [, cy, cz] = AXLE;
  v.shape(
    (x, y, z) => {
      const [dy, dz] = [y - cy, z - cz];
      const d = Math.hypot(dy, dz);
      // the bands round it stand out
      const band = within(x, 10, 13) || within(x, 24, 27) || within(x, 38, 41);
      if (d > THICK(x) + (band ? 1.6 : 0)) return 0;
      if (band) return M.brass;
      if (x < 7) return M.brass;
      return M.coal;
    },
    [3, 0, 0, 54, 50, 54],
  );
  // it has a tail, as every dog does: a stub of one, that sticks up
  tube(v, [5, cy, cz], [1.5, cy, cz + 9], 2.6, M.coal);
  tube(v, [1.5, cy, cz + 9], [1.5, cy, cz + 11], 2.6, M.white);
  // a bone on both sides
  for (const s of [-1, 1])
    v.shape(
      (x, y, z, was) => {
        const [dy, dz] = [y - cy, z - cz];
        if (dy * s < 0 || Math.hypot(dy, dz) < THICK(x) - 1.1 || !was || was === M.brass)
          return was;
        const [u, w] = [Math.abs(x - 32.5), Math.abs(dz - 0.5)];
        const is = (u < 3 && w < 1.2) || Math.hypot(u - 3.4, w - 1.5) < 1.7;
        return is ? M.white : was;
      },
      [27, 0, 8, 38, 50, 38],
    );
  // the collar
  v.shape(
    (x, y, z, was) => {
      const [dy, dz] = [y - cy, z - cz];
      const d = Math.hypot(dy, dz);
      if (d < 17 && d > 12) return within(x, 45, 46) || x > 50 ? M.redDark : M.red;
      if (d < 17) return was;
      const a = (Math.atan2(dz, dy) / (Math.PI * 2) + 1) * 12;
      const off = Math.abs(a - Math.round(a)) * ((Math.PI * 2) / 12) * d;
      const thick = (22 - d) * 0.5;
      return off < thick && Math.abs(x - 48) < thick ? M.chrome : 0;
    },
    [45, 0, 0, 51, 50, 48],
  );
  head(v);
  // the bore, and what one sees in there
  v.shape(
    (x, y, z, was) => {
      const d = Math.hypot(y - cy, z - cz);
      if (d < 10.5) return x < 47 ? (was ? M.seam : 0) : 0;
      return was && d < 12.5 && x < 80 ? (x > 62 ? M.tongue : M.redDark) : was;
    },
    [46, 10, 8, 88, 40, 36],
  );
  // two fangs from the upper lip
  for (const s of [-1, 1])
    for (let k = 0; k < 7; k++) {
      const thin = 2.1 - k * 0.27;
      const at = cy + s * 9.2;
      v.shape(
        (x, y, _, was) => (Math.hypot(x - 80.5, y - at) < thin ? M.white : was),
        [77, Math.floor(at - 3), 27 - k, 85, Math.ceil(at + 3), 28 - k],
      );
    }
  return v;
}

/** Broad and heavy: wrinkles over the eyes, cheeks that hang, a flat black nose. */
function head(v: Volume): void {
  const [, cy, cz] = AXLE;
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - cy);
      const dz = z - cz;
      // the nose
      const nose = ball(x - 83.5, a, dz - 17.5, 4, 6.4, 3.8);
      if (nose < 1) return ball(x - 87, a - 3, dz - 16.6, 2.4, 1.5, 1.5) < 1 ? M.seam : M.black;
      // the cheeks, down to both sides of the mouth
      const cheek = Math.min(
        ball(x - 74, a - 12.5, dz + 1, 10.5, 7, 13),
        ball(x - 73, a, dz - 12.5, 12.5, 15, 8),
      );
      if (cheek < 1) {
        const spot = x > 76 && a > 7 && dice(x / 1.6, y / 1.6, z / 1.6) > 0.93;
        return spot ? M.furDark : M.white;
      }
      // the brow comes down towards the middle: it is not in a good mood
      const brow = dz - (15.5 + a * 0.42);
      if (within(x, 66, 73) && within(a, 2.5, 15) && within(brow, 0, 4)) return M.furDark;
      const skull = ball(x - 60, a, dz - 3, 13.5, 20, 18.5);
      if (skull < 1) {
        if (a < 3.4 && dz > 8) return M.white;
        // the wrinkles
        if (x > 62 && dz > 15 && a > 3.4 && Math.floor(dz + a * 0.3) % 4 === 0) return M.furDark;
        return M.fur;
      }
      return was;
    },
    [46, 2, 2, 88, 48, 50],
  );
}

/** The lower jaw: it sticks out, with its two great teeth over the upper lip. */
export function jaw(): Volume {
  const v = new Volume(32, 34, 24);
  const cy = PIVOTS.jaw[1];
  // the bore goes through above it, so many blocks over where it hangs
  const bore = PIVOTS.jaw[2] + (AXLE[2] - JAW[2]);
  v.shape((x, y, z) => {
    const a = Math.abs(y - cy);
    const d = Math.hypot(y - cy, z - bore);
    const chin = Math.max(ball(x - 13, a, z - 9, 17.5, 15.5, 9), (z - 15) / 1);
    if (chin > 1) return 0;
    if (d < 10.5 + 1.6 && d > 10.5 && z > 6) return a < 6.5 && x > 4 ? M.tongue : M.redDark;
    if (d <= 10.5) return 0;
    return x > 15 || z < 5 ? M.white : M.fur;
  });
  const tooth = (x: number, y: number, z: number, high: number, thick: number): void => {
    for (let k = 0; k < high; k++) {
      const thin = thick * (1 - (k / high) * 0.75);
      v.shape(
        (px, py, _, was) => (Math.hypot(px - x, py - y) < thin ? M.white : was),
        [
          Math.max(0, Math.floor(x - 4)),
          Math.max(0, Math.floor(y - 4)),
          z + k,
          Math.min(v.sx, Math.ceil(x + 4)),
          Math.min(v.sy, Math.ceil(y + 4)),
          z + k + 1,
        ],
      );
    }
  };
  for (const s of [-1, 1]) {
    tooth(26, cy + s * 10.5, 12, 11, 2.7);
    tooth(28.3, cy + s * 6.4, 9, 5, 1.6);
    tooth(29, cy + s * 2.2, 8, 4, 1.5);
  }
  return v;
}

/** An ear, folded over: it hangs at its upper edge. */
export function ear(): Volume {
  const v = new Volume(12, 11, 16);
  return v.shape((x, y, z) => {
    const [px, py] = [PIVOTS.ear[0], PIVOTS.ear[1]];
    const down = PIVOTS.ear[2] - z;
    if (down < -1.6) return 0;
    const wide = 5.4 - Math.max(0, down - 6) * 0.62;
    const out = py - 1 - down * 0.28;
    if (Math.abs(x - px - 0.6 - down * 0.12) > wide || Math.abs(y - out) > 1.7) return 0;
    return y > out + 0.6 ? M.tongue : M.furDark;
  });
}

/** Both its eyes, as they are looked at from the front: lamps, green or red. */
export function eyes(m: number): Volume {
  const v = new Volume(8, 28, 8);
  return v.shape((x, y, z) => {
    const a = Math.abs(y - 14);
    if (ball(x - 2.4, a - 9.4, z - 4, 4, 4, 3.6) > 1) return 0;
    return x > 4.6 && Math.hypot(a - 8.6, z - 3.6) < 1.5 ? M.black : m;
  });
}
/** Where on the barrel they sit, from where it hangs. */
export const EYES: Vec3 = [68 - AXLE[0], -14, 33 - AXLE[2]];

/** What it turns on: two cheeks of red wood with the axle through them. */
export function mount(): Volume {
  const v = new Volume(58, 48, 34);
  const [cx, cy] = PIVOTS.mount;
  const top = CANNON.hangs / IRON;
  // it lies on the base with a plate of its own
  const from = CANNON.floor / IRON;
  v.shape(
    (x, y) => {
      const d = Math.hypot(x - cx, y - cy);
      return d < 24 ? (d > 22.4 ? M.yellowDark : M.steelDark) : 0;
    },
    [0, 0, from, 58, 48, from + 2],
  );
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - cy);
      if (!within(a, 17.6, 22)) return was;
      const u = Math.abs(x - cx);
      const up = z - from;
      // steps up to where the axle lies
      const half = 23 - Math.floor(up / 5.5) * 4.6;
      const cap = Math.hypot(u, z - top);
      if (u > half && cap > 7.4) return was;
      if (cap < 5) return a > 20.6 ? (cap < 2 ? M.gun : M.brass) : M.gun;
      if (cap < 7.4) return M.yellow;
      const edge = u > half - 1.6 || within(up % 5.5, 4.4, 5.5);
      return edge ? M.yellow : M.red;
    },
    [0, 0, from, 58, 48, 34],
  );
  return v;
}

/** What stands on the ground: a round block of iron with a striped rim, bolted down. */
export function base(): Volume {
  const v = new Volume(62, 62, 8);
  const c = 31;
  return v.shape((x, y, z) => {
    const [dx, dy] = [x - c, y - c];
    const d = Math.hypot(dx, dy);
    const a = (Math.atan2(dy, dx) / (Math.PI * 2) + 1) * 16;
    if (z < 5) {
      if (d > 31) return 0;
      if (d > 27.4) return Math.floor(a + z * 0.12) % 2 ? M.yellow : M.black;
      return M.steelDark;
    }
    if (d > 27) return 0;
    const off = Math.abs(a - Math.round(a)) * ((Math.PI * 2) / 16) * d;
    if (z > 7) return d > 24.4 && Math.hypot(off, d - 25.7) < 1 ? M.chrome : d > 24.4 ? M.steel : 0;
    return z > 6 ? M.steel : M.steelDark;
  });
}

/** All of it, by name. */
export const BARK: Readonly<Record<string, () => Volume>> = {
  'cannon-base': base,
  'cannon-mount': mount,
  'cannon-barrel': barrel,
  'cannon-jaw': jaw,
  'cannon-ear': ear,
  'cannon-eyes-go': () => eyes(M.signalGo),
  'cannon-eyes-hot': () => eyes(M.signalRed),
};
/** And how big its blocks are. */
export const BARKS: Readonly<Record<string, number>> = Object.fromEntries(
  Object.keys(BARK).map((name) => [name, IRON]),
);
