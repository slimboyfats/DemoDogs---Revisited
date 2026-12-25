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

/** The sting on the nose of a wasp: a lance in black and yellow, with a point of steel. */
export const STING = { long: 50, wide: 17 } as const;
export function sting(): Volume {
  const { long, wide } = STING;
  const v = new Volume(long, wide, wide);
  const c = wide / 2;
  const thick = curve([
    [0, 8],
    [4, 8.2],
    [6, 6.4],
    [30, 4.6],
    [40, 3],
    [50, 0.7],
  ]);
  v.shape((x, y, z) => {
    if (Math.hypot(y - c, z - c) > thick(x)) return 0;
    if (x < 5) return x < 2 ? M.gun : M.chrome;
    if (x > 39) return M.chrome;
    return Math.floor((x - 5) / 5) % 2 ? M.coal : M.petalYellow;
  });
  return v;
}

/** The blade of a plough, as wide as three cars: a wedge that is furthest ahead in its middle, hollow so
 * that all it takes up goes over its edge to the side. */
export const PLOUGH = { deep: 40, wide: 92, high: 30 } as const;
export function plough(): Volume {
  const { deep, wide, high } = PLOUGH;
  const v = new Volume(deep, wide, high);
  const c = wide / 2;
  v.shape((x, y, z) => {
    const side = Math.abs(y - c);
    // hollow: its foot and its upper edge are further ahead than what is between them
    const up = z / high - 0.45;
    const front = deep - 3 - side * 0.5 - 7 + up * up * 26;
    const back = x - front;
    if (back > 0 || back < -5) {
      // what holds it: two arms and a beam
      const arm = within(side, 11, 15) && within(z, 7, 13) && x < front;
      return arm ? M.steelDark : 0;
    }
    if (z < 4) return M.steel;
    if (z > high - 3) return M.black;
    if (z > high - 11) return Math.floor((side + z) / 7) % 2 ? M.coal : M.petalYellow;
    return back < -3 ? M.orangeDark : M.petalYellow;
  });
  return v;
}

/** A hand of a mech: three fingers round a disc, open. */
export const CLAW = { long: 26, wide: 31 } as const;
export function claw(): Volume {
  const { long, wide } = CLAW;
  const v = new Volume(long, wide, wide);
  const c = wide / 2;
  const out = curve([
    [0, 5],
    [6, 11],
    [13, 13.4],
    [20, 11.5],
    [26, 7],
  ]);
  v.shape((x, y, z) => {
    const [dy, dz] = [y - c, z - c];
    const r = Math.hypot(dy, dz);
    if (x < 5 && r < 7.5) return x < 2 ? M.gun : M.orangeDark;
    const thick = x < 18 ? 2.7 : 2.7 - (x - 18) * 0.16;
    if (Math.abs(r - out(x)) > thick) return 0;
    // one finger up, two down to the sides
    const a = Math.atan2(dy, dz);
    const third = (Math.PI * 2) / 3;
    const off = Math.abs(a - Math.round(a / third) * third) * r;
    if (off > 3.4) return 0;
    if (x > 21) return M.chrome;
    return within(x, 11, 14) ? M.coal : M.orange;
  });
  return v;
}

/** What sticks out of the hubs of a monster's wheels: a spike with a thread of red round it. */
export const SPIKE = { long: 21, wide: 15 } as const;
export function spike(): Volume {
  const { long, wide } = SPIKE;
  const v = new Volume(long, wide, wide);
  const c = wide / 2;
  const thick = curve([
    [0, 7],
    [3, 7],
    [5, 5],
    [21, 0.8],
  ]);
  v.shape((x, y, z) => {
    const r = Math.hypot(y - c, z - c);
    if (r > thick(x)) return 0;
    if (x < 3) return r > 4.6 ? M.gun : M.chrome;
    const round = (Math.atan2(z - c, y - c) / Math.PI / 2 + 1 + x / 9) % 1;
    return round < 0.4 ? M.signalRed : M.chrome;
  });
  return v;
}
