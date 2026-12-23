import { cube, pow, sq } from '../engine/exact';
import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { cat, CAT_AT, ears, eyes, SCRATCH, tabby, whiskers } from './cat';
import { cloud, curve, dice, tube, within, type Vehicle } from './kit';
import { claw } from './king';
import { LEGS } from './stride';

/**
 * The cats' general: a head of iron as big as a house on two red boots, and he jumps. A cap with
 * more gold on it than he has earned, a patch over one eye, a moustache he is proud of.
 */

/** The piston each leg hangs on: steel, a striped sleeve over it, a ball for a knee. */
function thigh(): Volume {
  const v = new Volume(26, 26, 46);
  const c = 13;
  v.shape((x, y, z) => {
    const r = Math.hypot(x - c, y - c);
    if (Math.hypot(r, z - 6) < 7.4) return r < 4 || z > 9 ? M.steel : M.steelDark;
    if (z < 18) return z > 6 && r < 5 ? M.chrome : 0;
    if (r > (z > 40 ? 9 : z < 21 ? 11.6 : 10.6)) return 0;
    if (z < 21) return M.catPink;
    return Math.floor(z) % 9 < 3 ? M.catDark : M.cat;
  });
  v.rod(1, 0, 26, 38, 13, 6, M.gun).rod(1, 0, 26, 38, 13, 3, M.steel);
  return v;
}

/** The shaft of a boot: shiny red leather, a cuff turned down at the knee, two straps round it. */
function shaft(): Volume {
  const n = 40;
  const v = new Volume(n, n, 54);
  const c = 20;
  const wide = curve([
    [0, 11],
    [8, 11.4],
    [16, 13],
    [32, 15.4],
    [54, 15.6],
  ]);
  v.shape((x, y, z) => {
    const r = Math.hypot(x - c, y - c);
    // the cuff hangs over it, its edge in points
    const k = Math.abs((((Math.atan2(y - c, x - c) / Math.PI + 1) * 6) % 1) - 0.5) * 2;
    const from = 38 - (1 - k) * 6;
    if (z > from) {
      if (r > 19 || (z > 50 && r < 14)) return 0;
      if (z < from + 2.2 || z > 51.5) return M.petalYellow;
      return r < 14 ? M.leather : dice(x, y, z) > 0.96 ? M.red : M.redDark;
    }
    if (r > wide(z) + (within(z, 8, 12) || within(z, 21, 25) ? 1 : 0)) return 0;
    if (within(z, 8, 12) || within(z, 21, 25)) {
      // a buckle in front on each strap
      const [a, b] = [Math.abs(y - c), Math.abs(z - (z < 15 ? 10 : 23))];
      if (x > c && a < 5) return a > 3.4 || b > 1.2 ? M.brass : M.black;
      return M.black;
    }
    // creases at the ankle
    if (z < 8 && Math.floor(z + cloud(x / 6, y / 6) * 3) % 3 === 0) return M.redDark;
    return x < c - 9 && Math.abs(y - c) < 1 ? M.redDark : M.red;
  });
  return v;
}

