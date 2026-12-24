import { cube, pow } from '../engine/exact';
import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { cat, CAT_AT, ears, eyes, GINGER, HEAD, head, SCRATCH, tabby, whiskers } from './cat';
import { cloud, curve, dice, tube, wheel, within, type Part, type Vehicle } from './kit';
import { milk } from './lorry';
import { claw, tail } from './king';

/**
 * LONG TOM: the cats' road train, one cat of iron from its whiskers to its tail as long as six
 * lorries. In front is its head, and every wagon is another length of the same striped back, on
 * paws with wheels in them: one with a gun, one with their milk, one that throws balls of wool, and
 * the last one wags.
 */
export const WAGON = { long: 94, wide: 48, high: 40 } as const;
const { long: L, wide: W } = WAGON;
const mid = W / 2;
const R = 9.5;
/** Where the axles of a wagon are along it. */
const AXLES = { rear: 17, middle: 38, front: 76 } as const;
const HUB = M.catLight;
/** How far it is from one stripe on its back to the next. */
const STRIPE = 15;

const tyre = (): Volume => wheel({ r: R, wide: 9, rim: 5.2, lugs: 18, hub: HUB });

/** A length of its body: a round striped back, drawn in where it bends, plates of steel below. */
function trunk(v: Volume, from: number, to: number, seed: number, high = 40): void {
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - mid);
      const end = Math.min(x - from, to - x);
      const w = 20.5 - Math.max(0, 7 - end) * 0.7;
      const h = high - Math.max(0, 8 - end) * 0.9;
      if (z < 8 || z > h) return was;
      const up = Math.max(0, (z - 20) / (h - 19));
      if (pow(a / w, 3.4) + cube(up) > 1) return was;
      return z < 10 ? M.steelDark : M.cat;
    },
    [from, 0, 8, to, W, high],
  );
  tabby(v, seed, STRIPE, 0.45);
  v.paint((x, y, z, was) => {
    if (was !== M.cat && was !== M.catDark) return was;
    const a = Math.abs(y - mid);
    // a skirt with a stripe of warning along its lower edge, plates above it, bolts beside a seam
    if (z < 14) return z > 13 ? M.catLight : Math.floor((x + z) / 5) % 2 ? M.yellow : M.black;
    const at = Math.floor(x - from) % 31;
    if (at === 15) return M.seam;
    if (at === 17 && Math.floor(a + z) % 6 === 0) return M.steel;
    return dice(x, y, z) > 0.995 ? M.steel : was;
  });
}

/** A paw over each wheel, claws in front of it, room for the wheel inside. */
function paws(v: Volume, axles: readonly number[]): void {
  for (const at of axles)
    v.shape(
      (x, y, z, was) => {
        const a = Math.abs(y - mid);
        const [u, up] = [x - at, z - R];
        const far = Math.hypot(u, up);
        if (a > 14 && far < 11.2) return 0;
        // three claws, one beside the other
        if (within(u, 12, 17) && Math.abs(up + 1 + (u - 12) * 0.7) < 2.6 - (u - 12) * 0.35)
          return within(a, 14.5, 23.5) && Math.floor(a - 14.5) % 3 < 2 ? M.line : was;
        if (up < 0 || far > 14.6 || !within(a, 14, 23.6 - Math.max(0, up - 8) * 0.5)) return was;
        return u > 8 && Math.floor(a - 14) % 3 === 2 ? M.catDark : a > 21 ? M.catLight : M.cat;
      },
      [Math.floor(at - 15), 0, 3, Math.ceil(at + 18), W, Math.ceil(R + 15)],
    );
}

/** What holds one to the next: ribs of rubber and steel, and the hook under them. */
function joint(v: Volume, from: number, to: number): void {
  v.shape(
    (x, y, z, was) => {
      if (was) return was;
      const a = Math.abs(y - mid);
      if (cube(a / 13) + cube(Math.abs((z - 22) / 11)) > (Math.floor(x) % 3 ? 1 : 0.72)) return 0;
      return Math.floor(x) % 3 ? M.gun : M.seam;
    },
    [from, 0, 8, to, W, 36],
  );
}

