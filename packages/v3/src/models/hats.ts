import { cube } from '../engine/exact';
import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import { Volume } from '../engine/volume';
import type { Hat } from '../game/prizes';
import { curve, tube, within } from './kit';
import type { Sign } from './signs';

/**
 * What a dog can wear on its head: each of them far too big for it, so that it is seen from behind,
 * from as far off as the eye is there. They face +x, as whoever wears them does.
 */

/** Where in a hat the top of the head is that it sits on. */
export const HEADS: Readonly<Record<Hat, Vec3>> = {
  tophat: [11, 11, 2],
  helmet: [11.5, 11.5, 15.5],
  propeller: [9, 9, 3.4],
  cowboy: [15, 13, 3],
  catfish: [19, 11, 6],
  crown: [10, 10, 2.4],
  party: [8, 8, 3],
};
/** From how high up in it those begin that go over a head and not on top of it. */
export const RIMS: Partial<Record<Hat | Sign, number>> = { helmet: 1, catfish: 2, cone: 0 };
/** Where on the cap its propeller turns, over the top of the head, and about what in itself. */
export const SPINS = { up: 8.6, mid: [13, 3, 0] } as const satisfies { up: number; mid: Vec3 };

/** Black silk with a red band and a gold buckle. */
function tophat(): Volume {
  const c = 11;
  return new Volume(22, 22, 18).shape((x, y, z) => {
    const r = Math.hypot(x - c, y - c);
    // the brim, turned up all round
    if (z < 2) return r < 10.4 && (z < 1 || r > 8.6) ? M.black : r < 6.5 ? M.black : 0;
    if (z < 3 && within(r, 9.4, 10.6)) return M.coal;
    const wide = 6.3 + Math.abs(z - 9) * 0.13;
    if (r > wide) return 0;
    if (within(z, 2, 6)) return x > c + 4 && Math.abs(y - c) < 2.4 ? M.gold : M.red;
    if (z > 17) return r > wide - 1.4 ? M.coal : M.black;
    // the light slides down one side of it
    return within(Math.atan2(y - c, x - c), 2.1, 2.7) ? M.steelDark : M.black;
  });
}

/** White, with a golden visor and a red stripe over it from front to back. */
function helmet(): Volume {
  const c = 11.5;
  const mid = 11;
  const v = new Volume(24, 23, 26);
  v.shape((x, y, z) => {
    const [dx, a, dz] = [x - c, Math.abs(y - c), z - mid];
    const r = Math.hypot(dx, a, dz);
    if (z < 5) return Math.hypot(dx, a) < 8.6 && r < 11 ? M.steelDark : 0;
    if (r > 10.2) {
      // a cap over each ear, with a lamp in it
      if (a > 9 && a < 11.4 && Math.hypot(dx + 1, dz) < 3.4)
        return a > 10.4 && Math.hypot(dx + 1, dz) < 1.5 ? M.lamp : M.red;
      return 0;
    }
    // the visor, wider than it is high
    const face = Math.hypot(a / 7.4, (dz + 0.6) / 5.4);
    if (dx > 3 && face < 1) {
      if (r > 9.4) return 0;
      return a + dz * 0.8 > 2.4 && a + dz * 0.8 < 4.6 && y > c ? M.goldLight : M.foil;
    }
    if (dx > 3 && face < 1.22) return M.steelDark;
    return a < 1.6 ? M.red : a < 2.6 ? M.hullDark : M.hull;
  });
  // an antenna
  v.box(8, 16, 18, 9, 17, 24, M.steelDark);
  return v.box(7, 15, 23, 10, 18, 26, M.red);
}

const SEGMENTS = [M.red, M.yellow, M.blue, M.white] as const;

/** A cap of coloured wedges with a small peak; what turns on top of it is a thing of its own. */
function propeller(): Volume {
  const c = 9;
  const v = new Volume(24, 18, 13);
  v.shape((x, y, z) => {
    const [dx, dy] = [x - c, y - c];
    const flat = Math.hypot(dx, dy);
    if (Math.hypot(flat, z * 0.96) < 8.8) {
      if (z < 1.5) return M.navy;
      return SEGMENTS[Math.floor((Math.atan2(dy, dx) / Math.PI + 1) * 4) % 4]!;
    }
    // the peak
    if (z < 2 && dx > 0 && Math.hypot(dx - 5, dy) < 8.4 && dx < 14) return M.red;
    return 0;
  });
  v.rod(2, 8, 13, c, c, 1.1, M.steel);
  return v.rod(2, 8, 10, c, c, 2.2, M.yellow);
}

