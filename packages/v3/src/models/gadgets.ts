import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { within } from './kit';

/** What is bolted on in an arena, where everybody is after what is on everybody else, and what lies
 * there to fill the tank. All of it is big: whoever has one is to be seen having it. */

/** The great magnet: a horseshoe that stands on its bend, both ends up, on a foot. */
export const MAGNET = { wide: 32, thick: 10, high: 38 } as const;
export function bigMagnet(): Volume {
  const { wide, thick, high } = MAGNET;
  const v = new Volume(thick, wide, high);
  const [cx, cy, cz] = [thick / 2, wide / 2, 20];
  v.shape((x, y, z) => {
    const [a, dy, dz] = [Math.abs(x - cx), Math.abs(y - cy), z - cz];
    if (z < 5) {
      // the foot, and the bolts in it
      if (z < 2) return a < 4.6 && dy < 7 ? (dy > 5 && a < 1.4 ? M.brass : M.gun) : 0;
      return Math.hypot(a, dy) < 2.6 ? M.steelDark : 0;
    }
    const r = dz < 0 ? Math.hypot(dy, dz) : dy;
    if (!within(r, 7, 15.6)) return 0;
    // its edges a little rounder than a box
    if (a > 4 && (r < 8 || r > 14.6)) return 0;
    if (z > high - 11) return z > high - 1.2 ? M.chrome : a > 4 ? M.bone : M.white;
    if (z > high - 12) return M.steelDark;
    return a > 4 || r > 14.8 ? M.redDark : within(r, 9, 10.4) && a > 3 ? M.coral : M.red;
  });
  return v;
}

/** The great prize: a golden bone that stands on end, in blocks as big as a tree's. */
export const PRIZE = { wide: 42, deep: 16, high: 66 } as const;
export const PRIZED: Readonly<Record<string, number>> = { 'prize-bone': 2 };
export function goldenBone(): Volume {
  const { wide, deep, high } = PRIZE;
  const v = new Volume(wide, deep, high);
  const [cx, cy] = [wide / 2, deep / 2];
  v.shape((x, y, z) => {
    const [a, b] = [Math.abs(x - cx), Math.abs(y - cy)];
    const end = Math.min(z, high - z);
    // two knobs at each end, and between them a shaft that is thinnest in its middle
    const knob = Math.hypot(a - 10.2, (end - 11) * 0.98, b * 1.25) - 10.6;
    const slim = 7.2 + (Math.abs(z - high / 2) / high) * 3.4;
    const shaft = end > 9 ? Math.hypot(a, b * 1.1) - slim : 9;
    const d = Math.min(knob, shaft);
    if (d > 0) return 0;
    // a band about its middle, and a light slanting over it, as on something that is polished
    const mid = Math.abs(z - high / 2);
    if (mid < 4) return mid < 1.5 ? M.white : M.red;
    const shine = (x + z * 0.55 + 60) % 24;
    return shine < 3 || within(shine, 4.5, 6) ? M.prizeLight : M.prize;
  });
  return v;
}

/** What sets a whirlwind off: a great humming top in stripes that wind about it. */
export const TOP = { wide: 26, high: 30 } as const;
export function whirler(): Volume {
  const { wide, high } = TOP;
  const v = new Volume(wide, wide, high);
  const c = wide / 2;
  v.shape((x, y, z) => {
    const [dx, dy] = [x - c, y - c];
    const r = Math.hypot(dx, dy);
    if (z > high - 5) return r < 2 ? (z > high - 2 ? M.signalRed : M.chrome) : 0;
    const out = z < 3 ? 1.6 : z < 17 ? 1.6 + (z - 3) * 0.8 : 12.8 - (z - 17) * 0.75;
    if (r > out) return 0;
    if (z < 3) return M.steelDark;
    const turn = Math.atan2(dy, dx) / Math.PI / 2 + 1;
    const band = ((turn + z / 17) * 3) % 1;
    if (within(z, 16, 18)) return M.petalYellow;
    return band < 0.5 ? M.white : band < 0.62 ? M.navy : M.sky;
  });
  return v;
}

/** Where the six mouths of the rack are, from its foot in the middle: to its left, and up. */
export const MOUTHS = [
  [0, 14],
  [0, 5],
  [-9, 14],
  [9, 14],
  [-9, 5],
  [9, 5],
] as const;
export const RACK = { long: 24, wide: 30, high: 23 } as const;

