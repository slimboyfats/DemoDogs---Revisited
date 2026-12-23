import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { paw } from './camp';
import { dice, within } from './kit';
import { write } from './letters';

/** What the cats bring to a town they have taken: cages for whom they caught there, and banners. */

/** How big a cage is, in its own blocks: from its back to its front, from side to side, the top of its
 * floor and what is over it, and how far apart its bars are. */
export const CAGE = { deep: 34, wide: 50, floor: 3, roof: 26, bars: 7 } as const;

/** Whom they caught is locked up in it, behind bars on every side and over their heads, for all to
 * see; behind it stand the ears of whoever says whose they are. */
export function cage(): Volume {
  const { deep, wide, floor, roof, bars } = CAGE;
  const high = 44;
  const v = new Volume(deep + 4, wide, high);
  const c = wide / 2;
  v.shape((x, y, z) => {
    if (x > deep) return 0;
    const [ex, ey] = [Math.min(x, deep - x), Math.min(y, wide - y)];
    const e = Math.min(ex, ey);
    if (z < floor) {
      if (z < 1) return e < 1 ? 0 : M.steelDark;
      if (e < 2.4) return Math.floor((x + y + z) / 3) % 2 ? M.yellow : M.black;
      // straw to lie on
      return dice(x, y, 3) > 0.45 ? M.woodLight : M.dryGrass;
    }
    if (ex < 3 && ey < 3 && z < roof + 2) return z > roof ? M.brass : M.cat;
    if (z < roof) {
      if (e < 1 || e > 2) return 0;
      const along = Math.floor(ex < ey ? y : x);
      return along % bars === 3 ? M.steel : 0;
    }
    if (z < roof + 2 && e < 2.4) return z > roof + 1 ? M.catLight : M.cat;
    return z < roof + 1 && Math.floor(y) % (bars + 3) === 9 ? M.steel : 0;
  });
  // its door, and what keeps it shut
  for (const y of [c - 9, c + 8]) v.box(deep - 2, y, floor, deep, y + 1, roof, M.catDark);
  v.box(deep - 2, c - 9, 14, deep, c + 9, 15, M.catDark);
  for (let y = c - 13; y < c + 13; y++) {
    const z = 15 + Math.abs(y - c + 0.5) * 0.28;
    v.set(deep, Math.floor(y), Math.floor(z), Math.floor(y) % 3 ? M.chrome : M.gun);
  }
  v.shape(
    (x, y, z, was) => {
      const [a, up] = [Math.abs(y - c), z - 6];
      if (up < 8) {
        const rims = a > 4 && (up < 1 || up > 7);
        if (a > 5 || rims) return was;
        const hole = Math.hypot(a, up - 5) < 1.5 || (a < 1 && within(up, 2, 5));
        return x > deep + 2 && hole ? M.black : up > 7 || up < 1 ? M.petalYellow : M.brass;
      }
      const r = Math.hypot(a, up - 8);
      return within(r, 2, 4) && x < deep + 2 ? M.chrome : was;
    },
    [deep, c - 6, 6, deep + 3, c + 6, 20],
  );
  // a board with ears, and what it says
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      const up = z - roof - 1;
      if (up < 0 || a > 17) return was;
      if (up < 11) {
        if (a > 16 && (up < 1 || up > 10)) return was;
        const edge = a > 16 || up < 1 || up > 10;
        return edge ? M.catLight : x > 2 ? M.catDark : M.cat;
      }
      // an ear is widest where it stands
      const thin = Math.abs(a - 11.6) + (up - 11) * 0.78;
      if (thin > 5.4) return was;
      return x > 2 && thin < 3.2 && up < 16 ? M.catPink : M.cat;
    },
    [0, 0, roof, 3, wide, high],
  );
  write('MINE', 1, (u, w) => v.set(2, Math.floor(c - 11.5) + u, roof + 3 + w, M.white));
  return v;
}

/** A banner on a pole, violet, their paw on it: so that nobody forgets whose town it is now. */
export function banner(): Volume {
  const [wide, high] = [30, 78];
  const v = new Volume(7, wide, high);
  const c = wide / 2;
  v.box(1, c - 3, 0, 6, c + 3, 3, M.stoneDark);
  v.box(2, c - 1, 3, 4, c + 1, high - 3, M.gun);
  v.box(2, c - 1, high - 3, 4, c + 1, high, M.brass);
  v.box(2, 1, high - 8, 4, wide - 1, high - 6, M.brass);
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      // two tails, and it hangs in folds
      const from = 28 + (12 - Math.min(12, a)) * 0.7;
      if (a > 12.5 || z < from || z > high - 8) return was;
      const fold = Math.sin(y * 0.9 + z * 0.06) * 0.7 + 4.4;
      if (x < fold - 0.7 || x > fold + 0.7) return was;
      if (a > 11 || z < from + 2) return M.catPink;
      return paw(z - 50, y - c, 11) ? M.white : Math.sin(y * 0.9) > 0.6 ? M.catLight : M.cat;
    },
    [3, 0, 26, 7, wide, high - 7],
  );
  return v;
}