/** A wagon without what stands on it: that goes on its back, `x` blocks along it. */
function wagon(seed: number, x = 47): Volume {
  const v = new Volume(L, W, WAGON.high + 6);
  trunk(v, 5, L - 5, seed);
  joint(v, 0, 5);
  joint(v, L - 5, L);
  paws(v, [AXLES.rear, AXLES.middle, AXLES.front]);
  // a ring of steel for whatever turns there, a hatch and louvres before and behind it
  v.rod(2, 34, 42, x, mid, 15, M.gun).rod(2, 41, 43, x, mid, 13, M.steelDark);
  for (const at of [x - 26, x + 24])
    v.paint((px, y, z, was) => {
      const [u, a] = [px - at, Math.abs(y - mid)];
      if (!within(u, 0, 10) || a > 8 || z < 36 || !was) return was;
      return Math.floor(u) % 3 === 0 ? M.seam : M.steelDark;
    });
  return v;
}

const axle = (name: string, x: number, side: number, vol: Volume, long: number): Part => ({
  name,
  vol,
  pivot: [vol.sx / 2, 0, vol.sz / 2],
  at: [x - long / 2, side * 23.4, R],
  flip: side > 0,
});

const six = (long: number, rear: number, middle: number, front: number): Part[] => {
  const v = tyre();
  return (
    [
      ['wheel-rr', rear, -1],
      ['wheel-rl', rear, 1],
      ['wheel-mr', middle, -1],
      ['wheel-ml', middle, 1],
      ['wheel-fr', front, -1],
      ['wheel-fl', front, 1],
    ] as const
  ).map(([name, x, side]) => axle(name, x, side, v, long));
};
const wheels = (): Part[] => six(L, AXLES.rear, AXLES.middle, AXLES.front);

/** The wagon with a gun: the head of one of theirs, that turns. */
export function gunWagon(): Vehicle {
  const top = head();
  // its two barrels, out of its mouth
  const v = new Volume(HEAD.long + 18, HEAD.wide, HEAD.high);
  v.stamp(top, 0, 0, 0);
  for (const s of [-1, 1])
    v.shape(
      (x, y, z, was) => {
        const r = Math.hypot(y - mid + 1 - s * 2.6, z - 6);
        if (x < 27 || r > (x > 46 ? 2.6 : 1.7)) return was;
        if (x > 51 && r < 1.3) return M.seam;
        return x > 46 ? (within(x, 48, 49) ? M.catPink : M.gun) : M.steel;
      },
      [27, 14, 2, HEAD.long + 18, 34, 11],
    );
  return {
    name: 'cat-wagon',
    size: [L, W, 84],
    parts: [
      { name: 'body', vol: wagon(3), pivot: [L / 2, mid, 0], at: [0, 0, 0] },
      ...wheels(),
      { name: 'gun', vol: v, pivot: HEAD.at, at: [0, 0, 43], on: 'body' },
      { name: 'dog', vol: cat(SCRATCH), pivot: CAT_AT, at: [-3, 0, 20], on: 'gun' },
    ],
  };
}

/** The one with their milk: a tank let into its back. */
export function milkWagon(): Vehicle {
  const v = new Volume(L, W, WAGON.high + 6);
  trunk(v, 5, L - 5, 8, 27);
  joint(v, 0, 5);
  joint(v, L - 5, L);
  paws(v, [AXLES.rear, AXLES.middle, AXLES.front]);
  const load = milk();
  return {
    name: 'cat-tanker',
    size: [L, W, 60],
    parts: [
      { name: 'body', vol: v, pivot: [L / 2, mid, 0], at: [0, 0, 0] },
      ...wheels(),
      { name: 'load', vol: load, pivot: [34, 17, 0], at: [0, 0, 21], on: 'body' },
    ],
  };
}

