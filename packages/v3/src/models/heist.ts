import { sq } from '../engine/exact';
import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { dice, within } from './kit';
import { write } from './letters';
import { fan, FANS } from './trackside';

/**
 * The gold train that is robbed in the canyon: an engine as black as coal with the skull of a bull on
 * its nose, what it burns, and wagons heaped with bars of gold; and the mouth of the tunnel it comes
 * out of and gets away into. All of them run along x and stand on their rails at z = 0, without their
 * wheels: those turn.
 */

/** How big their blocks are, and those of the tunnel's mouth. */
export const HEIST = {
  'gold-engine': 2.5,
  'gold-tender': 2.5,
  'gold-wagon': 2.5,
  'gold-axle': 2.5,
  'gold-wheel': 2.5,
  'train-mouth': 4,
} as const;

/** How long each of them is, coupling and all, how broad they are between their horns and across
 * their wheels, and how high what one drives into is, in their own blocks. */
export const GOLDEN = {
  long: { engine: 64, tender: 32, wagon: 46 },
  horns: 34,
  broad: 24,
  high: { engine: 36, tender: 28, wagon: 30 },
} as const;
/** Its wheels: how big they are, and where along each of them its axles lie. */
export const TURNS = {
  big: { r: 6, at: [14, 27, 40] },
  small: { r: 4, at: { engine: [51], tender: [8, 24], wagon: [9, 37] } },
  gauge: 18,
} as const;
/** Where its chimney ends, along it and up. */
export const FUNNEL = { x: 46, z: 47 } as const;

const D = GOLDEN.horns / 2;

function put(v: Volume, from: Volume, x0: number, y0: number, z0: number, above = 0): void {
  for (let z = above; z < from.sz; z++)
    for (let y = 0; y < from.sy; y++)
      for (let x = 0; x < from.sx; x++) {
        const m = from.get(x, y, z);
        if (m) v.set(x0 + x, y0 + y, z0 + z, m);
      }
}

/** The skull of a bull, by how far out it is to the side and how high up: bone, or 0. */
function skull(b: number, z: number): number {
  if (!within(z, 11, 28)) return 0;
  const wide = z > 23 ? 5.4 : z > 19 ? 5.4 - (23 - z) * 0.35 : 4 - (19 - z) * 0.22;
  if (b > wide) return 0;
  // eyes, and what it breathes through
  if (within(z, 20, 24) && within(b, 1.6, 4.2 - Math.max(0, z - 22.4))) return M.black;
  if (within(z, 12, 14.4) && within(b, 0.7, 2)) return M.black;
  return within(z, 15, 16) ? M.cream : M.white;
}

/** The engine: a cowcatcher like a jaw with teeth in it, the skull over that, and bands of brass. */
export function goldEngine(): Volume {
  const long = GOLDEN.long.engine;
  const v = new Volume(long, GOLDEN.horns, 49);
  v.shape((x, y, z) => {
    const b = Math.abs(y - D);
    if (x > 55 && z < 9) {
      // what shoves aside whoever is on the line
      const k = (x - 55) / 9;
      if (b > 11 * (1 - k * 0.72) || z > 9 - k * 5) return 0;
      if (z > 7.4 - k * 5) return M.gold;
      return Math.floor(b) % 3 === 2 ? M.white : M.kerbRed;
    }
    if (within(z, 8, 11) && b < 9 && within(x, 2, 58)) return b > 8 ? M.kerbRed : M.coal;
    if (within(b, 9, 10) && within(z, 5, 6.4) && within(x, 13, 41)) return M.steel;
    // the skull before the boiler, and its horns
    if (within(x, 56, 59)) {
      const bone = skull(b, z);
      if (bone && (x < 58 || bone !== M.black)) return bone;
    }
    if (within(x, 55, 58.5) && b > 4) {
      const t = Math.min(1, (b - 4) / 12);
      const up = 24.5 + t * t * 13;
      if (Math.hypot(z - up, x - 56.8) < 2.3 - t * 1.5) return t > 0.78 ? M.black : M.cream;
    }
    const far = Math.hypot(y - D, z - 19.5);
    if (within(x, 20, 56) && far < 8.8) {
      if (x > 54.5) return far > 7.4 ? M.gold : M.coal;
      return within((x - 20) % 10, 8, 10) ? M.gold : M.coal;
    }
    // a dome and a bell of brass
    if (Math.hypot(x - 34, y - D) < 3.8 - Math.max(0, z - 31) && within(z, 26, 35)) return M.brass;
    if (Math.hypot(x - 25, y - D) < 2.4 && within(z, 27, 32)) return z > 31 ? M.kerbRed : M.gold;
    // the chimney: slim, then as broad as a bucket
    const up = Math.hypot(x - FUNNEL.x, y - D);
    if (within(z, 26, FUNNEL.z)) {
      const r = z < 33 ? 2.8 : z < 41 ? 2.8 + (z - 33) * 0.62 : z < 43 ? 7.8 : 6.6;
      if (up < r) return up < r - 1.8 && z > 43 ? M.black : within(z, 41, 43) ? M.gold : M.kerbRed;
    }
    // where the dog stands
    if (within(x, 2, 19) && b < 9.6) {
      if (z > 33 || z < 11) return 0;
      if (b < 8.4 && x < 17.6) return 0;
      const open = z > 21 && z < 31 && (b > 8.4 ? within(x, 6, 15) : within(b, 3, 7));
      return open ? 0 : within(z, 18.6, 20.4) ? M.gold : M.redDark;
    }
    if (within(x, 0, 21) && b < 11 && within(z, 33, 35)) return z > 34 ? M.coal : M.gold;
    return 0;
  });
  put(v, fan(FANS[1]!, M.denim, true), 6, D - 6, 10, 2);
  return v;
}

