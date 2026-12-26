import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import { Volume } from '../engine/volume';
import { curve, within } from './kit';

/**
 * What a rival has on its head by what it is there for in a round (game/jobs.ts), beside the horns of the one that
 * comes for whoever plays here (signs.ts): black and white, as nothing else is that anybody wears, and one of them is
 * round and the other one stands up like a wall, so that they are told from one another from as far off as the horns
 * are. They face +x.
 */

/** Where in one of them the top of the head is. */
export const WORN: Readonly<Record<'cap' | 'shield', Vec3>> = {
  cap: [12, 12, 11],
  shield: [15.5, 13, 9],
};

/** A robber's: a thick cap in stripes with a bobble on it, and a black mask under it. */
function cap(): Volume {
  const c = 12;
  return new Volume(24, 24, 27).shape((x, y, z) => {
    const [dx, dy] = [x - c, y - c];
    const out = Math.hypot(dx, dy);
    // the mask, with two holes for the eyes
    if (z < 8) {
      if (z < 2 || dx < -3 || !within(out, 7.4, 9)) return 0;
      const eye = Math.hypot(Math.abs(dy) - 3.6, (z - 5) * 1.1) < 1.9;
      return dx > 5 && eye ? M.foam : M.black;
    }
    if (z < 12) return within(out, 6.5, 11.6) ? M.coal : 0;
    if (z < 22.5) {
      const r = Math.hypot(out, (z - 11) * 0.92);
      if (r < 10.6) return Math.floor((z - 12) / 2.6) % 2 ? M.black : M.foam;
    }
    return Math.hypot(out, z - 23) < 3.6 ? M.coal : 0;
  });
}

/** How wide a shield is on either side of its middle, from its lower tip up. */
const WIDE = curve([
  [0, 0.6],
  [4, 5],
  [9, 9.2],
  [15, 11.6],
  [19, 12],
  [28, 12],
]);

/** A guard's, on its back: as wide as the dog and half as high again, in four quarters with a light rim. */
function shield(): Volume {
  const mid = 13;
  return new Volume(8, 26, 28).shape((x, y, z) => {
    const side = Math.abs(y - mid);
    const wide = WIDE(z);
    // its upper edge comes to a point in the middle, and at both ends
    const top = 25.4 + Math.min(1.6, Math.abs(side - 6) * 0.45);
    if (side > wide || z > top) return 0;
    // it is bent, with its hollow side to whoever carries it
    const back = 0.4 + (side * side) / 34 + ((z - 14) * (z - 14)) / 90;
    if (x < back || x > back + 2.2) return 0;
    if (side > wide - 1.9 || z > top - 2) return M.steel;
    return y < mid === z > 14 ? M.black : M.foam;
  });
}

/** Both of them, by what they are called among the things there are. */
export const BADGES: Readonly<Record<string, () => Volume>> = {
  'hat-cap': cap,
  'hat-shield': shield,
};