/** The boot's foot: a heel, a sole, a cap of steel with three claws through it, a spur behind. */
function foot(): Volume {
  const [long, wide, high] = [70, 36, 26];
  const v = new Volume(long, wide, high);
  const c = wide / 2;
  const top = curve([
    [8, 24],
    [26, 24],
    [34, 18],
    [48, 15],
    [58, 9],
    [62, 4],
  ]);
  const half = curve([
    [8, 11],
    [14, 12.6],
    [28, 13],
    [44, 16.4],
    [56, 14],
    [62, 9],
  ]);
  v.shape((x, y, z) => {
    const a = Math.abs(y - c);
    if (!within(x, 8, 62)) return 0;
    const h = half(x);
    if (z < 5) {
      // the arch between the heel and the ball of the foot
      if (within(x, 24, 33) && z < 3) return 0;
      return a < h + 0.8 ? (z < 1.2 && Math.floor(x) % 4 < 2 ? M.tread : M.tyre) : 0;
    }
    const up = (z - 5) / Math.max(1, top(x) - 5);
    if (z > top(x) || a > h * Math.sqrt(Math.max(0.12, 1 - cube(up) * 0.75))) return 0;
    if (x > 45) return x < 47 ? M.gun : Math.floor(x) % 7 === 0 && a > h - 3 ? M.steel : M.chrome;
    if (z < 7) return M.petalYellow;
    return Math.abs(x - 30) < 1 ? M.redDark : M.red;
  });
  for (const y of [-9, 0, 9])
    for (let i = 0; i < 11; i++) {
      const r = 2.8 - i * 0.2;
      const [x, z] = [57 + i, 9.5 - i * 0.35 - Math.max(0, i - 6) * 0.9];
      v.shape(
        (px, py, pz, was) =>
          Math.hypot(py - c - y, pz - z) < r + 0.3 && within(px, x, x + 1) ? M.line : was,
        [x, 0, 0, x + 1, wide, 16],
      );
    }
  // the spur: a star on a stalk
  v.box(3, c - 1, 14, 9, c + 1, 16, M.brass);
  v.shape(
    (x, y, z, was) => {
      const [u, w] = [x - 4, z - 15];
      const r = Math.hypot(u, w);
      const k = Math.abs((((Math.atan2(w, u) / Math.PI + 1) * 4) % 1) - 0.5) * 2;
      return Math.abs(y - c) < 1 && r < 2.4 + k * 2.4
        ? r < 1.2
          ? M.steelDark
          : M.petalYellow
        : was;
    },
    [0, c - 1, 9, 9, c + 1, 21],
  );
  return v;
}

/** What his legs hang on and his head turns on; his medals are on it, and there are a lot of them. */
function hips(): Volume {
  const v = new Volume(44, 60, 24);
  const [cx, cy] = [20, 30];
  v.rod(1, 4, 56, 11, cx, 8, M.gun).rod(1, 7, 53, 11, cx, 9.4, M.catDark);
  v.shape((x, y, z, was) => {
    const r = Math.hypot(x - cx, y - cy);
    if (within(z, 4, 20) && r < 19 - Math.abs(z - 12) * 0.4)
      return z > 16 ? M.steelDark : Math.floor(z) % 5 === 0 ? M.seam : M.cat;
    return z >= 20 && r < 15 ? (z > 22 ? M.gun : M.steel) : was;
  });
  tabby(v, 6, 9);
  // on ribbons, in front, where all can see them
  for (const [i, m] of [M.kerbRed, M.sky, M.green, M.orange, M.white].entries()) {
    const y = cy - 12 + i * 6;
    const x = cx + Math.sqrt(sq(19) - sq(y - cy));
    const at = Math.floor(x);
    v.box(at - 2, y - 2, 11, at + 1, y + 2, 17, m);
    v.box(at - 2, y - 1, 11, at + 1, y + 1, 17, M.white);
    v.rod(0, at - 2, at + 1.6, y, 8, 3, i % 2 ? M.chrome : M.petalYellow);
  }
  return v;
}

