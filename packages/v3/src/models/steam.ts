import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { dice, within } from './kit';
import { fan, FANS } from './trackside';

/**
 * The train that goes round the canyon on its shelf, over everybody's heads: a steam engine with a
 * dog at the window, the coal behind it, and wagons with gold, with rockets, and with those who came
 * to see it all. All of them run along x, and stand on their rails at z = 0.
 */
export const STEAM = 2;
/** How long each of them is, coupling and all, in its own blocks. */
export const CARS = { engine: 62, tender: 32, wagon: 46 } as const;
const WIDE = 24;
const D = WIDE / 2;

/** A wheel seen from its side: whether a place is in it, and what that is made of. */
function wheeled(dx: number, dz: number, r: number, m: number): number {
  const far = Math.hypot(dx, dz);
  if (far > r) return 0;
  if (far > r - 1.2) return M.steelDark;
  if (far < 1.6) return M.brass;
  const turn = (Math.atan2(dz, dx) / Math.PI + 1) * 5;
  return turn % 1 < 0.4 ? m : M.black;
}

function put(v: Volume, from: Volume, x0: number, y0: number, z0: number, above = 0): void {
  for (let z = above; z < from.sz; z++)
    for (let y = 0; y < from.sy; y++)
      for (let x = 0; x < from.sx; x++) {
        const m = from.get(x, y, z);
        if (m) v.set(x0 + x, y0 + y, z0 + z, m);
      }
}

/** Green and red and brass, a cowcatcher before it, and the biggest chimney there is. */
export function engine(): Volume {
  const long = CARS.engine;
  const v = new Volume(long, WIDE, 46);
  v.shape((x, y, z) => {
    const b = Math.abs(y - D);
    // three big wheels a side, and small ones before them
    if (within(b, 7, 9)) {
      for (const [at, r] of [
        [14, 6],
        [27, 6],
        [40, 6],
        [51, 3.6],
      ] as const) {
        const m = wheeled(x - at, z - r, r, M.kerbRed);
        if (m) return m;
      }
    }
    if (b < 10 && b > 9 && within(z, 5, 6.5) && within(x, 14, 41)) return M.steel;
    // what shoves aside whoever stands on the line
    if (x > 54 && z < 8) {
      const k = (x - 54) / 8;
      return b < 9 * (1 - k * 0.8) && z < 8 - k * 6
        ? Math.floor(y) % 3
          ? M.kerbRed
          : M.yellow
        : 0;
    }
    if (within(z, 8, 11) && b < 9 && x > 2 && x < 57) return b > 8 ? M.kerbRed : M.gun;
    // the boiler
    const far = Math.hypot(y - D, z - 19);
    if (within(x, 20, 55) && far < 8.4) {
      if (x > 53.5) return far < 5.6 ? M.gun : M.brass;
      if (within((x - 20) % 11, 9, 11)) return M.brass;
      return M.greenDark;
    }
    // a lamp, a dome, a bell
    if (within(x, 55, 58) && b < 2.6 && within(z, 25, 30)) return x > 57 ? M.lamp : M.brass;
    if (Math.hypot(x - 33, y - D) < 3.4 - Math.max(0, z - 31) && within(z, 26, 34)) return M.brass;
    // the chimney: slim, then as broad as a bucket
    const up = Math.hypot(x - 47, y - D);
    if (within(z, 26, 45)) {
      const r = z < 32 ? 2.6 : z < 39 ? 2.6 + (z - 32) * 0.62 : z < 41 ? 7 : 6 - (z - 41) * 0.5;
      if (up < r) return up < r - 1.6 && z > 41 ? M.black : within(z, 39, 41) ? M.brass : M.gun;
    }
    // where the dog stands
    if (within(x, 2, 19) && b < 9.6) {
      if (within(z, 33, 35)) return M.kerbRed;
      if (z > 33 || z < 11) return 0;
      const wall = b > 8.4 || x > 17.6;
      if (!wall) return 0;
      const open = z > 21 && z < 31 && (b > 8.4 ? within(x, 6, 15) : within(b, 3, 7));
      return open ? 0 : within(z, 19, 20.4) ? M.yellow : M.green;
    }
    if (within(x, 0, 21) && b < 10.6 && within(z, 34, 35.4)) return M.redDark;
    return 0;
  });
  put(v, fan(FANS[1]!, M.denim, true), 6, 6, 10, 2);
  return v;
}