/** A ball of wool, wound this way and that. */
function wool(v: Volume, x: number, y: number, z: number, r: number, m: number): void {
  v.shape(
    (px, py, pz, was) => {
      const [a, b, c] = [px - x, py - y, pz - z];
      if (Math.hypot(a, b, c) > r) return was;
      const wound = Math.floor(cloud(px / 6, py / 6, pz / 6) * 3);
      const thread = [a + b, b + c, a - c][wound]!;
      return Math.floor(thread + 40) % 3 ? m : M.catLight;
    },
    [
      Math.max(0, Math.floor(x - r)),
      Math.max(0, Math.floor(y - r)),
      Math.max(0, Math.floor(z - r)),
      Math.min(v.sx, Math.ceil(x + r)),
      Math.min(v.sy, Math.ceil(y + r)),
      Math.min(v.sz, Math.ceil(z + r)),
    ],
  );
}

/** The one that throws: a short fat barrel looking up, balls of wool in a rack behind it. */
export function woolWagon(): Vehicle {
  const v = wagon(5, 56);
  const w = new Volume(L, W, WAGON.high + 22);
  w.stamp(v, 0, 0, 0);
  w.box(8, mid - 14, 38, 36, mid + 14, 41, M.steelDark).box(
    10,
    mid - 12,
    39,
    34,
    mid + 12,
    41,
    M.seam,
  );
  for (const [x, y, z, r, m] of [
    [16, mid - 6, 46, 6.4, M.pink],
    [16, mid + 7, 46, 6.4, M.yellow],
    [28, mid - 6, 46, 6.4, M.sky],
    [28, mid + 7, 46, 6.4, M.pink],
    [22, mid, 54, 6.4, M.orange],
  ] as const)
    wool(w, x, y, z, r, m);
  // the barrel: up at an angle, a rim of warning stripes round its mouth
  const [l, n, h] = [46, 34, 42];
  const g = new Volume(l, n, h);
  const c = n / 2;
  const [ux, uz] = [Math.cos(0.92), Math.sin(0.92)];
  g.shape((x, y, z) => {
    const a = Math.abs(y - c);
    // its cheeks, a wheel to turn it by on each
    if (within(a, 11.5, 14.5) && z < 20 && Math.hypot(x - 14, z - 12) < 12)
      return Math.hypot(x - 14, z - 12) < 3 ? M.steel : a > 13.5 ? M.catLight : M.cat;
    if (z < 3) return Math.hypot(x - 14, a) < 13 ? M.gun : 0;
    const [dx, dz] = [x - 11, z - 10];
    const on = dx * ux + dz * uz;
    const r = Math.hypot(dx * uz - dz * ux, a);
    const wide = on > 26 ? 12 : on < 5 ? 11.4 : 10;
    if (!within(on, -6, 32) || r > wide) return 0;
    if (on > 8 && r < 7.6) return on < 10 ? M.seam : on > 30 && r > 6.8 ? M.catPink : 0;
    if (on > 26)
      return Math.floor((Math.atan2(y - c, dx * uz - dz * ux) / Math.PI) * 7 + 14) % 2
        ? M.yellow
        : M.black;
    return Math.floor(on / 5) % 2 ? M.cat : M.catDark;
  });
  return {
    name: 'cat-woolly',
    size: [L, W, 86],
    parts: [
      { name: 'body', vol: w, pivot: [L / 2, mid, 0], at: [0, 0, 0] },
      ...wheels(),
      { name: 'gun', vol: g, pivot: [14, c, 0], at: [56 - L / 2, 0, 42], on: 'body' },
      { name: 'dog', vol: cat(GINGER), pivot: CAT_AT, at: [40 - L / 2, 0, 40], on: 'body' },
    ],
  };
}