/** A rack of six for rockets, that points ahead. */
export function rack(): Volume {
  const { long, wide, high } = RACK;
  const v = new Volume(long, wide, high);
  const c = wide / 2;
  v.shape((x, y, z) => {
    if (z < 3) return Math.abs(y - c) < 6 && within(x, 5, 18) ? M.gun : 0;
    const out = Math.min(y, wide - y, high - z, z - 3);
    if (out < 1 && (x < 1 || x > long - 1)) return 0;
    for (const [a, b] of MOUTHS) {
      const r = Math.hypot(y - c - a, z - b - 3.4);
      if (r < 3.3) return x > 3 ? 0 : M.seam;
      if (r < 4.1 && x > long - 2) return M.petalYellow;
    }
    if (x > long - 2) return M.white;
    if (within(x, 8, 12)) return (Math.floor((y + z) / 4) & 1) === 0 ? M.petalYellow : M.black;
    return out < 1.2 ? M.redDark : M.kerbRed;
  });
  return v;
}

/** The nose of a rocket that is still in the rack. */
export function rackTip(): Volume {
  const v = new Volume(12, 7, 7);
  return v.shape((x, y, z) => {
    const r = Math.hypot(y - 3.5, z - 3.5);
    if (r > (x < 6 ? 2.9 : 2.9 - (x - 6) * 0.42)) return 0;
    return x > 5 ? M.signalRed : x > 3 ? M.white : M.steel;
  });
}

/** A boxing glove as big as a door, that a spring throws out ahead. */
export const GLOVE = { long: 27, wide: 26, high: 25 } as const;
export function bigGlove(): Volume {
  const { long, wide, high } = GLOVE;
  const v = new Volume(long, wide, high);
  const [cy, cz] = [11.5, high / 2];
  v.shape((x, y, z) => {
    const [dy, dz] = [y - cy, z - cz];
    // the cuff, laced
    if (x < 8) {
      if (Math.hypot(dy, dz) > (x < 6 ? 8.2 : 7)) return 0;
      if (dz > 5 && Math.abs(dy) < 3 && (Math.floor(x) + Math.floor(Math.abs(dy))) % 3 === 0)
        return M.navy;
      return within(x, 2, 3) ? M.sky : M.white;
    }
    // the thumb lies along its side
    const thumb = Math.hypot((x - 15) / 8, (y - 21.4) / 4.2, dz / 4.4);
    if (thumb < 1) return thumb > 0.86 && y > 23 ? M.coral : M.redDark;
    const fist = Math.hypot((x - 17) / 10, dy / 11.4, dz / 12.4);
    if (fist > 1) return 0;
    if (dz > 6 && within(x, 12, 17) && dy < 2 && fist > 0.86) return M.coral;
    return y > 19 ? M.redDark : M.red;
  });
  return v;
}

/** What fills the tank: a small canister, and a great one. It is as yellow as it can be, with a dark cap at
 * each end and a dark flash of lightning on each side, or it is lost on sand and on a sunny lawn. */
export function cell(big: boolean): Volume {
  const [w, h] = big ? [30, 42] : [15, 21];
  const k = w / 15;
  const v = new Volume(w, w, h);
  const c = w / 2;
  v.shape((x, y, z) => {
    const [dx, dy] = [Math.abs(x - c) / k, Math.abs(y - c) / k];
    const up = z / k;
    // eight-sided, a cap on each end
    const out = Math.max(dx, dy, (dx + dy) * 0.72);
    if (up < 1 || up > 20) return out < 5.2 ? M.white : 0;
    if (up < 4 || up > 17) return out < 7 ? M.tealDark : 0;
    if (out > 6) return 0;
    // a flash of lightning on each side
    const side = (dx > dy ? (x > c ? y - c : c - y) : y > c ? c - x : x - c) / k;
    const from = up > 10.5 ? 3.4 - (17 - up) * 0.66 : 1.9 - (10.5 - up) * 0.66;
    if (within(side, from - 2.4, from + (up > 9.4 && up < 11.6 ? 2.4 : 0.6))) return M.tealDark;
    return M.charge;
  });
  return v;
}