/** What it burns. */
export function tender(): Volume {
  const long = CARS.tender;
  const v = new Volume(long, WIDE, 30);
  return v.shape((x, y, z) => {
    const b = Math.abs(y - D);
    if (within(b, 7, 9))
      for (const at of [8, 22]) {
        const m = wheeled(x - at, z - 4, 4, M.kerbRed);
        if (m) return m;
      }
    if (within(z, 5, 8) && b < 8 && x < long - 1) return M.gun;
    if (!within(x, 2, 29) || b > 9.6 || z < 8) return 0;
    const wall = b > 8.4 || x < 3.4 || x > 27.6;
    if (z < 20) return wall ? (within(z, 17, 18.4) ? M.yellow : M.green) : M.coal;
    const heap = 20 + (1 - Math.max(Math.abs(x - 15.5) / 14, b / 10)) * 9 + dice(x / 3, y / 3) * 3;
    return !wall && z < heap ? (dice(x / 2, y / 2, z / 2) > 0.7 ? M.black : M.coal) : 0;
  });
}

/** A wagon: one with gold, one with dogs in it who wave, one with rockets. */
export function truck(i: number): Volume {
  const long = CARS.wagon;
  const v = new Volume(long, WIDE, 44);
  const c = (long - 2) / 2;
  const paint = [M.wood, M.blue, M.kerbRed][i]!;
  v.shape((x, y, z) => {
    const b = Math.abs(y - D);
    const a = Math.abs(x - c);
    if (within(b, 7, 9)) {
      const m = wheeled(a - 14, z - 4, 4, M.steel);
      if (m) return m;
    }
    if (within(z, 5, 8) && b < 8) return M.gun;
    if (a > 20 || b > 9.6 || z < 8) return 0;
    if (z < 10) return M.woodDark;
    const wall = b > 8.4 || a > 18.6;
    if (i === 1) {
      // open at its sides, a roof on posts
      if (z < 17) return wall ? (within(z, 15, 17) ? M.white : paint) : 0;
      if (within(z, 38, 40)) return Math.floor(x / 4) % 2 ? M.white : paint;
      return z < 38 && b > 8.4 && (a > 18.6 || Math.abs(a - 6) < 0.8) ? M.white : 0;
    }
    if (z < 20)
      return wall ? (Math.floor(z / 3) % 2 ? paint : i ? M.redDark : M.woodDark) : i ? 0 : M.gold;
    if (i) return 0;
    const heap = 20 + (1 - Math.max(a / 19, b / 9)) * 9 + dice(x / 3, y / 3, 5) * 3;
    return !wall && z < heap ? (dice(x / 2, y / 2, z / 2) > 0.6 ? M.goldLight : M.gold) : 0;
  });
  if (i === 1)
    [0, 1, 2].forEach((k) =>
      put(
        v,
        fan(FANS[(k * 2) % FANS.length]!, [M.yellow, M.pink, M.lime][k]!, k !== 1),
        5 + k * 13,
        6,
        9,
        2,
      ),
    );
  if (i === 2)
    for (let k = 0; k < 3; k++) {
      const x = 8 + k * 14;
      v.rod(2, 10, 34, x, D, 4.4, M.white).rod(2, 18, 21, x, D, 4.6, M.kerbRed);
      for (let q = 0; q < 6; q++) v.rod(2, 34 + q, 35 + q, x, D, 4.4 - q * 0.75, M.kerbRed);
    }
  return v;
}
export const TRUCKS = 3;

/** A puff of what comes out of the chimney. */
export const steamPuff = (): Volume =>
  new Volume(12, 12, 10).shape((x, y, z) => {
    const far = Math.max(Math.hypot(x - 6, y - 6), Math.hypot(x - 6, z - 5) * 1.1);
    return far < 4.6 + dice(x / 3, y / 3, z / 3) * 1.8 ? M.puff : 0;
  });