/** His head: nine tons of it. */
const FACE = { long: 82, wide: 112, high: 82, rear: 34 } as const;
const front = curve([
  [2, 54],
  [10, 62],
  [20, 65],
  [34, 63],
  [48, 54],
  [56, 44],
]);
function head(): Volume {
  const { long, wide, high } = FACE;
  const v = new Volume(long, wide, high);
  const c = wide / 2;
  const rear = curve([
    [2, 22],
    [12, 12],
    [30, 9],
    [46, 14],
    [56, 24],
  ]);
  const half = curve([
    [2, 20],
    [10, 31],
    [24, 36],
    [38, 34],
    [50, 27],
    [56, 19],
  ]);
  v.shape((x, y, z) => {
    if (z > 56) return 0;
    const a = Math.abs(y - c);
    if (z < 2) return Math.hypot(x - FACE.rear, a) < 17 ? M.gun : 0;
    const h = half(z) - pow(Math.max(0, x - 42), 1.35) * 0.32 - Math.max(0, 22 - x) * 0.75;
    return a > h || x < rear(z) || x > front(z) ? 0 : M.cat;
  });
  tabby(v, 11, 17);
  // plates: a seam round behind his cheeks and one round his crown, bolts beside them
  v.paint((x, y, z, was) => {
    if (was !== M.cat && was !== M.catDark) return was;
    const a = Math.abs(y - c);
    if (Math.floor(x) === 28 || Math.floor(z) === 44) return M.seam;
    if (Math.floor(x) === 30 && Math.floor(z) % 6 === 0) return M.steel;
    if (Math.floor(z) === 42 && Math.floor(a + x) % 7 === 0) return M.steel;
    return was;
  });
  eyes(v, front, 16.5, 34, 11);
  // a patch over one of them, its strap up under the cap and down behind the ear
  v.paint((x, y, z, was) => {
    const a = y - c;
    if (x > front(z) - 4 && Math.hypot(a - 16.5, (z - 34) * 1.12) < 12.4) return M.black;
    const strap = Math.abs(z - 34 - (a - 16.5) * 0.42);
    return strap < 1.7 && x > 24 ? M.black : was;
  });
  // cheeks, a nose, and what is in between: the hole his mouth is
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      if (x < 50) return was;
      const r = Math.hypot((a - 9) / 13, (z - 17) / 9.4, Math.max(0, x - 66) / 9);
      if (r < 1)
        return within(x, 71, 73) && (Math.floor(a) + Math.floor(z)) % 5 === 0
          ? M.catDark
          : M.catLight;
      if (z < 11 && a < 15) return x > 60 ? 0 : M.seam;
      return was;
    },
    [50, c - 26, 0, long, c + 26, 28],
  );
  v.shape(
    (x, y, z, was) =>
      Math.abs(y - c) < 7.4 - (27 - z) * 0.75 && within(z, 19, 27) && x < 77 ? M.catPink : was,
    [64, c - 8, 19, long, c + 8, 27],
  );
  // the moustache, white, brushed out to both sides and up
  for (const s of [-1, 1])
    for (let i = 0; i <= 40; i++) {
      const k = i / 40;
      const r = 5.2 * (1 - pow(k, 1.7)) + 0.9;
      const [x, y, z] = [72 - k * k * 16, c + s * (5 + k * 40), 14.5 - k * 5 + cube(k) * 22];
      v.shape(
        (px, py, pz, was) =>
          Math.hypot(px - x, py - y, (pz - z) * 1.15) < r
            ? Math.floor(pz - z + k * 9) % 3 === 0
              ? M.boneDark
              : M.white
            : was,
        [
          Math.max(0, Math.floor(x - r)),
          Math.max(0, Math.floor(y - r)),
          Math.max(0, Math.floor(z - r)),
          Math.min(long, Math.ceil(x + r)),
          Math.min(wide, Math.ceil(y + r)),
          Math.min(high, Math.ceil(z + r)),
        ],
      );
    }
  whiskers(v, 66, 24, 25, 20);
  ears(v, 22, 26, 45, 34, 18);
  // the post his seat is on, up through the cap; pipes behind
  v.rod(2, 54, 72, 30, c, 7, M.steelDark);
  for (const s of [-1, 1]) {
    tube(v, [16, c + s * 13, 22], [6, c + s * 15, 44], 4.4, M.steelDark);
    tube(v, [8, c + s * 14.6, 40], [6, c + s * 15, 45], 2.6, M.seam);
  }
  return v;
}