/** What it burns. */
export function goldTender(): Volume {
  const long = GOLDEN.long.tender;
  const v = new Volume(long, GOLDEN.broad, 32);
  const d = GOLDEN.broad / 2;
  return v.shape((x, y, z) => {
    const b = Math.abs(y - d);
    if (within(z, 5, 8) && b < 8) return M.coal;
    if (!within(x, 2, 30) || b > 10 || z < 8) return 0;
    const wall = b > 8.8 || x < 3.4 || x > 28.6;
    if (z < 20) return wall ? (within(z, 16, 18.4) ? M.gold : M.redDark) : M.coal;
    const heap = 20 + (1 - Math.max(Math.abs(x - 16) / 14, b / 10)) * 10 + dice(x / 3, y / 3) * 3;
    return !wall && z < heap ? (dice(x / 2, y / 2, z / 2) > 0.7 ? M.black : M.coal) : 0;
  });
}

/** What bars of gold look like that lie on one another. */
const BARS = [M.gold, M.goldLight, M.gold, M.brass, M.goldLight] as const;

/** A wagon with more gold on it than it can hold. */
export function goldWagon(): Volume {
  const long = GOLDEN.long.wagon;
  const v = new Volume(long, GOLDEN.broad, 36);
  const [c, d] = [long / 2, GOLDEN.broad / 2];
  return v.shape((x, y, z) => {
    const [a, b] = [Math.abs(x - c), Math.abs(y - d)];
    if (within(z, 5, 8) && b < 7) return M.coal;
    if (a > 20.5 && within(z, 5.5, 7.5) && b < 2) return M.steelDark;
    if (a > 20 || b > 10.4 || z < 8) return 0;
    if (z < 10) return M.woodDark;
    const wall = b > 9 || a > 18.4;
    if (wall && z < 20) {
      // boards, and iron round them
      if (z > 18.4) return M.steelDark;
      if (a > 18.4 ? b > 8.4 : Math.abs(a - 9) < 1 || a > 18.6) return M.steelDark;
      return Math.floor(z / 3) % 2 ? M.wood : M.woodDark;
    }
    const heap = 21 + (1 - sq(sq(a / 20)) - (b / 10.4) * (b / 10.4) * 0.7) * 11;
    const row = Math.floor(z / 2);
    const bar = Math.floor((x + (row % 2) * 2.5) / 5);
    if (z > heap + dice(bar, Math.floor(y / 3), 5) * 4 - 2 || (wall && z < 20)) return 0;
    return BARS[Math.floor(dice(bar, Math.floor(y / 3), row) * BARS.length)]!;
  });
}

/** Two wheels on their axle, that lies along y. */
function wheels(r: number, rim: number, spokes: number): Volume {
  const v = new Volume(r * 2, TURNS.gauge, r * 2);
  return v.shape((x, y, z) => {
    const far = Math.hypot(x - r, z - r);
    const b = Math.abs(y - TURNS.gauge / 2);
    if (b < 7) return far < 1 ? M.steelDark : 0;
    if (far > r) return 0;
    if (far > r - 1.3) return rim;
    if (far < 1.7) return M.gold;
    const turn = (Math.atan2(z - r, x - r) / Math.PI + 1) * 2.5;
    return turn % 1 < 0.42 ? spokes : M.black;
  });
}

/** Where it comes out of the rock: beams round a black hole, two lamps, and a board over it that says
 * what there is to be had. Its front is where y is 0. */
export function trainMouth(): Volume {
  const v = new Volume(60, 30, 52);
  const c = 30;
  v.shape((x, y, z) => {
    const b = Math.abs(x - c);
    const hole = b < 9 && z < 31;
    if (hole) return y > 28 ? M.black : 0;
    // what holds the rock up in there
    if (b < 10.4 && z < 32.4) return y < 3 ? M.woodDark : Math.floor(y / 4) % 2 ? M.coal : M.black;
    if (y < 3 && b < 13 && z < 33) return Math.floor(z) % 6 ? M.wood : M.woodDark;
    const lump = dice(Math.floor(x / 4), Math.floor(z / 4), 3) * 3;
    const wide = 29.5 - (z / 46) * (z / 46) * 9 - lump * 0.6;
    if (b > wide || y < 1.4 + lump * 0.8 + Math.max(0, z - 34) * 0.5) return 0;
    if (z > 41 + dice(Math.floor(x / 5), Math.floor(y / 5), 7) * 5) return 0;
    if (dice(Math.floor(x / 2), Math.floor(y / 2), Math.floor(z / 2) + 9) > 0.955) return M.gold;
    return [M.rust1, M.rust2, M.rust3, M.rust2][Math.floor((z + lump) / 5) % 4]!;
  });
  // two blocks wide, high and deep: one can read it from the other end of the arena
  v.box(c - 26, 2, 32, c + 26, 4, 50, M.woodDark);
  write('GOLD', 2, (u, z) => {
    const [x, h] = [c - 22 + u, 34 + z * 2];
    v.box(x, 0, h, x + 1, 2, h + 2, M.goldLight);
  });
  for (const k of [-1, 1]) v.box(c + k * 11.5 - 1.5, 0, 23, c + k * 11.5 + 1.5, 1, 27, M.lamp);
  return v;
}

/** All of it, by its names. */
export const ROBBED: Readonly<Record<string, () => Volume>> = {
  'gold-engine': goldEngine,
  'gold-tender': goldTender,
  'gold-wagon': goldWagon,
  'gold-axle': () => wheels(TURNS.big.r, M.steelDark, M.kerbRed),
  'gold-wheel': () => wheels(TURNS.small.r, M.steelDark, M.steel),
  'train-mouth': trainMouth,
};
