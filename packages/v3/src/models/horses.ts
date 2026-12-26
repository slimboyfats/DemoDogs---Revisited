import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import { Volume } from '../engine/volume';
import { within } from './kit';

/**
 * The horses of the carousel once they have broken loose (game/horses.ts): each hops about on the pole
 * it was held by, that has a spring at its foot.
 */

/** How big their blocks are; and where in those the pole is, how far a horse reaches from there to its
 * nose and to its tail, half its width, and how high it is. */
export const PONY = {
  ...{ big: 2, x: 16, y: 7, nose: 18, tail: 15, half: 5, high: 36 },
} as const;

/** How they are painted, in bright colours that show from afar on sand: the coat, what is darker of it,
 * the mane, and the saddle. */
const COATS = [
  [M.white, M.furLight, M.pink, M.teal],
  [M.mint, M.teal, M.white, M.kerbRed],
  [M.pink, M.pinkDark, M.cream, M.purple],
  [M.kerbRed, M.black, M.yellow, M.teal],
] as const;
export const PONIES = COATS.length;
/** And the one of gold. */
const GILT = [M.gold, M.brass, M.white, M.kerbRed] as const;

/** The eight that go round on a carousel: what each is painted in and what it wears, the golden one
 * last. */
export const HERD: readonly (readonly [coat: number, gear: number])[] = Array.from(
  { length: 8 },
  (_, i) => (i === 7 ? [GILT[0], GILT[3]] : [COATS[i % 4]![0], COATS[i % 4]![2]]),
);

/** How far a place is from the line between two others, in parts of how thick that is there. */
function limb(p: Vec3, a: Vec3, b: Vec3, ra: number, rb: number): number {
  const [x, y, z] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [u, v, w] = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const k = Math.max(0, Math.min(1, (u * x + v * y + w * z) / (x * x + y * y + z * z)));
  return Math.hypot(u - x * k, v - y * k, w - z * k) / (ra + (rb - ra) * k);
}

function pony([coat, dark, mane, gear]: readonly [number, number, number, number]): Volume {
  const v = new Volume(PONY.nose + PONY.tail + 2, PONY.y * 2, PONY.high);
  return v.shape((x, y, z) => {
    const u = x - PONY.x;
    const w = y - PONY.y;
    const a = Math.abs(w);
    const at: Vec3 = [u, a, z];
    // the pole, brass and white wound about one another, a spring at its foot and a ball on its top
    const out = Math.hypot(u, w);
    if (z > 33 && Math.hypot(u, w, z - 34.6) < 1.9) return M.gold;
    if (z < 7 && out < 2.3)
      return z < 1.2 ? M.black : (z * 1.2 + Math.atan2(w, u) / 2.1 + 6) % 3 < 1.5 ? M.steel : 0;
    if (out < 1.05 && (z > 20 || z < 13))
      return (z * 0.7 + Math.atan2(w, u) / 3.1416 + 4) % 2 < 1 ? M.white : M.brass;
    // its head: nostrils and eyes, a band about the nose and one behind the ears
    if (limb(at, [10.4, 0, 28], [16, 0, 24.4], 2.9, 2) < 1) {
      if (a > 1.7 && within(u, 11, 12.4) && within(z, 27.4, 28.9)) return M.black;
      if (u > 15.6) return a > 0.8 && z > 24 && z < 25.4 ? M.black : dark;
      if (within(u - (28 - z) * 0.5, 12.6, 13.8)) return gear;
      return coat;
    }
    if (limb(at, [9.4, 1.7, 30], [8.9, 2.1, 33.4], 1.1, 0.5) < 1) return z > 32.4 ? dark : coat;
    // the mane stands up along its neck, and falls over its brow
    if (a < 1.2 && limb(at, [3.4, 0, 21.4], [7.6, 0, 31], 1.9, 2.3) < 1) return mane;
    if (a < 1.1 && limb(at, [9.4, 0, 31], [12, 0, 29.6], 1.5, 0.9) < 1) return mane;
    if (limb(at, [6.4, 0, 18.4], [9.6, 0, 27.4], 3.5, 2.6) < 1) return coat;
    // a saddle with a rim of gold, on a cloth that hangs down at both sides
    if (within(u, -3.6, 3.4) && z > 20 && limb(at, [-2.6, 0, 19.4], [2.4, 0, 19.4], 3.3, 3.3) < 1)
      return u < -2.6 || u > 2.4 ? M.gold : gear;
    const body = limb(at, [-6.4, 0, 16.4], [5.8, 0, 16.6], 4.6, 4.3);
    if (body < 1.12 && within(u, -4.4, 4.2) && z > 12.6)
      return z < 13.8 || u < -3.4 || u > 3.2 ? M.gold : gear;
    if (body < 1) return within(u, 7, 8.4) && z > 13 ? gear : coat;
    // the tail streams out behind it
    if (limb(at, [-10.2, 0, 19], [-13.6, 0, 15], 1.6, 1.9) < 1) return mane;
    if (limb(at, [-13.6, 0, 15], [-14.4, 0, 9.6], 1.9, 0.8) < 1) return mane;
    // legs: those in front bent up to its chest, those behind stretched out
    if (limb(at, [6.6, 2.7, 14], [11.6, 3, 12.4], 1.9, 1.4) < 1) return coat;
    if (limb(at, [11.6, 3, 12.4], [10.4, 3, 7.4], 1.35, 1.2) < 1) return z < 8.8 ? M.black : coat;
    if (limb(at, [-7.4, 2.7, 14], [-9.6, 3, 9.4], 2.3, 1.5) < 1) return coat;
    if (limb(at, [-9.6, 3, 9.4], [-13.4, 3, 5.6], 1.4, 1.2) < 1) return u < -12.2 ? M.black : coat;
    return 0;
  });
}

/** All of them, by their names; and how big their blocks are. */
export const LOOSE: Readonly<Record<string, () => Volume>> = {
  ...Object.fromEntries(COATS.map((c, i) => [`pony${i}`, () => pony(c)])),
  'pony-gold': () => pony(GILT),
};
export const PONIED = { pony: PONY.big, 'pony-gold': PONY.big } as const;