/** Two broad blades, bent like those of a toy. */
function blades(): Volume {
  const [cx, cy] = SPINS.mid;
  return new Volume(26, 6, 3).shape((x, y, z) => {
    const [dx, dy] = [x - cx, y - cy];
    const out = Math.abs(dx);
    if (Math.hypot(dx, dy) < 1.9) return M.yellow;
    if (out > 12.6) return 0;
    const wide = out < 3 ? 1.1 : 2.6 - Math.max(0, out - 10.4) * 0.6;
    if (Math.abs(dy) > wide) return 0;
    // its two edges are not as high as one another
    const tilt = 1.5 + Math.sign(dx) * dy * 0.42;
    if (Math.abs(z - tilt) > 0.75) return 0;
    return out > 9.6 ? M.white : dx > 0 ? M.red : M.cupSky;
  });
}

/** Straw, its brim curled up at both sides, with a star before it. */
function cowboy(): Volume {
  const [cx, cy] = [15, 13];
  const v = new Volume(30, 26, 15);
  v.shape((x, y, z) => {
    const [dx, dy] = [x - cx, y - cy];
    const a = Math.abs(dy);
    const rim = Math.hypot(dx / 14.6, dy / 12.6);
    const curl = 1.2 + cube(a / 12.6) * 5.6 - cube(Math.abs(dx) / 14.6) * 1.2;
    const under = Math.hypot(dx / 7.6, dy / 6.4);
    if (z >= curl) {
      // the crown, pinched along its middle and in at its front
      const top = 13.4 - Math.max(0, 2.6 - a) * 1.1 - Math.max(0, dx - 3) * 0.35;
      const wide = 1 - Math.max(0, z - 5) * 0.028 - Math.max(0, dx - 2) * 0.012;
      if (under > wide || z > top) return 0;
      if (within(z, curl, 5)) return M.red;
      return z > top - 1 && a < 2.6 ? M.plankDark : M.plankLight;
    }
    if (z < curl - 1.5 || rim > 1) return 0;
    return rim > 0.92 ? M.plankDark : M.plankLight;
  });
  // the star
  for (const [y, z] of [
    [0, 7],
    [0, 6],
    [-1, 5],
    [0, 5],
    [1, 5],
    [-2, 6],
    [2, 6],
    [-1, 6],
    [1, 6],
    [-1, 4],
    [1, 4],
  ] as const)
    v.box(22, cy + y, z, 24, cy + y + 1, z + 1, M.gold);
  return v;
}

const back = curve([
  [0, 15.5],
  [6, 13.4],
  [14, 14.2],
  [22, 13.4],
  [29, 9.6],
  [31, 7],
]);
const belly = curve([
  [0, 12.4],
  [6, 8.6],
  [12, 5],
  [18, 3],
  [31, 3.4],
]);
const side = curve([
  [0, 0.9],
  [5, 2],
  [12, 6.2],
  [20, 8.4],
  [27, 7.4],
  [31, 4.4],
]);

