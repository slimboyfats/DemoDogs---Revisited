import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { within } from './kit';

/** What is bolted onto vehicles to shoot with. Each turns about its foot and points along +x. */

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

/** Six thin barrels in a bundle, a motor behind them, a drum of rounds at the side. */
export function gatling(paint: number): Volume {
  const v = new Volume(30, 14, 13);
  const c = 7;
  // the post it turns on
  v.shape((x, y, z) => {
    const r = Math.hypot(x - 7, y - c);
    if (z < 1) return r < 4.4 ? (r > 3.4 ? M.steel : M.gun) : 0;
    return z < 4 && r < 2.4 ? M.steelDark : 0;
  });
  // a fork that holds the motor
  v.pair(5, 3, 3, 10, 4, 9, M.steelDark);
  v.shape((x, y, z, was) => {
    const r = Math.hypot(y - c, z - 7.5);
    if (within(x, 1, 13) && r < (x < 3 ? 2.2 : 3.2)) return x < 3 ? M.steelDark : M.gun;
    if (within(x, 11, 13) && r < 3.8) return paint;
    if (!within(x, 13, 29)) return was;
    // rings that hold the barrels together
    if ((within(x, 18, 19) || within(x, 26, 28)) && r < 3.4) return M.gun;
    const a = (Math.atan2(z - 7.5, y - c) / Math.PI) * 3 + 6;
    return within(r, 1, 3) && a % 1 < 0.62 ? M.steel : was;
  });
  // the drum, and the chute from it
  v.shape((x, y, z, was) => {
    const r = Math.hypot(x - 7, z - 5);
    return y < 3.4 && r < 4 ? (r < 1.2 ? M.steel : y < 1 && r > 3 ? M.oliveDark : M.olive) : was;
  });
  v.box(6, 3, 6, 8, 5, 9, M.brass);
  return v;
}

/** Two long heavy barrels behind a shield, for something that can carry them. */
export function twin(paint: number, dark: number): Volume {
  const v = new Volume(38, 20, 15);
  const c = 10;
  v.shape(
    (x, y, z) => {
      const r = Math.hypot(x - 9, y - c);
      if (z < 2) return r < 6 ? (r > 4.6 ? M.steelDark : M.gun) : 0;
      return z < 5 && r < 3.4 ? M.steelDark : 0;
    },
    [3, 4, 0, 15, 16, 5],
  );
  // the breeches side by side, a seat's worth of iron between them
  v.pair(2, 1, 5, 14, 5, 10, M.gun);
  v.pair(1, 2, 6, 3, 4, 9, M.steelDark);
  v.box(4, c - 1, 4, 13, c + 1, 9, M.steelDark);
  v.pair(4, 5, 5, 11, 9, 10, M.olive);
  v.pair(4, 5, 9, 11, 9, 10, M.oliveDark);
  v.pair(6, 4, 10, 9, 7, 11, M.brass);
  // the shield: two plates that lean back, a slit between them to look through
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      const lean = 14 - (z - 3) * 0.25;
      if (!within(x, lean, lean + 1.6) || z < 3 || a > 9 || a < 1) return was;
      if (z > 14 - Math.max(0, a - 6)) return was;
      return within(a, 8, 9) || z > 13 - Math.max(0, a - 6) ? dark : paint;
    },
    [11, 1, 3, 15, 19, 14],
  );
  // the barrels, with sleeves and brakes at their mouths
  for (const s of [-1, 1]) {
    const y = c + s * 3;
    v.shape(
      (x, b, z, was) => {
        const r = Math.hypot(b - y, z - 7.5);
        if (!within(x, 14, 38)) return was;
        const thick = x < 22 ? 2 : x > 33 ? 2 : 1.2;
        if (r > thick) return was;
        if (x > 33) return within(x, 35, 36) ? M.seam : M.gun;
        return x < 22 ? (Math.floor(x) % 3 ? M.gun : M.steelDark) : M.steel;
      },
      [14, 5, 6, 38, 15, 9],
    );
  }
  return v;
}

/** Rockets in a box, two side by side in each of its rows, their red noses looking out of it. */
export function launcher(paint: number, dark: number, rows: 1 | 2): Volume {
  const high = rows * 5 + 1;
  const v = new Volume(20, 11, high);
  v.box(1, 0, 0, 18, 11, high, paint);
  v.paint((x, y, z, was) => (x > 17 || x < 2 || Math.floor(x) === 9 ? dark : was));
  v.shape((x, y, z, was) => {
    const r = Math.hypot(((y - 0.5) % 5) - 2.5, ((z - 0.5) % 5) - 2.5);
    if (x < 2) return r < 1.8 ? M.seam : was;
    if (x < 13 || y < 0.5 || z < 0.5) return was;
    if (r < 1.9) return x < 18 - r * 0.8 ? (x < 15 ? M.white : M.kerbRed) : 0;
    return was;
  });
  return v;
}
