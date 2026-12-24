import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { cloud, dice, tube, within } from './kit';

/** What goes round the frozen lake all day: huskies in their harness, two and two, and the sled they
 * draw, with the one who calls to them; and the bank of snow their trail is on. How big their blocks
 * are. */
export const MUSHING = { husky: 2, dogsled: 2, 'sled-line': 2, drift: 4 } as const;
export const HUSKY = { long: 34, wide: 10, high: 24 } as const;
export const SLED = { long: 44, wide: 20, high: 38 } as const;
/** How many pictures a leap of theirs takes. */
export const STRIDES = 4;

/** One of them at full stretch: how far its legs go fore and aft in each picture. */
const LEGS = [
  [9, -8],
  [3, -2],
  [-3, 5],
  [3, 0],
] as const;

export function husky(i: number): Volume {
  const { long, wide, high } = HUSKY;
  const v = new Volume(long, wide, high);
  const c = wide / 2;
  const [fore, aft] = LEGS[i % STRIDES]!;
  // stretched out it is low, gathered up it is high
  const up = [0, 1, 2, 1][i % STRIDES]!;
  const belly = 9 + up;
  for (const [x, by] of [
    [22, fore],
    [10, aft],
  ] as const)
    for (const s of [-1, 1]) {
      const [y, more] = [c + s * 2.2, s * 1.2];
      tube(v, [x, y, belly + 1], [x + by * 0.55 + more, y, belly * 0.45], 1.35, M.white);
      tube(v, [x + by * 0.55 + more, y, belly * 0.45], [x + by + more, y, 0.8], 1.1, M.white);
    }
  v.shape((x, y, z, was) => {
    const a = Math.abs(y - c);
    // its body: grey above, white below
    const far = Math.hypot((x - 16) / 10.4, a / 4.1, (z - belly - 3) / 4.4);
    if (far < 1) {
      if (within(x, 19, 21.4) || (z > belly + 5.6 && within(x, 11, 21) && a < 1)) return M.kerbRed;
      return z > belly + 3.4 - a * 0.3 ? (dice(x, y, z) > 0.7 ? M.steelDark : M.slate) : M.white;
    }
    // its tail, over its back
    const tail = Math.hypot((x - 5.6) * 1.1, (z - belly - 9) * 0.9);
    if (a < 1.7 && within(tail, 1.6, 4.6) && (x < 6 || z > belly + 9))
      return x < 3 ? M.white : M.slate;
    // its head
    const [u, w] = [x - 27, z - belly - 8.4];
    if (Math.hypot(u / 4, a / 3.6, w / 3.9) < 1) {
      if (a > 1 && a < 2.6 && u > 2 && within(w, 0, 1.4)) return M.glassHi;
      return w > 0.6 && a < 3.2 && !(a < 0.8 && u > 1) ? M.slate : M.white;
    }
    if (within(u, 2, 7) && a < 1.7 && within(w, -2.6, 0.4))
      return u > 6 && w > -1 ? M.black : M.white;
    if (within(u, 3, 5) && a < 0.9 && within(w, -4, -2.6)) return M.tongue;
    const ear = w - 3;
    if (within(ear, 0, 3.6) && within(a, 1 + ear * 0.2, 3 - ear * 0.4) && within(u, -1.6, 0.6))
      return M.slate;
    return was;
  });
  return v;
}