/** The last one: its haunches, a hatch that mice run out of, and a tail with a ball of spikes. */
export function rearWagon(): Vehicle {
  const v = new Volume(L, W, 56);
  trunk(v, 7, L - 5, 11);
  joint(v, L - 5, L);
  // haunches, higher than the rest of its back
  const back = curve([
    [4, 14],
    [10, 34],
    [22, 48],
    [36, 47],
    [52, 38],
  ]);
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - mid);
      const top = back(x) - cube(a / 20) * 12;
      return z >= 14 && z < top && a < 21.5 && within(x, 4, 52) ? was || M.cat : was;
    },
    [4, 0, 14, 52, W, 50],
  );
  tabby(v, 11, STRIPE, 0.45);
  paws(v, [AXLES.rear, AXLES.middle, AXLES.front]);
  // the hatch: a round door behind, the print of a mouse's ears on it, a lamp to both sides
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - mid);
      const door = Math.max(a, Math.abs(z - 20) * 1.1);
      if (!was || x > 12 || door > 10) return was;
      const ear = Math.hypot(a - 4, z - 24) < 2.6 || Math.hypot(a, z - 20) < 4;
      return door > 8.6
        ? Math.floor(y + z) % 6 < 3
          ? M.yellow
          : M.black
        : ear
          ? M.catPink
          : M.seam;
    },
    [0, 12, 8, 13, 36, 32],
  );
  for (const s of [-1, 1]) v.rod(0, 3, 8, mid + s * 15, 30, 3, M.tail);
  v.rod(2, 34, 42, 66, mid, 12, M.gun);
  const link = tail(false);
  return {
    name: 'cat-rear',
    size: [L + 90, W, 80],
    parts: [
      { name: 'body', vol: v, pivot: [L / 2, mid, 0], at: [0, 0, 0] },
      ...wheels(),
      { name: 'gun', vol: claw(), pivot: [11, 11, 0], at: [66 - L / 2, 0, 41], on: 'body' },
      { name: 'dog', vol: cat(SCRATCH), pivot: CAT_AT, at: [48 - L / 2, 0, 36], on: 'body' },
      { name: 'tail', vol: link, pivot: [36, 10, 10], at: [14 - L / 2, 0, 42], on: 'body' },
      { name: 'tail-2', vol: link, pivot: [36, 10, 10], at: [-34, 0, 0], on: 'tail' },
      { name: 'tail-3', vol: tail(true), pivot: [36, 10, 10], at: [-34, 0, 0], on: 'tail-2' },
    ],
  };
}

/** How long the rig is, and where its face begins. */
export const RIG = { long: 112, neck: 52 } as const;

/** What pulls it: shoulders, two chimneys, and in front of them a face as wide as a lane, all grin. */
function hood(): Volume {
  const { long } = RIG;
  const v = new Volume(long, W, 60);
  trunk(v, 5, 70, 1, 42);
  joint(v, 0, 5);
  paws(v, [14, 35, 88]);
  // the shoulders its driver sits between
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - mid);
      const top = 50 - Math.abs(x - 44) * 0.42 - cube(a / 17) * 9;
      return within(x, 26, 64) && a < 18 && within(z, 30, top) ? was || M.cat : was;
    },
    [26, 0, 30, 64, W, 52],
  );
  tabby(v, 1, STRIPE, 0.45);
  // the hatch he looks out of, behind his gun
  v.shape(
    (x, y, z, was) => {
      const r = Math.hypot(x - 15, y - mid);
      return z > 33 && z < 44 && r < 7 ? (r < 5.6 ? 0 : M.catLight) : was;
    },
    [7, 14, 33, 23, 34, 46],
  );
  v.rod(2, 40, 48, 42, mid, 11, M.gun);
  // chimneys, as tall as his ears
  for (const s of [-1, 1]) {
    tube(v, [27, mid + s * 17, 20], [27, mid + s * 17, 58], 2.8, M.chrome);
    v.rod(2, 26, 40, 27, mid + s * 17, 4.2, M.steelDark);
    v.rod(2, 57, 60, 27, mid + s * 17, 1.6, M.seam);
  }
  return v;
}