/** His cap: the peak black, a band of red and gold, the crown wide, a paw of gold in front. */
function cap(): Volume {
  const n = 76;
  const v = new Volume(n, n, 26);
  const c = n / 2 - 2;
  const mid = n / 2;
  v.shape((x, y, z) => {
    const [u, w] = [x - c, y - mid];
    const r = Math.hypot(u, w);
    // the peak, out over his eyes and a little down
    if (u > 4 && z < 4.6 - Math.max(0, r - 22) * 0.12) {
      const out = Math.hypot(u * 0.86, w * 0.94);
      if (out < 32 && r > 21 && z > 2.4 - Math.max(0, r - 24) * 0.3)
        return out > 29.6 ? M.petalYellow : M.black;
    }
    if (r < 21 && z < 14) {
      if (r < 17) return 0;
      if (z < 1) return M.black;
      return within(z, 4, 11) ? M.kerbRed : M.petalYellow;
    }
    // the crown leans back and is wider than his head
    const tilt = z - 12 - u * 0.1;
    if (tilt < 0 || tilt > 10) return 0;
    const wide = 31 - sq(Math.max(0, tilt - 6)) * 0.28 - Math.max(0, 3 - tilt) * 2.6;
    if (r > wide) return 0;
    if (tilt < 1.6 && r < 18) return 0;
    return r > wide - 1.4 && within(tilt, 3, 5) ? M.petalYellow : M.catDark;
  });
  // a hole for his seat, and on top the mark of his army
  v.shape((x, y, z, was) => {
    const [u, w] = [x - c + 4, y - mid];
    const r = Math.hypot(u, w);
    if (r < 8) return 0;
    if (!was || z < 16) return was;
    if (r < 10) return M.petalYellow;
    const k = Math.abs((((Math.atan2(w, u) / Math.PI + 1) * 4) % 1) - 0.5) * 2;
    return within(r, 14, 26) && k > 0.62 && was === M.catDark ? M.cat : was;
  });
  for (let i = 0; i < 4; i++) {
    const [a, b, r] = [
      [0, 9.5, 3.4],
      [-4, 14, 1.8],
      [0, 15.4, 1.8],
      [4, 14, 1.8],
    ][i] as [number, number, number];
    v.rod(0, c + 18, c + 24.5, mid + a, b, r, M.brass);
  }
  return v;
}

/** What falls open under his cheeks before he throws something out of there. */
function jaw(): Volume {
  const v = new Volume(48, 42, 12);
  const c = 21;
  v.shape((x, y, z) => {
    const a = Math.abs(y - c);
    const h = 18 - sq(Math.max(0, x - 30)) * 0.046;
    if (a > h) return 0;
    if (z < 7) return z < 1 && a > h - 1 ? 0 : M.catLight;
    if (z < 8) return a < 7 ? M.tongue : a < h - 3 ? M.seam : M.catLight;
    const k = ((x + a) % 6) / 6;
    return a > h - 3 && x > 14 && Math.abs(k - 0.5) * 8 < 12 - z ? M.line : 0;
  });
  return v;
}

export function boots(): Vehicle {
  const [t, s, f] = [thigh(), shaft(), foot()];
  const leg = (side: 'r' | 'l'): Vehicle['parts'] => [
    {
      name: `thigh-${side}`,
      vol: t,
      pivot: [13, 13, 38],
      at: [0, side === 'r' ? -25 : 25, 0],
      on: 'hips',
    },
    {
      name: `shin-${side}`,
      vol: s,
      pivot: [20, 20, 46],
      at: [0, 0, -LEGS.thigh],
      on: `thigh-${side}`,
    },
    {
      name: `foot-${side}`,
      vol: f,
      pivot: [20, 18, LEGS.foot],
      at: [0, 0, -LEGS.shin],
      on: `shin-${side}`,
    },
  ];
  const c = FACE.wide / 2;
  return {
    name: 'cat-boots',
    size: [110, 120, 190],
    parts: [
      {
        name: 'hips',
        vol: hips(),
        pivot: [20, 30, 11],
        at: [0, 0, LEGS.thigh + LEGS.shin + LEGS.foot + 6],
      },
      ...leg('r'),
      ...leg('l'),
      { name: 'torso', vol: head(), pivot: [FACE.rear, c, 0], at: [0, 0, 11], on: 'hips' },
      { name: 'jaw', vol: jaw(), pivot: [4, 21, 7], at: [24, 0, 5], on: 'torso' },
      { name: 'cap', vol: cap(), pivot: [36, 38, 0], at: [0, 0, 49], on: 'torso' },
      { name: 'dog', vol: cat(SCRATCH), pivot: CAT_AT, at: [-4, 0, 72], on: 'torso' },
      { name: 'arm-r', vol: claw(), pivot: [11, 11, 0], at: [2, -40, 14], on: 'torso' },
      { name: 'arm-l', vol: claw(), pivot: [11, 11, 0], at: [2, 40, 14], on: 'torso' },
    ],
  };
}
