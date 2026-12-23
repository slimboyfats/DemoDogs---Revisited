import { sq } from '../engine/exact';
import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { ears, eyes, whiskers } from './cat';
import { cloud, curve, dice, tube, within } from './kit';
import { write } from './letters';

/** The cats' dairy, and what is left of the wood it stands in. */

/** Black patches on white, as on the cow it came from. */
const cow = (u: number, w: number, seed: number): number =>
  cloud(u / 7, w / 6, seed) > 0.56 ? M.black : M.white;

/** A bottle of milk as high as a house, with a face: it looks to the front. */
function bottle(): Volume {
  const n = 34;
  const v = new Volume(n, n, 72);
  const c = n / 2;
  const wide = curve([
    [0, 13],
    [2, 14],
    [38, 14],
    [50, 6.4],
    [59, 6.4],
  ]);
  v.shape((x, y, z) => {
    const r = Math.hypot(x - c, y - c);
    if (z > 59 || r > wide(z)) return 0;
    if (z < 2) return M.steelDark;
    // it is full up to its neck
    if (z > 44) return r > wide(z) - 1.6 ? M.glassHi : z < 47 ? M.white : 0;
    if (within(z, 5, 7) || within(z, 34, 36)) return M.catPink;
    return x > c + 3 || !within(z, 7, 34) ? M.white : cow(Math.atan2(y - c, x - c) * 14, z, 5);
  });
  const lid = (z: number): number => (within(z, 59, 61) ? 8.4 : 7.6);
  v.shape((x, y, z, was) => {
    const r = Math.hypot(x - c, y - c);
    if (!within(z, 58, 65) || r > lid(z)) return was;
    return z > 64 && r > 6.6
      ? 0
      : (Math.atan2(y - c, x - c) * 9 + 60) % 2 < 0.7
        ? M.pinkDark
        : M.catPink;
  });
  ears(v, c, 5, 64, 9, 5);
  const front = (z: number, a = 0): number => c + Math.sqrt(Math.max(0, sq(wide(z)) - a * a));
  eyes(v, front, 5.6, 25, 4.6);
  // a nose, and a mouth that goes up at both ends
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      if (within(z, 18, 20.6) && a < (z - 17.4) * 0.85 && x < front(z) + 1.6 && x > front(z) - 3)
        return M.catPink;
      const lips = Math.abs(Math.hypot(a - 3.6, z - 17.6) - 3.6) < 0.62 && z < 17;
      return was && lips ? M.seam : was;
    },
    [c + 6, 6, 11, n, n - 6, 22],
  );
  whiskers(v, c + 12.4, 6, 17, 8);
  return v;
}

/** Where they make the most of it: a hall patched like a cow, a row of ears for a roof, a bottle
 * beside it that can be seen from everywhere, and more of them running out of its door. */
