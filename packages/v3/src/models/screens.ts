import { LAMPS } from '../engine/lamps';
import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { dice, within } from './kit';

/**
 * What the big screens round an arena hang in: a frame on two legs, as big as a small house, each
 * arena with one of its own. Its blocks are as big as a lamp.
 */

/** How broad the rim is, how high the legs are and how deep all of it is, and how much room there is
 * over it for what crowns it. In its own blocks. */
const RIM = 3;
const LEGS = 6;
const DEEP = 6;
const OVER = 16;
const LONG = LAMPS.wide + RIM * 2;
const TOP = LEGS + LAMPS.high + RIM * 2;

/** The same in the world's blocks: how broad and deep it is, how high up the lamps begin, and how far
 * behind its front they are. */
export const FRAME = {
  long: LONG * LAMPS.big,
  deep: DEEP * LAMPS.big,
  foot: (LEGS + RIM) * LAMPS.big,
  lamps: LAMPS.big - 0.4,
} as const;

/** The frame itself: what its front is painted, by how far along and how high up, and its back; what
 * its legs are made of. */
function frame(front: (x: number, z: number) => number, back: number, leg: number): Volume {
  const v = new Volume(LONG, DEEP, TOP + OVER);
  for (const x of [14, LONG - 20])
    v.box(x, 2, 0, x + 6, DEEP - 1, LEGS, leg).box(x - 2, 1, 0, x + 8, DEEP, 1, leg);
  v.box(0, 1, LEGS, LONG, DEEP, TOP, back);
  v.shape((x, y, z, was) => {
    if (y > 1 || !within(z, LEGS, TOP)) return was;
    const inside = within(x, RIM, LONG - RIM) && within(z, LEGS + RIM, TOP - RIM);
    return inside ? was : front(Math.floor(x), Math.floor(z) - LEGS);
  });
  v.box(RIM, 1, LEGS + RIM, LONG - RIM, 2, TOP - RIM, M.black);
  return v;
}

/** How far a place on the rim is from its outer edge. */
const deep = (x: number, z: number): number => Math.min(x, LONG - 1 - x, z, TOP - LEGS - 1 - z);

/** Blue steel with a white lip, and lights over it. */
function steel(): Volume {
  const v = frame((x, z) => (deep(x, z) === RIM - 1 ? M.white : M.navy), M.navy, M.steelDark);
  for (let x = 9; x < LONG - 8; x += 20) {
    v.box(x + 2, 3, TOP, x + 4, 5, TOP + 3, M.steelDark);
    v.box(x - 2, 1, TOP + 3, x + 8, 5, TOP + 7, M.navy);
    v.box(x - 1, 0, TOP + 4, x + 7, 1, TOP + 6, M.lamp);
  }
  return v;
}

/** White plates with orange corners, on legs in gold foil; a dish that listens to the stars. */
function lunar(): Volume {
  const v = frame(
    (x, z) => {
      const end = Math.min(x, LONG - 1 - x) + Math.min(z, TOP - LEGS - 1 - z);
      return end < 9 ? M.orange : x % 22 === 0 ? M.hullDark : M.hull;
    },
    M.hullDark,
    M.foil,
  );
  const [cx, cz] = [LONG - 26, TOP + 8];
  v.shape((x, y, z, was) => {
    const r = Math.hypot(x - cx, z - cz);
    if (z < TOP) return was;
    if (within(y, 1, 3) && r < 7.5 && y > 2.6 - (r * r) / 28) return r > 6.4 ? M.orange : M.hull;
    if (Math.abs(x - cx) < 1 && Math.abs(z - cz) < 1 && y < 2) return M.steelDark;
    return Math.abs(x - cx) < 1.6 && z < cz && y > 3 ? M.steelDark : was;
  });
  for (const [x, h] of [
    [18, 12],
    [24, 8],
  ] as const) {
    v.box(x, 3, TOP, x + 1, 4, TOP + h, M.steel);
    v.box(x, 3, TOP + h, x + 1, 4, TOP + h + 1, M.tail);
  }
  return v;
}

