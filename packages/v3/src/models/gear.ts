import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { curve, within } from './kit';

/** What a make wears for its own trick: all see by it that it is ready. Each of them faces +x, as
 * vehicles do. */

/** A bar across the nose, with the horns of a bull on it that point ahead and up. */
export const HORNS = { long: 32, wide: 56, high: 31 } as const;
export function horns(): Volume {
  const { long, wide, high } = HORNS;
  const v = new Volume(long, wide, high);
  const c = wide / 2;
  // out to the side, then ahead and up, thinner to its point
  const on = curve([
    [0, 5],
    [0.35, 6],
    [0.7, 15],
    [1, 29],
  ]);
  const out = curve([
    [0, 12],
    [0.4, 23],
    [0.7, 25],
    [1, 20],
  ]);
  const up = curve([
    [0, 9],
    [0.4, 10],
    [0.75, 16],
    [1, 27],
  ]);
  const way = Array.from({ length: 22 }, (_, i) => {
    const t = i / 21;
    return { t, x: on(t), y: out(t), z: up(t), r: 5.2 - 4 * t };
  });
  v.shape((x, y, z) => {
    const side = Math.abs(y - c);
    if (x < 9 && side < 14) {
      // the bar, held by two posts, and a ring in the nose of it
      const bar = Math.hypot(x - 5, z - 9);
      if (bar < 3.6) return side < 4 ? M.signalRed : M.chrome;
      if (z < 7 && within(side, 7, 11) && within(x, 2, 7)) return M.gun;
    }
    for (const p of way) {
      const far = Math.hypot(x - p.x, side - p.y, z - p.z);
      if (far < p.r) return p.t > 0.82 ? M.black : p.t < 0.16 ? M.brass : M.bone;
    }
    return 0;
  });
  return v;
}

/** One of two hooves on the end of a rod, its shoe turned out. */
export const HOOF = { long: 20, wide: 19 } as const;
export function hoof(): Volume {
  const { long, wide } = HOOF;
  const v = new Volume(long, wide, wide);
  const c = wide / 2;
  v.shape((x, y, z) => {
    const [dy, dz] = [y - c, z - c];
    const r = Math.hypot(dy, dz);
    if (x < 6) return r < 3.4 ? M.steel : 0;
    if (r > 5.6 + (x - 6) * 0.3) return 0;
    if (x < 9) return M.furLight;
    if (x < 16) return M.furDark;
    // the shoe is open below
    const shoe = r > 4.8 && !(dz < -2 && Math.abs(dy) < 3);
    return shoe ? M.chrome : x < 18 ? M.coal : 0;
  });
  return v;
}

/** The great shell: as long as a wheel is high and a half. */
export const SHELL = { long: 28, wide: 15 } as const;
export function shell(): Volume {
  const { long, wide } = SHELL;
  const v = new Volume(long, wide, wide);
  const c = wide / 2;
  const thick = curve([
    [0, 6],
    [2, 7],
    [15, 7.2],
    [21, 5.8],
    [26, 3],
    [28, 1],
  ]);
  v.shape((x, y, z) => {
    if (Math.hypot(y - c, z - c) > thick(x)) return 0;
    if (x > 19) return M.signalRed;
    if (within(x, 15, 17)) return M.petalYellow;
    return x < 2 ? M.fireGold : within(x, 4, 6.5) ? M.brass : M.gun;
  });
  return v;
}

/** What sits at either end of the great spring: a plate with a striped rim. */
export const PLATE = { wide: 25, high: 5 } as const;
export function plate(): Volume {
  const { wide, high } = PLATE;
  const v = new Volume(wide, wide, high);
  const c = wide / 2;
  v.shape((x, y, z) => {
    const r = Math.hypot(x - c, y - c);
    if (r > 12.4 || (z > 3 && r > 7)) return 0;
    if (z > 3) return M.chrome;
    const turn = (Math.atan2(y - c, x - c) / Math.PI / 2 + 1) * 10;
    return r > 8 ? (turn % 1 < 0.5 ? M.petalYellow : M.black) : M.kerbRed;
  });
  return v;
}

/** What bubbles are blown with, as big as a door: a ring on a stick, and the skin of soap in it. */
export const WAND = { deep: 5, wide: 34, high: 42 } as const;
export function wand(): Volume {
  const { deep, wide, high } = WAND;
  const v = new Volume(deep, wide, high);
  const [cy, cz] = [wide / 2, 25];
  v.shape((x, y, z) => {
    const r = Math.hypot(y - cy, z - cz);
    if (r > 12.4 && r < 16.6) {
      // ribbed all round
      const turn = (Math.atan2(z - cz, y - cy) / Math.PI / 2 + 1) * 14;
      return turn % 1 < 0.5 ? M.petalYellow : M.white;
    }
    if (r <= 12.4) return within(x, 2, 3) ? M.pane : 0;
    return z < 10 && Math.abs(y - cy) < 2.2 ? M.petalYellow : 0;
  });
  return v;
}