export function dairy(): Volume {
  const [deep, wide, high] = [62, 108, 72];
  const v = new Volume(deep, wide, high);
  const [back, front, left, right] = [4, 44, 2, 72];
  const eaves = 25;
  const tooth = (right - left) / 4;
  v.shape((x, y, z) => {
    if (!within(x, back, front) || !within(y, left, right)) return 0;
    const u = (y - left) % tooth;
    const mid = Math.abs(u - tooth / 2);
    const top = eaves + 13 - mid * 1.5;
    if (z > top) return 0;
    const skin = Math.min(x - back, front - x, y - left, right - y);
    if (z > eaves - 1) {
      if (top - z < 1.8) return Math.floor(x / 4) % 2 ? M.cat : M.catDark;
      // the ears have pink in them, seen from the front
      if (skin > 1.4 || x < back + 2) return skin > 1.4 ? 0 : M.catDark;
      return top - z > 4 ? M.catPink : M.cat;
    }
    if (z < 1) return M.stoneDark;
    if (skin > 1.6) return within(z, 13, 14) && x < 20 ? M.woodDark : 0;
    if (z < 4) return M.catDark;
    if (z > eaves - 4) return M.catPink;
    const panes = x > front - 2 && within(z, 15, 20) && (y - left) % 8 < 5 && y > 52;
    return panes ? M.glassHi : cow(x + y, z, 9);
  });
  // two doors, one of them for the lorries, and yellow and black round them
  const door = (y0: number, y1: number, top: number): void => {
    v.shape(
      (x, y, z, was) => {
        if (!was) return was;
        const e = Math.min(y - y0, y1 - y, top - z);
        if (e > 2) return x > front - 2 ? 0 : M.seam;
        return e > 0 ? (Math.floor((y + z) / 3) % 2 ? M.yellow : M.black) : was;
      },
      [front - 4, y0, 1, front, y1, top],
    );
  };
  door(7, 27, 17);
  door(33, 50, 14);
  // what comes out of the other
  v.box(front - 3, 36, 5, deep, 47, 7, M.black);
  for (let x = front; x < deep; x += 2) v.box(x, 36, 6, x + 1, 47, 7, M.coal);
  for (const y of [35, 47]) v.box(front - 3, y, 4, deep, y + 1, 8, M.steel);
  for (const x of [front + 4, deep - 3])
    for (const y of [36, 46]) v.box(x, y, 0, x + 1, y + 1, 5, M.steelDark);
  for (const [i, x] of [front + 1, front + 7, front + 13].entries()) {
    const y = 41.5 + (dice(i, 3) - 0.5) * 2;
    v.rod(2, 7, 13, x + 1.5, y, 2.3, M.white).rod(2, 13, 15, x + 1.5, y, 1.2, M.white);
    v.rod(2, 15, 16, x + 1.5, y, 1.7, M.catPink);
  }
  // its name over the door, on a board of its own with lamps along it
  const [y0, z0] = [6, 40];
  for (const y of [y0 + 6, y0 + 31, y0 + 55]) v.box(front - 7, y, 24, front - 5, y + 2, z0, M.gun);
  v.box(front - 7, y0, z0, front - 4, y0 + 62, z0 + 22, M.catDark);
  v.box(front - 4, y0, z0, front - 3, y0 + 62, z0 + 22, M.cat);
  v.box(front - 4, y0 + 2, z0 + 2, front - 3, y0 + 60, z0 + 20, M.navy);
  write('MILK', 2, (u, w) => {
    for (const k of [0, 1]) v.set(front - 3, y0 + 8 + u, z0 + 4 + w * 2 + k, M.white);
  });
  for (let y = y0 + 1; y < y0 + 62; y += 5) {
    v.set(front - 3, y, z0 + 21, M.lamp);
    v.set(front - 3, y, z0, M.lamp);
  }
  // chimneys at its back, with rings
  for (const [y, top] of [
    [15, 62],
    [29, 54],
  ] as const) {
    v.rod(2, 20, top, back + 9, y, 3.6, M.catDark);
    for (const z of [top - 3, top - 9]) v.rod(2, z, z + 2, back + 9, y, 4, M.catPink);
  }
  // a pipe as thick as a cat from the hall to the bottle
  tube(v, [22, right - 2, 16], [22, right + 6, 16], 2.6, M.steel);
  tube(v, [32, right - 2, 10], [32, right + 6, 10], 1.8, M.steelDark);
  return v.stamp(bottle(), 10, wide - 35, 0);
}

/** Trunks they have cut, six in a heap. */
export function logs(): Volume {
  const [deep, long, high] = [38, 84, 32];
  const v = new Volume(deep, long, high);
  const r = 5.8;
  const c = deep / 2;
  const all = [
    [c - 11.6, r],
    [c, r],
    [c + 11.6, r],
    [c - 5.8, r + 10],
    [c + 5.8, r + 10],
    [c, r + 20],
  ] as const;
  for (const [i, [x0, z0]] of all.entries()) {
    const [from, to] = [2 + dice(i, 1) * 7, long - 2 - dice(i, 2) * 8];
    v.shape(
      (x, y, z, was) => {
        const far = Math.hypot(x - x0, z - z0);
        if (far > r || !within(y, from, to)) return was;
        const end = y < from + 1 || y > to - 1;
        if (end)
          return far > r - 1.2 ? M.barkDark : Math.floor(far * 0.9) % 2 ? M.wood : M.woodLight;
        if (far < r - 1.3) return M.woodLight;
        const turn = Math.atan2(z - z0, x - x0) * 3;
        const rough = cloud(turn, y / 9, i);
        if (z > z0 + 3 && cloud(x / 5, y / 7, i + 9) > 0.8) return M.moss;
        return rough > 0.6 ? M.barkDark : M.bark;
      },
      [
        Math.max(0, Math.floor(x0 - r)),
        0,
        Math.max(0, Math.floor(z0 - r)),
        Math.min(deep, Math.ceil(x0 + r)),
        long,
        Math.min(high, Math.ceil(z0 + r)),
      ],
    );
  }
  // what keeps them from rolling
  for (const y of [17, long - 19])
    for (const x of [0, deep - 2]) v.box(x, y, 0, x + 2, y + 2, 17, M.woodDark);
  return v;
}

/** What is left where a tree was, in the big blocks trees are made of. */
export function stump(i: number): Volume {
  const n = 8;
  const v = new Volume(n, n, 4 + (i % 2));
  const c = n / 2;
  return v.shape((x, y, z) => {
    const far = Math.hypot(x - c, y - c);
    const root = z < 1 && far < 3.9 && dice(x, y, i) > 0.45;
    if (far > 2.9) return root ? M.barkDark : 0;
    if (far > 2.1) return dice(x, y, z + i) > 0.5 ? M.bark : M.barkDark;
    if (z < v.sz - 1) return M.woodLight;
    return Math.floor(far * 1.6 + 0.3) % 2 ? M.wood : M.woodLight;
  });
}
