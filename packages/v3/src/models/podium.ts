import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { within } from './kit';

/**
 * Where a cup ends: the blocks that the best of it stand on, each as high as where they came in is
 * worth, with that in great figures on its front (+x), and the golden cup itself.
 */

/** How high each of the blocks is, the best one's first, and how much deeper than that it goes into
 * the ground, which may not be even; how far it reaches from front to back and from side to side. */
export const STEPS = { high: [72, 56, 44, 36], foot: 10, long: 98, wide: 84 } as const;
/** What they are painted in: where everyone is for themselves, and in the colour of either side. */
const PAINTS = [
  [M.cupBlue, M.navy],
  [M.cupSky, M.cupBlue],
  [M.cupOrange, M.orangeDark],
] as const;
export const PAINTED = PAINTS.length;
/** The slab on top of each, and what shines in it. */
const SLABS = [
  [M.gold, M.goldLight],
  [M.hullDark, M.white],
  [M.rust3, M.rust4],
  [M.white, M.white],
] as const;

/** Figures five blocks wide and seven high, a row a string from the top. */
const FIGURES = [
  '..##.|.###.|####.|..##.|..##.|..##.|.####',
  '.###.|##.##|...##|..##.|.##..|##...|#####',
  '####.|...##|...##|.###.|...##|...##|####.',
  '...##|..###|.####|##.##|#####|...##|...##',
].map((f) => f.split('|'));
/** How many blocks go to one of a figure. */
const BIG = [5, 4, 3, 3] as const;

/** One of the blocks, for whoever came in there (0: first). */
export function step(paint: number, place: number): Volume {
  const [body, dark] = PAINTS[paint]!;
  const [slab, light] = SLABS[place]!;
  const { foot, long, wide } = STEPS;
  const high = STEPS.high[place]! + foot;
  const v = new Volume(long, wide, high);
  v.shape((x, y, z) => {
    // how far in from the nearest side, and from the nearest corner
    const [a, b] = [Math.min(x, long - x), Math.min(y, wide - y)];
    const [side, corner] = [Math.min(a, b), a + b];
    const top = high - z;
    if (top < 8) {
      if (corner < 5 || (top < 1 && side < 1)) return 0;
      if (top < 1) return side > 6 ? M.carpet : light;
      return within(top, 5, 6.5) ? light : slab;
    }
    if (z < foot + 6) return corner < 5 ? 0 : z > foot + 5 ? M.white : M.navy;
    if (side < 3 || corner < 10) return 0;
    if (top < 16 && place < 3) {
      // a chequered band right under the slab
      const along = side === a ? y : x;
      return ((Math.floor(along / 4) + Math.floor(top / 4)) & 1) === 0 ? M.white : M.seam;
    }
    return corner < 14 ? dark : body;
  });
  // where it comes in, in white with a dark edge down one side of it
  const k = BIG[place]!;
  const [w, h] = [5 * k, 7 * k];
  const y0 = Math.round((wide - w) / 2);
  const free = high - foot - 6 - (place < 3 ? 16 : 8);
  const z0 = foot + 6 + Math.round((free - h) / 2);
  const face = long - 3;
  FIGURES[place]!.forEach((row, r) => {
    [...row].forEach((c, i) => {
      if (c !== '#') return;
      const [y, z] = [y0 + i * k, z0 + (6 - r) * k];
      v.box(face, y + 2, z - 2, face + 1, y + k + 2, z + k - 2, M.navy);
      v.box(face, y, z, face + 2, y + k, z + k, M.white);
    });
  });
  return v;
}

/** The carpet that leads up to them, and how deep it lies in the ground. */
export const CARPET = { long: 210, wide: 60, foot: 6 } as const;
export function carpet(): Volume {
  const { long, wide, foot } = CARPET;
  return new Volume(long, wide, foot + 3).shape((_x, y, z) => {
    const side = Math.min(y, wide - y);
    return side < 5 ? M.gold : z < foot + 2 ? M.carpet : 0;
  });
}

/** The golden cup: a paw on its front (+x), and bones for handles. */
export const TROPHY = { long: 30, wide: 58, high: 48 } as const;
export function trophy(): Volume {
  const { long, wide, high } = TROPHY;
  const v = new Volume(long, wide, high);
  const [cx, cy] = [long / 2, wide / 2];
  /** How far it reaches from its middle at a height: a foot, a stem with a knob in it, a bowl. */
  const round = (z: number): number => {
    if (z < 4) return 11;
    if (z < 6) return 9.5;
    if (z < 9) return 7 - (z - 6) * 1.2;
    if (z < 16) return within(z, 11, 14) ? 5 : 3;
    const up = (z - 16) / (high - 16);
    return z > high - 3 ? 14.6 : 4 + 9.6 * Math.sqrt(1 - (1 - up) * (1 - up));
  };
  const shines = (x: number, y: number, z: number): number => {
    // a light that slants over it, as on something polished
    const s = (y - cy + z * 0.6 + x * 0.2 + 90) % 27;
    return s < 3 || within(s, 4.5, 5.6) ? M.goldLight : M.gold;
  };
  v.shape((x, y, z) => {
    const [dx, dy] = [x - cx, y - cy];
    const r = Math.hypot(dx, dy);
    if (r < round(z)) {
      if (z < 4) return M.navy;
      // it is hollow
      if (z > 28 && r < round(z) - 2.4) return 0;
      if (z > high - 3) return M.goldLight;
      return shines(x, y, z);
    }
    // a bone down each side of it, and what holds that
    if (Math.abs(dx) > 5) return 0;
    const out = Math.abs(dy) - 22;
    const end = Math.min(Math.abs(z - 19), Math.abs(z - 41));
    const knob = Math.hypot(dx, end, Math.abs(out) - 3) - 3.9;
    const shaft = within(z, 19, 41) ? Math.hypot(dx, out) - 2.7 : 9;
    if (Math.min(knob, shaft) < 0) return M.white;
    const held = within(z, 27, 30) || within(z, 34, 37);
    return held && Math.abs(dx) < 1.6 && out < 0 && r > 8 ? M.gold : 0;
  });
  // the paw: four toes over a pad
  const front = (y: number, z: number, m: number): void => {
    for (let x = long - 1; x > cx; x--)
      if (v.get(x, y, z)) {
        v.set(x, y, z, m);
        return;
      }
  };
  for (let y = 0; y < wide; y++)
    for (let z = 22; z < high - 4; z++) {
      const [dy, dz] = [Math.abs(y + 0.5 - cy), z + 0.5];
      const pad = Math.hypot(dy / 5.2, (dz - 30) / 3.9) < 1;
      const inner = Math.hypot((dy - 2.4) / 1.8, (dz - 38.6) / 2.6) < 1;
      const outer = Math.hypot((dy - 6.6) / 1.8, (dz - 35.6) / 2.6) < 1;
      if (pad || inner || outer) front(y, z, M.navy);
    }
  return v;
}

/** All of it, by name. */
export const PODIUM: Readonly<Record<string, () => Volume>> = {
  ...Object.fromEntries(
    PAINTS.flatMap((_, p) => STEPS.high.map((_, k) => [`podium${p}-${k}`, () => step(p, k)])),
  ),
  'podium-carpet': carpet,
  trophy,
};
