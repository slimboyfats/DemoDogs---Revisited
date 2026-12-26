import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import { Volume } from '../engine/volume';
import { curve, tube, within } from './kit';

/** What a make wears for its own trick: all see by it that it is ready. Each of them faces +x, as
 * vehicles do. */

/** A bar across the nose, with the horns of a bull on it: far out to the side, then up and ahead. */
export const HORNS = { long: 30, wide: 62, high: 34 } as const;
export function horns(): Volume {
  const { long, wide, high } = HORNS;
  const v = new Volume(long, wide, high);
  const c = wide / 2;
  const on = curve([
    [0, 5],
    [0.45, 7],
    [0.75, 14],
    [1, 25],
  ]);
  const out = curve([
    [0, 11],
    [0.3, 20],
    [0.55, 26],
    [0.8, 28.5],
    [1, 27.5],
  ]);
  const up = curve([
    [0, 9],
    [0.3, 8.6],
    [0.55, 12],
    [0.8, 21],
    [1, 31],
  ]);
  const N = 20;
  for (const side of [-1, 1]) {
    const at = (i: number): Vec3 => [on(i / N), c + side * out(i / N), up(i / N)];
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N;
      tube(v, at(i), at(i + 1), 4.8 - 3.5 * t, t > 0.84 ? M.black : M.bone);
    }
    // a cuff of gold where it begins
    tube(v, [5, c + side * 10.5, 9], [5, c + side * 12.5, 9], 5.6, M.brass);
    // and one of two posts that hold the bar between them
    v.box(2, c + side * 7 - 2, 0, 7, c + side * 7 + 2, 9, M.gun);
  }
  tube(v, [5, c - 10, 9], [5, c + 10, 9], 3.6, M.gun);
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