/** A small catfish that has the dog by its head: it was hungry. */
function catfish(): Volume {
  const mid = 11;
  const v = new Volume(33, 22, 25);
  v.shape((x, y, z) => {
    const dy = y - mid;
    const a = Math.abs(dy);
    // the fins of its tail, one up and one down
    if (x < 8 && a < 1 && Math.abs(z - 14.4) < 9.8 - x * 1.05 && z > 6 + x * 0.6) {
      return Math.abs(z - 14.4) > 7.6 - x * 1.05 ? M.catPink : M.codLight;
    }
    const [top, low, wide] = [back(x), belly(x), side(x)];
    const h = (top - low) / 2;
    const up = (z - low - h) / h;
    if (Math.hypot(a / wide, up) >= 1) return 0;
    // the mouth is open and red, with teeth about the head that is in it
    if (z < 6 && x > 12 && a < wide - 1.6) return z < 5 ? 0 : M.tongue;
    if (z < 5.4 && x > 11)
      return Math.floor(x / 2 + y / 2) % 2 ? M.white : z > 4 ? M.catPink : M.white;
    if (up < -0.35) return M.codBelly;
    // a row of spots that glow
    if (within(up, 0.25, 0.62) && x < 24 && Math.floor(x) % 5 < 2) return M.codSpot;
    return up > 0.62 ? M.cod : M.codLight;
  });
  // the fin on its back, and the ears of a cat
  v.shape(
    (x, y, z, was) =>
      was || (Math.abs(y - mid) < 1 && within(z - back(x), -1, (x - 8) * 0.62) ? M.catPink : 0),
    [8, 9, 11, 15, 13, 20],
  );
  for (const s of [-1, 1]) {
    v.shape(
      (x, y, z, was) => {
        const out = Math.abs((y - mid) * s - 4.6);
        const high = z - 11.4;
        return was || (out < 2.6 - high * 0.42 && within(x, 21, 23) ? M.codDark : 0);
      },
      [21, 0, 11, 23, 22, 18],
    );
    // big eyes, and long whiskers
    const y = mid + s * 6;
    v.shape(
      (x, b, z, was) => {
        const far = Math.hypot(x - 26, b - y, z - 10.6);
        if (far > 2.7) return was;
        return x > 26.6 && Math.hypot(b - y - s * 0.4, z - 10.6) < 1.3 ? M.black : M.catEye;
      },
      [23, Math.floor(y - 3), 7, 29, Math.ceil(y + 3), 14],
    );
    tube(v, [29, mid + s * 5, 6], [31, mid + s * 10, 3], 0.7, M.codLight, true);
    tube(v, [27, mid + s * 7, 5.4], [25, mid + s * 10.6, 1], 0.7, M.codLight, true);
  }
  return v;
}

const JEWELS = [M.red, M.cupSky, M.green, M.catPink] as const;

/** Gold, with eight points and a jewel under each, red velvet in it and white fur about its foot. */
function crown(): Volume {
  const c = 10;
  const v = new Volume(20, 20, 16);
  return v.shape((x, y, z) => {
    const [dx, dy] = [x - c, y - c];
    const r = Math.hypot(dx, dy);
    const turn = ((Math.atan2(dy, dx) / Math.PI + 1) * 4 + 0.5) % 8;
    const [at, off] = [Math.floor(turn), Math.abs((turn % 1) - 0.5)];
    if (z < 3) {
      if (!within(r, 6.4, 9.6) || (z > 2 && r > 9)) return 0;
      return Math.floor(turn * 2) % 2 && within(r, 8.4, 9.6) && within(z, 1, 2) ? M.black : M.white;
    }
    // the points lean out, with a ball on each
    const lean = 8 + (z - 3) * 0.11;
    const across = off * lean * 0.785;
    if (Math.hypot(across, (z - 14) * 1, r - lean) < 1.55) return M.goldLight;
    if (within(r, lean - 1.3, lean + 0.8)) {
      if (z < 7.4) {
        const jewel = Math.hypot(across, z - 5.4) < 1.35 && r > lean - 0.5;
        return jewel ? JEWELS[at % 4]! : z < 4 || z > 6.6 ? M.goldLight : M.gold;
      }
      return across < (13.6 - z) * 0.44 ? M.gold : 0;
    }
    // velvet
    return Math.hypot(r / 7.4, (z - 3) / 6.4) < 1 ? M.kerbRed : 0;
  });
}

const STRIPES = [M.catPink, M.yellow, M.cupSky, M.white] as const;

/** A paper cone in stripes that wind up it, with a ball of wool on top. */
function party(): Volume {
  const c = 8;
  return new Volume(16, 16, 26).shape((x, y, z) => {
    const [dx, dy] = [x - c, y - c];
    const r = Math.hypot(dx, dy);
    if (Math.hypot(r, z - 22.4) < 3.5) return M.white;
    if (z < 2) return within(r, 4, 7.8) ? M.white : 0;
    if (r > 7 * (1 - (z - 2) / 23)) return 0;
    const wind = (Math.atan2(dy, dx) / Math.PI + 1) * 2 + z / 5.4;
    return STRIPES[Math.floor(wind) % 4]!;
  });
}

/** All of them, by what they are called among the things there are. */
export const WORN: Readonly<Record<string, () => Volume>> = {
  'hat-tophat': tophat,
  'hat-helmet': helmet,
  'hat-propeller': propeller,
  'hat-cowboy': cowboy,
  'hat-catfish': catfish,
  'hat-crown': crown,
  'hat-party': party,
  'hat-blades': blades,
};