/** The face: brow, eyes that shine, whiskers of wire, and a grin that sweeps the road. */
const FACE = { long: 58, wide: 72, high: 80 } as const;
function face(): Volume {
  const { long, wide, high } = FACE;
  const v = new Volume(long, wide, high);
  const c = wide / 2;
  const front = curve([
    [6, 44],
    [16, 48],
    [28, 47],
    [40, 40],
    [50, 28],
  ]);
  const half = curve([
    [6, 24],
    [14, 29],
    [30, 30],
    [42, 25],
    [51, 17],
  ]);
  v.shape((x, y, z) => {
    if (z < 5 || z > 51 || x < 4 + Math.max(0, z - 34) * 0.4) return 0;
    const a = Math.abs(y - c);
    const h = half(z) - pow(Math.max(0, x - 26), 1.4) * 0.16 - Math.max(0, 10 - x) * 0.7;
    return a > h || x > front(z) ? 0 : M.cat;
  });
  tabby(v, 6, 13, 0.6);
  // where the wheels turn under it
  v.shape(
    (x, y, z, was) => (Math.abs(y - c) > 13 && Math.hypot(x - 24, z - 5) < 13 ? 0 : was),
    [8, 0, 0, 40, wide, 20],
  );
  v.paint((x, y, z, was) => {
    if (was !== M.cat && was !== M.catDark) return was;
    if (Math.floor(x) === 12) return M.seam;
    return Math.floor(x) === 14 && Math.floor(z) % 6 === 0 ? M.steel : was;
  });
  eyes(v, front, 14, 32, 9.4);
  // the grin, from cheek to cheek: a plough of steel with teeth
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      const bow = 56 - pow(a / 27, 2.4) * 13;
      if (a > 27 || z < 2 || z > 18 || x > bow || x < bow - 10) return was;
      const lip = Math.max(0, z - 15) + Math.max(0, 4 - z);
      if (lip > 0) return x < bow - lip ? M.catLight : was;
      const k = ((y - c + 60) % 7) / 7;
      const tooth = Math.abs(k - 0.5) * 2;
      const up = (z - 4) / 11;
      const closed = up > 0.5 ? up > 0.5 + tooth * 0.42 : up < 0.5 - (1 - tooth) * 0.42;
      return x > bow - 2 ? (closed ? M.line : 0) : x > bow - 4 ? M.seam : M.steelDark;
    },
    [20, 6, 2, long, wide - 6, 19],
  );
  // cheeks over it, and a nose
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      const r = Math.hypot((a - 8) / 10, (z - 20.5) / 6, Math.max(0, x - 47) / 9);
      if (r > 1 || x < 38) return was;
      return within(x, 51, 54) && a > 6 && (Math.floor(a) + Math.floor(z)) % 4 === 0
        ? M.catDark
        : M.catLight;
    },
    [38, 14, 13, long, wide - 14, 28],
  );
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      return a < 6 - (28 - z) * 0.65 && within(z, 20, 28) ? M.catPink : was;
    },
    [49, c - 7, 20, 57, c + 7, 28],
  );
  whiskers(v, 50, 16, 20, 18);
  ears(v, 6, 18, 44, 30, 17);
  return v;
}

export function rig(): Vehicle {
  const { long } = RIG;
  return {
    name: 'cat-rig',
    size: [130, 72, 96],
    parts: [
      { name: 'body', vol: hood(), pivot: [long / 2, mid, 0], at: [0, 0, 0] },
      ...six(long, 14, 35, 88),
      {
        name: 'face',
        vol: face(),
        pivot: [0, FACE.wide / 2, 0],
        at: [64 - long / 2, 0, 3],
        on: 'body',
      },
      { name: 'gun', vol: claw(), pivot: [11, 11, 0], at: [42 - long / 2, 0, 47], on: 'body' },
      { name: 'dog', vol: cat(GINGER), pivot: CAT_AT, at: [15 - long / 2, 0, 36], on: 'body' },
    ],
  };
}
