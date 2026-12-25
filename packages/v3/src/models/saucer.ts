import { sq } from '../engine/exact';
import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { cat, GINGER, whiskers } from './cat';
import { curve, tube, within } from './kit';

/**
 * The saucer that comes to the moon to steal: violet with a tiger's stripes, as all that is the cats',
 * with ears, a tail, and a face that looks where it goes. Whoever flies it sits under the glass.
 */

/** How big its blocks are. */
export const TIN = 3;
/** How far its rim is from its middle and how high up, how high it is without its ears, and how much
 * room there is behind it for its tail. */
export const SAUCER = { r: 31, rim: 10, high: 21, tail: 12 } as const;
/** The middle of it, in its blocks. */
export const HUB = { x: SAUCER.r + 2 + SAUCER.tail, y: SAUCER.r + 7 } as const;
/** The ring of lamps that turns about its rim: how far out and how high it is, from how high on in the
 * saucer, and how many lamps there are. */
export const RIM = { r: SAUCER.r + 1.6, high: 4, from: SAUCER.rim - 2, each: 16 } as const;
/** How far out from the middle of its beam a ring of that reaches, as it is made, and how thick it is. */
export const BEAM = { r: 20, wide: 2.6 } as const;

/** Its ears: how far before its middle and to the side they stand, from how high on, how high and how
 * wide they are; and how much bigger whoever flies it is than other cats, and how deep they sit. */
const EARS = { x: -4, out: 17, from: 13, high: 19, wide: 9.5 } as const;
const PILOT = { big: 1.5, sunk: 7 } as const;

/** How far out its skin is by how high up. */
const SKIN = curve([
  [0, 10],
  [2, 12.5],
  [6, 25],
  [8.5, 30],
  [10, 31],
  [11.5, 30],
  [15, 22],
  [18.5, 15],
  [21, 12],
]);
const TURN = Math.PI * 2;

/** The skin above the rim: stripes from its back over its sides, as a tabby has them, and in front the
 * two eyes; `u` is how far that is before its middle, `a` how far to the side. */
function face(u: number, a: number): number {
  const [x, y] = [u - 19.5, a - 9.5];
  // slanted: the outer corner lies further back
  const along = x + y * 0.5;
  const eye = Math.hypot(along / 4.4, y / 6.2);
  if (eye < 1) return Math.abs(y) < 1.1 && Math.abs(along) < 3.6 ? M.black : M.catEye;
  if (eye < 1.3) return M.catDark;
  if (u > 9 && a < 2.4) return M.white;
  const bend = Math.sin(a / 4.6) * 1.6;
  return u < 8 && (((u + bend + 60) % 8) + 8) % 8 < 3.4 - a * 0.035 ? M.catDark : M.catLight;
}

export function saucer(): Volume {
  const { r, rim, high } = SAUCER;
  const v = new Volume(HUB.x + r + 7, HUB.y * 2, 44);
  const { x: cx, y: cy } = HUB;
  v.shape((x, y, z) => {
    if (z > high) return 0;
    const [u, w] = [x - cx, y - cy];
    const far = Math.hypot(u, w);
    if (far > SKIN(z)) return 0;
    // what it draws all up with, a coil in the middle of its belly
    if (z < 1.6 && far < 10) return Math.floor(far / 2) % 2 ? M.catShot : M.gun;
    if (z < rim - 1.6) {
      const seam = (Math.atan2(w, u) / TURN + 1) * 12;
      return Math.abs((seam % 1) - 0.5) > 0.44 || within(far, 18, 19) ? M.catDark : M.catLight;
    }
    // a groove in its rim, for the ring of lamps
    if (z < rim + 1.6) return far > r - 1.6 ? 0 : M.gun;
    return far < 12.4 ? M.steelDark : face(u, Math.abs(w));
  });
  // its nose and its cheeks
  v.shape(
    (x, y, z, was) => {
      const [u, a, q] = [x - cx - 27, Math.abs(y - cy), z - 12.4];
      if (Math.hypot((u - 3.2) / 2.6, a / 2.2, (q - 2.6) / 1.9) < 1) return M.catPink;
      return Math.hypot(u / 5, (a - 3.4) / 4.4, q / 3.6) < 1 ? M.white : was;
    },
    [cx + 20, cy - 9, 7, v.sx, cy + 9, 18],
  );
  whiskers(v, cx + 28, 7, 13, 12);
  ears(v, cx, cy);
  tail(v, cx, cy);
  pilot(v, cx, cy);
  v.shape(
    (x, y, z, was) => {
      const far = Math.sqrt(sq(x - cx) + sq(y - cy) + sq((z - high) * 0.62));
      if (was || z < high) return was;
      if (z < high + 1.4) return within(far, 10.4, 12.6) ? M.gold : was;
      // (it is of glass right through: one looks through one pane then, and not through two)
      return far < 12.2 ? M.pane : was;
    },
    [cx - 13, cy - 13, high, cx + 13, cy + 13, v.sz],
  );
  return v;
}