/** Red and white, with a bulb every few blocks, and a star on top. */
function fairly(): Volume {
  const v = frame(
    (x, z) => {
      if (deep(x, z) === 1 && (x + z) % 4 === 0) return M.lamp;
      return Math.floor((x + z) / 6) & 1 ? M.red : M.white;
    },
    M.red,
    M.white,
  );
  const [cx, cz] = [LONG / 2, TOP + 7];
  // a hill of stripes that carries the star
  v.shape((x, y, z, was) => {
    if (z < TOP || !within(y, 1, 5)) return was;
    const [u, w] = [x - cx, z - cz];
    const a = Math.atan2(u, w);
    const r = Math.hypot(u, w);
    const point = Math.abs((((a * 5) / (Math.PI * 2) + 10.5) % 1) - 0.5) * 2;
    if (r < 3.6 + 4.8 * (1 - point) * (1 - point) && y < 4) return r < 2.6 ? M.goldLight : M.gold;
    return z < TOP + 7 - (u * u) / 90 ? (Math.floor((x + 300) / 6) & 1 ? M.red : M.white) : was;
  });
  return v;
}

/** The skull of a cow, seen from before: `u` from its middle, `w` up from its chin. */
function skull(u: number, w: number): number {
  const a = Math.abs(u);
  const horn = Math.abs(w - (7.5 + (a * a) / 34)) < 1.5 - a * 0.06 && a < 13;
  const wide = w > 6 ? 4.2 : 2.2 + w * 0.22;
  if (a < wide && w < 10.5) {
    if (w > 5.5 && w < 8 && a > 1.4 && a < 3.4) return M.black;
    if (w < 2 && a > 0.5 && a < 1.6) return M.boneDark;
    return M.bone;
  }
  return horn ? (a > 10.5 ? M.boneDark : M.furLight) : 0;
}

/** Old planks, nailed together, and the skull of a cow on them. */
function planks(): Volume {
  const v = frame(
    (x, z) => {
      const up = x < RIM || x >= LONG - RIM;
      if ((x < 2 || x > LONG - 3) && z % 14 === 3) return M.steelDark;
      const along = up ? z : x;
      const roll = dice(Math.floor(along / 23), up ? x : z, 5);
      return along % 23 === 0 ? M.woodDark : roll > 0.6 ? M.woodLight : M.wood;
    },
    M.woodDark,
    M.barkDark,
  );
  v.shape((x, y, z, was) =>
    z >= TOP - 1 && within(y, 0, 3) ? skull(x - LONG / 2, z - TOP + 1) || was : was,
  );
  return v;
}

/** Dark wood with snow on it, and icicles that hang from it. */
function snowy(): Volume {
  const v = frame((x, z) => (deep(x, z) === 1 ? M.woodLight : M.woodDark), M.woodDark, M.bark);
  for (let x = 0; x < LONG; x++) {
    const high = 2.6 + 1.3 * Math.sin(x / 9) + 0.8 * Math.sin(x / 3.7) + dice(x, 1, 7) * 0.6;
    const end = Math.min(x, LONG - 1 - x);
    v.box(x, 0, TOP, x + 1, DEEP, TOP + Math.round(Math.min(high, 1 + end * 0.8)), M.white);
    const long = dice(x >> 1, 2, 8) > 0.55 ? Math.round(1 + dice(x >> 1, 3, 8) * 4) : 0;
    if (long) v.box(x, 1, LEGS - long, x + 1, 2, LEGS, M.shard);
  }
  return v;
}

/** All of them, by name. */
export const FRAMES: Readonly<Record<string, () => Volume>> = {
  'screen-steel': steel,
  'screen-moon': lunar,
  'screen-fair': fairly,
  'screen-wood': planks,
  'screen-snow': snowy,
};

export const FRAMED: Readonly<Record<string, number>> = Object.fromEntries(
  Object.keys(FRAMES).map((n) => [n, LAMPS.big]),
);
