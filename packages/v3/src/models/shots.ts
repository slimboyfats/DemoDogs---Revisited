import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { dice } from './kit';

/** What is shot with. */

/** How many blocks a round of a machine gun is long and wide, as it is modelled. */
export const TRACER = { long: 10, wide: 3 } as const;

/** A round that is all fire: a white hot head, gold behind it, and a thin red tail. */
export function tracer(): Volume {
  const { long, wide } = TRACER;
  return new Volume(long, wide, wide).shape((x, y, z) => {
    const mid = Math.abs(y - wide / 2) < 0.6 ? 0 : 1;
    const out = mid + (Math.abs(z - wide / 2) < 0.6 ? 0 : 1);
    if (out > (x > 4 && x < long - 1 ? 1 : 0)) return 0;
    if (x > 7) return M.fireHot;
    if (x > 4) return out ? M.fireGold : M.fireHot;
    return x > 2 ? M.fire : M.flame;
  });
}

/** A lump that flies along x, white hot in front: slow enough to be seen, and driven round. */
export function slug(): Volume {
  return new Volume(6, 4, 4).shape((x, y, z) => {
    const rims = [Math.min(y, 4 - y), Math.min(z, 4 - z)].filter((d) => d < 1).length;
    if (rims === 2 && (x < 1 || x > 5)) return 0;
    if (x > 4.9) return M.fireHot;
    return x < 1 ? M.catPink : M.catShot;
  });
}

/** What a very big cat coughs up: a matted cube of its own hair, and it goes off. */
export function hairball(): Volume {
  const n = 15;
  const [from, to] = [2, n - 2];
  return new Volume(n, n, n).shape((x, y, z) => {
    const at = [x, y, z].map((v) => (v < from ? from - v : v > to ? v - to : 0));
    const out = at.filter((v) => v > 0).length;
    const wild = dice(x, y, z);
    // hairs that stand off it, and its corners rubbed off
    if (out > 1) return 0;
    if (out === 1) return wild > 0.72 ? (wild > 0.9 ? M.catPink : M.catDark) : 0;
    const rims = [x, y, z].filter((v) => v < from + 1 || v > to - 1).length;
    if (rims === 3) return 0;
    // it glows out of its cracks
    if (rims && dice(Math.floor(x / 2), Math.floor(y / 2) + 9, Math.floor(z / 2)) > 0.8)
      return M.catShot;
    return wild > 0.55 ? M.catLight : wild > 0.2 ? M.cat : M.catDark;
  });
}

/** What the road train throws: a ball of wool as they come, square and wound, and it goes off. */
export function yarn(): Volume {
  const n = 15;
  return new Volume(n, n, n).shape((x, y, z) => {
    const rims = [x, y, z].filter((v) => v < 2 || v > n - 2).length;
    const corners = [x, y, z].filter((v) => v < 1 || v > n - 1).length;
    if (corners > 1 || rims === 3) return 0;
    // each side is wound another way
    const way = x < 1.6 || x > n - 1.6 ? y + z : y < 1.6 || y > n - 1.6 ? x - z + n : x + y * 0.4;
    const k = way % 4;
    return k < 1.1 ? M.catShot : k < 2.6 ? M.pink : M.white;
  });
}

/** What the general throws: a black block of a bomb with a paw on every side, its fuse alight. */
export function bombe(): Volume {
  const n = 15;
  const top = n - 3;
  return new Volume(n, n, n).shape((x, y, z) => {
    const [ox, oy] = [Math.abs(x - n / 2), Math.abs(y - n / 2)];
    if (z > top) {
      if (ox > 2 || oy > 2) return 0;
      if (z < top + 1) return M.steelDark;
      return ox < 1 && oy < 1 ? (z > n - 1 ? M.fireHot : M.fire) : 0;
    }
    const near = [Math.min(x, n - x), Math.min(y, n - y), Math.min(z, top - z)].filter(
      (d) => d < 2,
    );
    if (near.length === 3) return 0;
    if (near.length === 2 && near.every((d) => d < 1)) return 0;
    // the paw: a pad and three toes, on each of the four sides
    const side = oy > ox ? x - n / 2 : y - n / 2;
    const up = z - top / 2;
    const pad = Math.abs(side) < 2.6 && up > -3.6 && up < -0.4;
    const toes = [-3, 0, 3].some((a) => Math.abs(side - a) < 1.1 && up > 0.9 && up < 3.4);
    if (Math.max(ox, oy) > n / 2 - 1 && (pad || toes)) return M.catPink;
    return near.length ? M.steelDark : M.black;
  });
}
