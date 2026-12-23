import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { cat, CAT_AT, ears, eyes, GINGER, tabby, whiskers } from './cat';
import { cloud, tube, wheel, within, type Part, type Vehicle } from './kit';
import { write } from './letters';

/** The cats' lorry: a flat-nosed cab with ears, and behind it what they cannot do without. */
const L = 104;
const W = 38;
const mid = W / 2;
const AXLES = { rear: 14, middle: 34, front: 88 } as const;
const R = 8.5;
const CAB = { back: 74, front: 100, roof: 39 } as const;

function body(): Volume {
  const v = new Volume(L, W, 58);
  // the frame
  v.pair(2, 5, 8, 78, 8, 12, M.steelDark);
  for (const x of [4, 24, 44, 64]) v.box(x, mid - 6, 8, x + 3, mid + 6, 11, M.gun);
  // the bed it all lies on, lamps at its end
  v.box(2, 3, 12, 72, W - 3, 14, M.catDark);
  v.pair(1, 8, 9, 3, 13, 12, M.tail);
  // the cab: a box with a slanting brow
  const front = (z: number): number => CAB.front - Math.max(0, z - 22) * 0.36;
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - mid);
      if (!within(x, CAB.back, front(z)) || !within(z, 9, CAB.roof)) return was;
      const h = 16 - Math.max(0, z - (CAB.roof - 3)) * 0.9;
      if (a > h) return was;
      const wheels = Math.hypot(x - AXLES.front, z - R) < 10.6 && a > 9;
      if (wheels) return 0;
      if (within(z, 24, 33) && a > h - 1.2 && within(x, 80, 91)) return M.glass;
      return M.cat;
    },
    [CAB.back, 0, 9, CAB.front, W, CAB.roof],
  );
  tabby(v, 5, 9);
  eyes(v, front, 8, 28, 5.2);
  // its mouth is the grille, with teeth in it; the nose is pink
  v.paint((x, y, z, was) => {
    const a = Math.abs(y - mid);
    if (x < front(z) - 1.4 || a > 11 || !within(z, 12, 19)) return was;
    const tooth = (a % 5) / 5;
    if (z > 18 || z < 13) return M.steelDark;
    return Math.abs(tooth - 0.5) * 6 < z - 13 ? M.line : M.seam;
  });
  v.box(CAB.front - 1, mid - 2, 20, CAB.front + 1, mid + 2, 23, M.catPink);
  v.box(CAB.front - 2, 3, 7, CAB.front + 2, W - 3, 11, M.steelDark);
  v.box(CAB.front + 1, 6, 8, CAB.front + 3, 11, 10, M.amber);
  v.box(CAB.front + 1, W - 11, 8, CAB.front + 3, W - 6, 10, M.amber);
  whiskers(v, CAB.front, 6, 18, 9);
  ears(v, 78, 11, CAB.roof - 2, 18, 11);
  // the hatch its driver looks out of
  v.shape(
    (x, y, z, was) => {
      const r = Math.hypot(x - 81, y - mid);
      return z > 31 && r < 5.6 ? (r < 4.8 ? 0 : M.catDark) : was;
    },
    [74, 10, 31, 88, 28, 40],
  );
  tube(v, [73, 4, 12], [73, 4, 46], 1.7, M.steelDark);
  return v;
}

/** What it carries: a tank of milk on its side, patched like the cow it came from. */
export function milk(): Volume {
  const [l, w, h] = [68, 34, 33];
  const v = new Volume(l, w, h);
  v.shape((x, y, z) => {
    const r = Math.hypot(y - w / 2, z - 17);
    const end = Math.min(x, l - x);
    if (z < 6 && (within(x, 8, 13) || within(x, 54, 59))) return Math.abs(y - 17) < 13 ? M.gun : 0;
    if (r > (end < 1 ? 11 : end < 2 ? 13.4 : end < 4 ? 14.8 : 15.6)) return 0;
    if (within(x, 18, 20) || within(x, 48, 50)) return M.catPink;
    // patched like the cow it came from, but not where its name is
    const named = within(x, 18, 50) && within(z, 11, 24) && Math.abs(y - w / 2) > 9;
    return !named && cloud(x / 9, y / 8 + 4, z / 8) > 0.57 ? M.black : M.white;
  });
  for (const back of [false, true])
    write('MILK', 1, (u, z) => {
      const x = back ? 45 - u : 22 + u;
      for (let i = 0; i < 14; i++) {
        const y = back ? w - 1 - i : i;
        if (!v.get(x, y, 14 + z)) continue;
        v.set(x, y, 14 + z, M.navy);
        return;
      }
    });
  // a lid on top, a walk beside it
  v.box(28, 14, 32, 40, 20, 33, M.steelDark);
  v.rod(2, 30, 33, 34, 17, 4, M.steel);
  return v;
}

export function lorry(): Vehicle {
  const tyre = wheel({ r: R, wide: 9, rim: 4.6, lugs: 18, hub: M.catLight });
  const axle = (name: string, x: number, side: number): Part => ({
    name,
    vol: tyre,
    pivot: [tyre.sx / 2, 0, tyre.sz / 2],
    at: [x - L / 2, side * 18.4, R],
    flip: side > 0,
  });
  return {
    name: 'cat-truck',
    size: [L, W, 58],
    parts: [
      { name: 'body', vol: body(), pivot: [L / 2, mid, 0], at: [0, 0, 0] },
      axle('wheel-rr', AXLES.rear, -1),
      axle('wheel-rl', AXLES.rear, 1),
      axle('wheel-mr', AXLES.middle, -1),
      axle('wheel-ml', AXLES.middle, 1),
      axle('wheel-fr', AXLES.front, -1),
      axle('wheel-fl', AXLES.front, 1),
      { name: 'load', vol: milk(), pivot: [34, 17, 0], at: [36 - L / 2, 0, 13], on: 'body' },
      { name: 'dog', vol: cat(GINGER), pivot: CAT_AT, at: [81 - L / 2, 0, 33], on: 'body' },
    ],
  };
}