/** The sled: runners of wood, a sack and presents in it, and a dog in a red coat at the back. */
export function dogsled(): Volume {
  const { long, wide, high } = SLED;
  const v = new Volume(long, wide, high);
  const c = wide / 2;
  v.shape((x, y, z) => {
    const a = Math.abs(y - c);
    if (within(a, 6, 8)) {
      if (z < 1.4 && x < 38) return M.wood;
      const far = Math.hypot(x - 37, z - 6);
      if (x > 37 && within(far, 4.4, 6)) return M.wood;
      if (z < 7 && x < 36 && Math.floor(x) % 9 < 2) return M.woodDark;
    }
    if (a > 8) return 0;
    if (within(z, 6, 7.4) && within(x, 2, 38)) return Math.floor(y) % 3 ? M.woodLight : M.woodDark;
    // its load under a cover
    const sack = Math.hypot((x - 26) / 11, a / 7.4, (z - 7) / 11);
    if (z > 7 && sack < 1 && x > 14)
      return Math.floor(x / 5) % 2 && sack > 0.9
        ? M.yellow
        : dice(x >> 1, y >> 1, z >> 1) > 0.8
          ? M.blue
          : M.navy;
    // the bow behind that it is held by
    if (within(x, 9, 11) && a > 6 && z < 20) return M.wood;
    return within(x, 9, 11) && within(z, 19, 21) ? M.wood : 0;
  });
  // who stands there
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      if (z < 13) return within(a, 1, 4) && within(x, 3, 7) ? M.black : was;
      if (z < 24) {
        if (Math.hypot(x - 5, (y - c) * 0.72) < 4.4) return a < 1 && x > 8 ? M.white : M.kerbRed;
        return within(z, 17, 21) && within(a, 4, 6.4) && within(x, 5, 10) ? M.kerbRed : was;
      }
      if (z < 26 && Math.hypot(x - 5, y - c) < 4.6) return M.white;
      const far = Math.hypot((x - 5.4) / 4.6, a / 4.6, (z - 29.4) / 4.6);
      if (far < 1) return z > 30.5 ? M.kerbRed : x > 7 && a < 2.6 ? M.furLight : M.fur;
      if (within(x, 9, 13) && a < 2 && within(z, 26.4, 29.4))
        return x > 12 && z > 28 ? M.black : M.furLight;
      if (within(z, 30, 32) && Math.hypot(x - 5.4, y - c) < 5.4) return M.white;
      if (z > 33 && Math.hypot(x - 3.6, y - c, z - 35.4) < 2) return M.white;
      return was;
    },
    [0, 0, 7, 15, wide, high],
  );
  return v;
}

/** The rope between them: as long as three pairs of them and the sled need. */
export const TUG = { long: 96, wide: 2, high: 2 } as const;
const tug = (): Volume =>
  new Volume(TUG.long, TUG.wide, TUG.high).box(0, 0, 0, TUG.long, TUG.wide, TUG.high, M.kerbRed);

/** The bank of snow about the lake, a piece of it: how high it is, how deep, and how far behind its
 * front the middle of the trail lies. */
export const DRIFT = { long: 74, deep: 40, high: 14, line: 21, half: 9 } as const;
export const DRIFTS = 3;

/** Blown up against the lake, soft and steep in front, where y is least; the trail on top is pressed
 * hard by the runners. */
export function drift(i: number): Volume {
  const { long, deep, high, line, half } = DRIFT;
  const v = new Volume(long, deep, high + 3);
  return v.shape((x, y, z) => {
    // its ends are all alike, so that any piece may stand beside any other
    const own = Math.min(1, Math.min(x, long - x) / 14);
    const lump = (cloud(x / 13, z / 9 + i * 5, 3) - 0.5) * 7 * own;
    const front = 1.5 + (z / high) * 5 + (z / high) * (z / high) * 5 + lump;
    if (y < Math.max(0, front)) return 0;
    const off = Math.abs(y - line);
    const heap = off < half ? 0 : Math.min(2.6, (off - half) * 0.7) * (0.55 + own * lump * 0.12);
    if (z > high + heap) return 0;
    if (z > high - 1 && off < half) {
      const rut = Math.abs(off - 3.4);
      return rut < 0.9 ? M.snowDeep : dice(x >> 1, y >> 1, i) > 0.6 ? M.snowDeep : M.snowShade;
    }
    if (y < front + 2 && z < 3 + lump * 0.3) return M.snowDeep;
    return dice(x >> 1, y >> 1, (z >> 1) + i * 9) > 0.8 ? M.snowShade : M.snow;
  });
}

export const TEAM: Readonly<Record<string, () => Volume>> = {
  ...Object.fromEntries(Array.from({ length: STRIDES }, (_, i) => [`husky${i}`, () => husky(i)])),
  dogsled,
  'sled-line': tug,
  ...Object.fromEntries(Array.from({ length: DRIFTS }, (_, i) => [`drift${i}`, () => drift(i)])),
};
