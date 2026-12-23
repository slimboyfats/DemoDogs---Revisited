import { sq } from '../engine/exact';
import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { cat, CAT_AT, HEAD, head, SCRATCH, snout, SOOT } from './cat';
import { dice, tube, within, type Part, type Vehicle } from './kit';

/** What the cats stand beside a road to watch it: guns on towers and in pits, and their radar. */

/** The gun's part of each: the head of a cat that turns, its pilot looking out on top. */
const gunner = (up: number, on: string, look = SCRATCH): readonly Part[] => [
  { name: 'head', vol: head(), pivot: HEAD.at, at: [0, 0, up], on },
  { name: 'gun', vol: snout(), pivot: [2, 5, 3], at: [13, 0, HEAD.mouth - 2.5], on: 'head' },
  { name: 'dog', vol: cat(look), pivot: CAT_AT, at: [-3, 0, 20], on: 'head' },
];

/** How high the floor of a tower is. */
const FLOOR = 40;

/** Four legs of steel that lean in, ties across, a floor with sandbags round it, a ladder. */
function legs(): Volume {
  const n = 54;
  const v = new Volume(n, n, FLOOR + 9);
  const c = n / 2;
  const at = (z: number): number => 21 - (z / FLOOR) * 6;
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    v.box(c + sx * 21 - 4, c + sy * 21 - 4, 0, c + sx * 21 + 4, c + sy * 21 + 4, 3, M.stoneDark);
    tube(
      v,
      [c + sx * at(0), c + sy * at(0), 0],
      [c + sx * at(FLOOR), c + sy * at(FLOOR), FLOOR],
      2.1,
      M.gun,
    );
    const [tx, ty] = sx === sy ? [-sx, sy] : [sx, -sy];
    for (const [z0, z1] of [
      [3, 20],
      [21, 38],
    ] as const) {
      const [a, b] = [at(z0), at(z1)];
      tube(v, [c + sx * a, c + sy * a, z0], [c + tx * b, c + ty * b, z1], 1, M.steelDark, true);
      tube(v, [c + tx * a, c + ty * a, z0], [c + sx * b, c + sy * b, z1], 1, M.steelDark, true);
      tube(v, [c + sx * b, c + sy * b, z1], [c + tx * b, c + ty * b, z1], 1.2, M.gun);
    }
  }
  // the floor, its rim in warning stripes
  v.shape(
    (x, y, z, was) => {
      const e = Math.min(x, y, n - x, n - y) - 5;
      if (e < 0 || !within(z, FLOOR - 2, FLOOR + 2)) return was;
      if (e < 1) return Math.floor((x + y) / 4) % 2 ? M.yellow : M.black;
      return z > FLOOR + 1 ? M.catDark : M.steelDark;
    },
    [5, 5, FLOOR - 2, n - 5, n - 5, FLOOR + 2],
  );
  // sandbags on its edge, two high, gaps to look through
  v.shape(
    (x, y, z, was) => {
      const e = Math.min(x, y, n - x, n - y) - 5;
      if (!within(e, 1, 6) || z < FLOOR + 2) return was;
      const along = Math.min(x, n - x) < 11 ? y : x;
      const row = Math.floor((z - FLOOR - 2) / 3.5);
      const u = (along + row * 4) % 8;
      if (row > 0 && Math.abs(along - c) < 8) return was;
      const round = Math.min(u, 8 - u) < 1 ? 0.8 : 0;
      if (e < 1.4 + round || e > 5.6 - round) return was;
      return u < 0.9 ? M.sandDark : dice(x, y, z) > 0.85 ? M.sandDark : M.canvas;
    },
    [5, 5, FLOOR + 2, n - 5, n - 5, FLOOR + 9],
  );
  // a ladder up one side, crates under it
  for (let z = 2; z < FLOOR; z += 4) v.box(4, c - 3, z, 5, c + 3, z + 1, M.steel);
  v.box(4, c - 4, 0, 5, c - 3, FLOOR, M.steelDark).box(4, c + 3, 0, 5, c + 4, FLOOR, M.steelDark);
  v.box(c - 9, c - 7, 0, c + 3, c + 5, 11, M.woodDark);
  v.box(c - 8, c - 8, 1, c + 2, c + 6, 10, M.wood);
  v.box(c + 4, c - 5, 0, c + 11, c + 2, 8, M.catDark);
  return v;
}

export function catTower(): Vehicle {
  const base = legs();
  return {
    name: 'cat-tower',
    size: [54, 54, 84],
    parts: [
      { name: 'body', vol: base, pivot: [27, 27, 0], at: [0, 0, 0] },
      ...gunner(FLOOR + 2, 'body'),
    ],
  };
}

/** A round pit of concrete with sandbags against it. */
function pit(): Volume {
  const n = 56;
  const v = new Volume(n, n, 13);
  const c = n / 2;
  v.shape((x, y, z) => {
    const r = Math.max(
      Math.abs(x - c),
      Math.abs(y - c),
      (Math.abs(x - c) + Math.abs(y - c)) * 0.72,
    );
    if (r > 27 - Math.max(0, z - 6) * 0.4) return 0;
    if (z > 11 && r < 20) return 0;
    if (r > 21) {
      // bags against its wall, one row on another
      const a = (Math.atan2(y - c, x - c) / Math.PI) * 14 + Math.floor(z / 4) * 0.5 + 28;
      if (z > 8 && r > 24) return 0;
      return a % 1 < 0.13 || z % 4 < 0.6 ? M.sandDark : M.canvas;
    }
    if (z > 9 && r > 17)
      return Math.floor((Math.atan2(y - c, x - c) / Math.PI) * 9 + 18) % 2 ? M.yellow : M.black;
    return dice(x, y, z) > 0.9 ? M.stoneDark : M.stone;
  });
  return v;
}

