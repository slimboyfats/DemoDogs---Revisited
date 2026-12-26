import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { within } from './kit';

/** What something new comes in (game/present.ts): as wide as it is with its lid, how high that is, and
 * how high the bow on top of it. In blocks as big as a tree's, so that it is as big as a van. */
export const GIFT = { wide: 27, high: 23, bow: 12 } as const;
export const GIFTS: Readonly<Record<string, number>> = { gift: 2 };

/** A present as one draws one: a box in pink with white dots and a lid that stands out, a golden ribbon
 * both ways round it, and a great golden bow. None of that is the colour of a side, of a weapon or of any
 * ground there is. */
export function gift(): Volume {
  const { wide, high, bow } = GIFT;
  const v = new Volume(wide, wide, high + bow);
  const c = wide / 2;
  /** Whether a face has one of the dots there, in rows that stand between one another. */
  const dot = (u: number, w: number): boolean => {
    const row = Math.floor(w / 5);
    const [a, b] = [(((u + (row % 2) * 4) % 8) + 8) % 8, w - row * 5];
    return within(a, 3, 5) && within(b, 1.5, 3.5);
  };
  return v.shape((x, y, z) => {
    const [a, b] = [Math.abs(x - c), Math.abs(y - c)];
    if (z < high) {
      const lid = z > high - 7;
      if (Math.max(a, b) > (lid ? c : c - 1.6)) return 0;
      if (Math.min(a, b) < 2.6) return Math.min(a, b) < 1 ? M.prizeLight : M.prize;
      if (lid && z < high - 5.6) return M.pinkDark;
      const top = z > high - 1;
      const face = a > b ? y : x;
      return (top ? dot(x - c, y) : dot(face - c, z)) ? M.white : lid ? M.sweetPink : M.pink;
    }
    // a knot, and a loop to each of the four sides
    const q = z - high;
    if (Math.hypot(a, b, (q - 2.5) * 0.9) < 3.1) return M.prizeLight;
    const [out, off] = [Math.max(a, b), Math.min(a, b)];
    const loop = Math.hypot((out - 6.6) * 0.82, (q - 1.2 - out * 0.52) * 1.05);
    if (off > 2.6 || loop > 4.7 || (loop < 2.1 && off < 2.7)) return 0;
    return loop > 3.8 ? M.prize : M.prizeLight;
  });
}