/** Its ears: as thick as they are wide, so that they are a cat's from wherever one looks up at it. */
function ears(v: Volume, cx: number, cy: number): void {
  const { x, out, from, high, wide } = EARS;
  v.shape((px, py, z, was) => {
    const up = (z - from) / high;
    if (up < 0 || up > 1) return was;
    const [u, a] = [px - cx - x + up * 3, Math.abs(py - cy) - out - up * 3.4];
    const half = wide * (1 - up) + 0.7;
    if (Math.abs(a) > half || Math.abs(u) > half * 0.8) return was;
    if (u > half * 0.8 - 1.5 && Math.abs(a) < half - 1.7 && up < 0.76) return M.catPink;
    return up > 0.8 ? M.catDark : M.catLight;
  });
}

/** Whoever flies it, half as big again as the cats on the ground, with a burglar's mask on. */
function pilot(v: Volume, cx: number, cy: number): void {
  const is = cat(GINGER);
  const { big, sunk } = PILOT;
  const [x0, y0, z0] = [cx - 5.5 * big, cy - 8 * big, SAUCER.high - sunk];
  v.shape(
    (x, y, z, was) => {
      const [px, py, pz] = [(x - x0) / big, (y - y0) / big, (z - z0) / big];
      const m = is.get(Math.floor(px), Math.floor(py), Math.floor(pz));
      if (!m) return was;
      return (m === GINGER.fur || m === GINGER.stripe) && px > 5 && within(pz, 6.8, 10.2)
        ? M.black
        : m;
    },
    [Math.floor(x0), Math.floor(y0), SAUCER.high, v.sx, v.sy, v.sz],
  );
}

/** Its tail stands up behind it, in rings, a light at its tip. */
function tail(v: Volume, cx: number, cy: number): void {
  const at = [
    [-26, 11],
    [-34, 13],
    [-39, 19],
    [-39, 27],
    [-34, 33],
  ] as const;
  for (let i = 0; i + 1 < at.length; i++) {
    const [[x0, z0], [x1, z1]] = [at[i]!, at[i + 1]!];
    const m = i % 2 ? M.catDark : M.cat;
    tube(v, [cx + x0, cy, z0], [cx + x1, cy, z1], 2.8 - i * 0.2, m, true);
  }
  tube(v, [cx - 33, cy, 34], [cx - 32, cy, 35], 2.6, M.catShot);
}

/** The lamps about its rim, that turn. */
export function saucerRing(): Volume {
  const { r, high, each } = RIM;
  const n = Math.ceil(r) * 2 + 2;
  const c = n / 2;
  return new Volume(n, n, high).shape((x, y, z) => {
    const far = Math.hypot(x - c, y - c);
    if (!within(far, SAUCER.r - 2.2, r)) return 0;
    const k = (Math.atan2(y - c, x - c) / TURN + 1) * each;
    const lamp = Math.abs((k % 1) - 0.5) < 0.24 && within(z, 0.8, 3.2);
    if (!lamp) return far > r - 0.7 ? 0 : M.steel;
    return Math.floor(k) % 2 ? M.catShot : M.lamp;
  });
}

/** One of the rings of light its beam is made of. */
export function saucerBeam(): Volume {
  const { r, wide } = BEAM;
  const n = r * 2 + 2;
  const c = n / 2;
  return new Volume(n, n, 1).shape((x, y) =>
    within(Math.hypot(x - c, y - c), r - wide, r) ? M.catShot : 0,
  );
}

/** All of it, by its names; and how big the blocks of each are. */
export const BURGLED: Readonly<Record<string, () => Volume>> = {
  saucer,
  'saucer-ring': saucerRing,
  'saucer-beam': saucerBeam,
};
export const BURGLARS = { saucer: TIN, 'saucer-ring': TIN, 'saucer-beam': TIN } as const;