export function catTurret(): Vehicle {
  return {
    name: 'cat-turret',
    size: [56, 56, 50],
    parts: [
      { name: 'body', vol: pit(), pivot: [28, 28, 0], at: [0, 0, 0] },
      ...gunner(11, 'body', SOOT),
    ],
  };
}

/** The house the radar stands on: concrete, a steel door, a grille, its roof with a rim. */
function cabin(): Volume {
  const [l, w, h] = [52, 44, 30];
  const v = new Volume(l, w, h + 14);
  const mid = w / 2;
  v.shape(
    (x, y, z) => {
      const e = Math.min(x, y, l - x, w - y);
      const lean = Math.max(0, z - 20) * 0.12;
      if (e < 1 + lean) return 0;
      if (z > h - 3) return e < 4 + lean ? M.catDark : z < h - 2 ? M.cat : 0;
      if (within(z, 20, 23) && e < 2.2) return Math.floor((x + y) / 4) % 2 ? M.yellow : M.black;
      return dice(x, y, z) > 0.93 ? M.stoneDark : M.stone;
    },
    [0, 0, 0, l, w, h],
  );
  // the door and a grille on the side one looks at, a lamp over it
  v.box(17, 1, 0, 29, 3, 16, M.catDark);
  v.box(18, 0, 1, 28, 2, 15, M.cat);
  v.box(25, 0, 7, 27, 1, 9, M.yellow);
  v.paint((x, y, z, was) =>
    y < 2 && within(x, 34, 45) && within(z, 6, 14)
      ? Math.floor(z) % 2
        ? M.seam
        : M.steelDark
      : was,
  );
  v.box(21, 0, 17, 25, 2, 19, M.lamp);
  // boxes and pipes on the roof, the drum the dish turns on
  v.box(5, 6, h - 2, 13, 16, h + 3, M.steelDark);
  v.box(6, 7, h + 3, 12, 15, h + 4, M.gun);
  v.box(40, 28, h - 2, 47, 37, h + 5, M.steelDark);
  v.rod(2, h - 2, h + 12, 26, mid, 7, M.gun);
  v.rod(2, h + 3, h + 6, 26, mid, 8.4, M.cat);
  return v;
}

/** The dish, hollow in front (+x), with the bones of a fish for an aerial. */
function dish(): Volume {
  const [l, w, h] = [30, 72, 56];
  const v = new Volume(l, w, h);
  const [cy, cz] = [w / 2, 29];
  const back = (r: number): number => 7 + (r * r) / 92;
  v.shape((x, y, z) => {
    const r = Math.hypot((y - cy) / 1.28, z - cz);
    if (r > 27) return 0;
    const b = back(r);
    if (x < b || x > b + 2.6) return 0;
    if (r > 25) return M.cat;
    if (x < b + 1.2) return M.catDark;
    const rib =
      Math.abs((((Math.atan2(z - cz, (y - cy) / 1.28) / Math.PI) * 6 + 12) % 1) - 0.5) > 0.44;
    return rib || within(r, 13, 14) ? M.plate : M.line;
  });
  // the yoke behind it
  v.box(1, cy - 5, 0, 8, cy + 5, 34, M.gun);
  v.box(0, cy - 8, 0, 9, cy + 8, 5, M.steelDark);
  // what listens in front of it is the bones of a fish, standing on its tail, held by three stays
  for (const [y, z] of [
    [cy, 7],
    [cy - 26, cz + 12],
    [cy + 26, cz + 12],
  ] as const)
    tube(v, [13, y, z], [22, cy, cz], 0.8, M.steelDark, true);
  v.box(21, cy - 1, 12, 24, cy + 1, 40, M.line);
  for (const [z, r] of [
    [19, 5],
    [23, 7],
    [27, 8],
    [31, 8],
    [35, 6],
  ] as const)
    for (const s of [-1, 1]) tube(v, [22.5, cy, z], [22.5, cy + s * r, z - 2.4], 0.8, M.line, true);
  v.shape(
    (x, y, z, was) => {
      if (!within(x, 21, 25)) return was;
      const a = Math.abs(y - cy);
      // its tail, then its head with a red eye to each side
      if (within(z, 9, 15)) return a < (15 - z) * 1.1 + 0.5 && a > (12 - z) * 0.9 ? M.line : was;
      if (!within(z, 38, 47)) return was;
      if (a > 6 * Math.sqrt(1 - sq((z - 40) / 7.2) || 0)) return was;
      return within(z, 40, 43) && within(a, 2, 4) ? M.signalRed : M.line;
    },
    [20, cy - 9, 8, 26, cy + 9, 48],
  );
  return v;
}

export function catRadar(): Vehicle {
  return {
    name: 'cat-radar',
    size: [52, 44, 100],
    parts: [
      { name: 'body', vol: cabin(), pivot: [26, 22, 0], at: [0, 0, 0] },
      { name: 'head', vol: dish(), pivot: [5, 36, 0], at: [0, 0, 42], on: 'body' },
      { name: 'dog', vol: cat(SCRATCH), pivot: CAT_AT, at: [14, -10, 27], on: 'body' },
    ],
  };
}
