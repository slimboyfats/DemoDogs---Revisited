import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import { Volume } from '../engine/volume';
import { cloud, dice, tube, within } from './kit';
import { write } from './letters';

/**
 * What the dogs brought to the canyon when they found gold there: a street of wooden houses with
 * fronts that are bigger than they are, a mine with its carts, wagons, huts; and what they dug up
 * besides, the biggest bones there are.
 */
export const RUSH = { western: 2, digging: 3, dino: 3, shack: 2 } as const;

// ---- the street

interface Front {
  readonly name: string;
  /** Its boards, every other one of them, and what is painted along their edges. */
  readonly paint: readonly [number, number];
  readonly trim: number;
  /** How its front ends at the top: in steps, in a gable, round, or straight. */
  readonly top: 'steps' | 'gable' | 'round' | 'plain';
  /** What is in there, on the board behind the window. */
  readonly sells: readonly number[];
}
const FRONTS: readonly Front[] = [
  {
    name: 'SALOON',
    paint: [M.kerbRed, M.redDark],
    trim: M.cream,
    top: 'steps',
    sells: [M.green, M.amber, M.teal, M.brass],
  },
  {
    name: 'BANK',
    paint: [M.mint, M.teal],
    trim: M.white,
    top: 'gable',
    sells: [M.gold, M.gold, M.goldLight],
  },
  {
    name: 'SHERIFF',
    paint: [M.butter, M.yellowDark],
    trim: M.woodDark,
    top: 'plain',
    sells: [M.brass, M.steel],
  },
  {
    name: 'STORE',
    paint: [M.mint, M.slate],
    trim: M.white,
    top: 'round',
    sells: [M.kerbRed, M.orange, M.lime, M.pink, M.yellow],
  },
];
export const WESTERNS = FRONTS.length;

/** How broad a house is and how deep without the porch before it, that, how high its walls are and
 * how high its front begins to end. */
export const HOUSE = { wide: 48, deep: 32, porch: 9, wall: 23, front: 37 } as const;

/** One of them, its front to where y is least. */
export function western(i: number): Volume {
  const { name, paint, trim, top, sells } = FRONTS[i]!;
  const { wide, deep, porch, wall, front } = HOUSE;
  const v = new Volume(wide + 2, porch + deep + 1, front + 13);
  const [x0, x1, y0, y1] = [1, wide + 1, porch, porch + deep];
  const mid = (x0 + x1) / 2;
  const board = (z: number): number => paint[Math.floor(z / 3) % 2]!;
  /** How high its front goes at so far from its middle. */
  const crown = (a: number): number => {
    if (top === 'steps') return front + (a < 9 ? 11 : a < 16 ? 6 : 0);
    if (top === 'gable') return front - 2 + Math.max(0, 1 - a / (wide / 2)) * 14;
    if (top === 'round') return front + (a < 17 ? Math.sqrt(17 * 17 - a * a) * 0.62 : 0);
    return front + (a > wide / 2 - 5 ? 3 : 0);
  };
  v.shape((x, y, z) => {
    if (y < y0) {
      // the porch: boards, posts, a roof that slopes to the street
      if (z < 1) return Math.floor(x / 3) % 2 ? M.plank : M.plankLight;
      const post = Math.min(Math.abs(x - x0 - 1), Math.abs(x - x1 + 1), Math.abs(x - mid + 12));
      if (z < 17 && y < 2 && (post < 1 || Math.abs(x - mid - 12) < 1)) return trim;
      const [slope, next] = [17 + Math.floor(y * 0.3), 18 + Math.floor((y + 1) * 0.3)];
      if (within(z, slope, next)) return Math.floor(x / 4) % 2 ? M.plankDark : M.plank;
      return 0;
    }
    const a = Math.abs(x - mid);
    const rim = Math.min(x - x0, x1 - x);
    if (rim < 0) return 0;
    if (y < y0 + 2) {
      const high = crown(a);
      if (z > high) return 0;
      if (z > high - 1.4 || rim < 2 || within(z, 24, 25)) return trim;
      return board(z);
    }
    if (y > y1) return 0;
    const side = Math.min(rim, y1 - y);
    if (z < 1) return M.woodDark;
    if (z > wall) {
      // a flat roof that falls off to the back
      const slope = wall + 3 - ((y - y0) / deep) * 3;
      return z < slope ? (Math.floor(x / 4) % 2 ? M.plankDark : M.woodDark) : 0;
    }
    if (side > 1.5) return z > wall - 1 ? M.woodDark : 0;
    if (side < 2 && rim < 2 && y1 - y < 2) return trim;
    return board(z);
  });
  const hole = (u0: number, u1: number, z0: number, z1: number): void => {
    v.box(u0, y0, z0, u1, y0 + 2, z1, 0);
  };
  // the way in: two doors that swing, with nothing over and under them
  const d = Math.round(mid);
  v.box(d - 6, y0 - 1, 1, d + 6, y0 + 1, 16, trim);
  v.box(d - 5, y0 - 1, 1, d + 5, y0 + 2, 15, 0);
  for (const s of [-5, 1]) {
    v.box(d + s, y0, 5, d + s + 4, y0 + 1, 12, M.wood);
    v.box(d + s + 1, y0, 7, d + s + 3, y0 + 1, 10, M.woodDark);
  }
  // a window on both sides of it, and what there is behind that
  for (const [k, u] of [x0 + 5, x1 - 14].entries()) {
    v.box(u - 1, y0 - 1, 5, u + 10, y0, 15, trim);
    v.box(u, y0 - 1, 6, u + 9, y0, 14, 0);
    hole(u, u + 9, 6, 14);
    v.box(u, y0, 6, u + 9, y0 + 1, 14, M.pane);
    v.box(u + 4, y0, 6, u + 5, y0 + 1, 14, trim);
    v.box(u - 1, y0 + 4, 1, u + 10, y0 + 8, 7, M.wood);
    for (let q = 0; q < 9; q++)
      v.box(
        u + q,
        y0 + 5,
        7,
        u + q + 1,
        y0 + 7,
        8 + Math.floor(dice(q, k, i) * 4),
        sells[Math.floor(dice(q >> 1, k, i + 3) * sells.length)]!,
      );
  }
  // its name on a board over the porch
  const long = name.length * 6 - 1;
  const from = Math.round(mid - long / 2);
  v.box(from - 2, y0 - 1, 25, from + long + 2, y0, 36, trim === M.woodDark ? M.woodDark : M.navy);
  write(name, 1, (u, z) => v.set(from + u, y0 - 1, 27 + z, M.white));
  // windows at its sides and behind
  for (const y of [y0 + 9, y0 + 20])
    for (const x of [x0, x1 - 2]) {
      v.box(x, y, 7, x + 2, y + 6, 14, 0);
      v.box(x, y, 7, x + 1, y + 6, 14, M.pane);
    }
  v.box(mid - 4, y1 - 2, 1, mid + 4, y1, 13, M.woodDark);
  return v;
}

// ---- the mine

/** How long and broad the rock is that they dug into, and how high; its mouth is where x is greatest.
 * In its own blocks. */
export const DIG = { long: 48, wide: 42, high: 32 } as const;

/** Where the gold is: a rock with a way into it, beams round that, rails that come out, and gold in
 * all of it. */
export function digging(): Volume {
  const { long, wide, high } = DIG;
  const v = new Volume(long, wide, high);
  const d = wide / 2;
  const face = long - 12;
  v.shape((x, y, z) => {
    const b = Math.abs(y - d);
    if (x > face + 1) {
      // before it: ties and rails
      if (z < 1 && b < 6) return Math.floor(x) % 4 < 2 ? M.woodDark : 0;
      return z < 2 && within(b, 3, 4) ? M.steel : 0;
    }
    const u = (x - 19) / 20;
    const w = (y - d) / (wide / 2);
    const lump = dice(Math.floor(x / 4), Math.floor(y / 4), Math.floor(z / 4)) * 0.3;
    const up = 1 - (z / high) * (z / high) * 0.9;
    const far = Math.hypot(Math.max(0, Math.abs(u) - 0.25) / 0.78, w) + lump;
    if (far > up * 1.08 && !(x > face - 5 && b < 10 && z < 17)) return 0;
    if (x > face - 9 && b < 6.5 && z < 13) {
      if (z < 1) return Math.floor(x) % 4 < 2 ? M.woodDark : M.rust1;
      if (z < 2 && within(b, 3, 4)) return M.steel;
      return x < face - 7 ? M.black : 0;
    }
    if (x > face - 1 && x < face + 1 && b < 9 && z < 16)
      return z > 12.5 || b > 6.4 ? (Math.floor(z) % 5 ? M.wood : M.woodDark) : 0;
    if (dice(Math.floor(x / 2), Math.floor(y / 2), Math.floor(z / 2) + 40) > 0.93)
      return dice(x, y, z) > 0.4 ? M.gold : M.goldLight;
    const layer = Math.floor((z + cloud(x / 9, y / 9, 3) * 3) / 5) % 4;
    return [M.rust1, M.rust2, M.rust3, M.rust2][layer]!;
  });
  // what it says over the way in
  v.box(face, d - 13, 16, face + 1, d + 13, 25, M.woodDark);
  write('MINE', 1, (u, z) => v.set(face + 1, d - 11 + u, 17 + z, M.butter));
  v.box(face + 1, d - 7, 12, face + 2, d - 5, 15, M.lamp);
  return v;
}

/** What is in the carts. */
const LOADS = [
  [M.gold, M.goldLight, M.brass],
  [M.sky, M.teal, M.white],
  [M.pink, M.pinkDark, M.catLight],
] as const;
export const CARTS = LOADS.length;

/** A cart on four small wheels, heaped with what came out of the ground. */
export function cart(i: number): Volume {
  const v = new Volume(34, 24, 28);
  const [c, d] = [17, 12];
  const load = LOADS[i]!;
  v.shape((x, y, z) => {
    const [a, b] = [Math.abs(x - c), Math.abs(y - d)];
    if (z < 7) {
      if (within(b, 7, 9) && Math.hypot(a - 8, z - 3.5) < 3.6)
        return Math.hypot(a - 8, z - 3.5) < 1.4 ? M.steel : M.gun;
      return z > 4 && a < 13 && b < 7 ? M.woodDark : 0;
    }
    // it is broader at the top than at the bottom
    const out = (z - 7) * 0.22;
    if (z < 18) {
      if (a > 11.5 + out || b > 8 + out) return 0;
      const wall = a > 9.8 + out || b > 6.4 + out || z < 9;
      if (!wall) return load[0]!;
      if (z > 16.4) return M.steel;
      return Math.floor(x) % 6 === 0 && Math.floor(z) % 4 === 0 ? M.steel : M.steelDark;
    }
    const heap = 18 + (1 - Math.max(a / 13, b / 9.4)) * 9 + dice(x / 2, y / 2, i) * 3;
    if (a > 12.6 || b > 9 || z > heap) return 0;
    return load[Math.floor(dice(x / 2, y / 2, z / 2 + i) * load.length)]!;
  });
  return v;
}

// ---- what they came in

/** A wagon with a white sheet over hoops. */
export function wagon(): Volume {
  const v = new Volume(56, 30, 44);
  const d = 15;
  // its wheels, those at the back the bigger ones
  for (const [x, r] of [
    [13, 9],
    [43, 7.5],
  ] as const)
    for (const y of [1, 27])
      v.shape(
        (px, _py, pz, was) => {
          const far = Math.hypot(px - x, pz - r);
          if (far > r) return was;
          if (far > r - 1.8) return M.woodDark;
          if (far < 2) return M.steelDark;
          const turn = (Math.atan2(pz - r, px - x) / Math.PI + 1) * 4;
          return (turn % 1 < 0.34 && M.wood) || was;
        },
        [0, y, 0, 56, y + 2, 20],
      );
  v.box(4, 4, 11, 52, 26, 13, M.woodDark);
  // what they turn on, and what holds that
  for (const x of [13, 43]) {
    v.box(x - 1, 2, 7, x + 1, 28, 9, M.steelDark);
    for (const y of [6, 22]) v.box(x - 1, y, 9, x + 1, y + 2, 11, M.wood);
  }
  v.shape(
    (x, y, z, was) => {
      const b = Math.abs(y - d);
      if (z < 18) {
        const wall = b > 9.6 || x < 6 || x > 50;
        // the rail along the top of them is what the sheet is tied to
        const out = z > 17 ? 12.6 : 11;
        return wall && b < out ? (Math.floor(z / 2) % 2 ? M.kerbRed : M.redDark) : was;
      }
      const far = Math.hypot(b, (z - 26) * 0.92);
      const r = 12.4 - Math.abs(x - 28) * 0.02;
      const skin = z < 26 ? b < 12.6 && b > 11.2 : far < r + 0.4 && far > r - 1.2;
      if (skin) return Math.floor((x - 4) / 8) % 2 ? M.cream : M.white;
      return was;
    },
    [4, 0, 13, 52, 30, 44],
  );
  v.box(52, 14, 11, 56, 16, 12, M.wood);
  return v;
}

/** What the boards of a hut are painted in, and its roof. */
const SHACKS = [
  [M.plank, M.plankLight, M.steelDark],
  [M.woodLight, M.wood, M.rust],
  [M.butter, M.cream, M.kerbRed],
] as const;
export const SHACKED = SHACKS.length;
export const SHACK = { long: 26, wide: 26, high: 27 } as const;

/** A hut of boards, its door to the front, where x is greatest, its roof slanting to the back. */
export function shack(i: number): Volume {
  const { long, wide, high } = SHACK;
  const [paint, other, roof] = SHACKS[i]!;
  const v = new Volume(long, wide, high);
  const d = wide / 2;
  v.shape((x, y, z) => {
    const b = Math.abs(y - d);
    const eave = 17 + x * 0.24;
    if (z >= eave) return z < eave + 1.6 && b < 12.6 ? (Math.floor(y / 3) % 2 ? roof : M.gun) : 0;
    if (b > 10.5 || !within(x, 2, 22)) return 0;
    const skin = b > 9 || x < 3.5 || x > 20.5;
    if (!skin) return z < 1 ? M.woodDark : 0;
    if (x > 20.5) {
      if (within(y, d - 7, d) && z < 14)
        return within(y, d - 6, d - 1) && z < 13 ? M.woodDark : M.white;
      if (within(y, d + 3, d + 8) && within(z, 7, 13))
        return within(y, d + 4, d + 7) && within(z, 8, 12) ? M.glassHi : M.white;
    }
    const plank = Math.floor((b > 9 ? x : y) / 3) + i;
    return dice(plank, i, 4) > 0.86 && z > 9 ? M.plankDark : plank % 2 ? paint : other;
  });
  // a chimney pipe
  v.box(6, 6, 18, 8, 8, high, M.gun);
  return v;
}

// ---- what they dug up

/** How long it is from its nose to the tip of its tail, how broad and how high; in its own blocks. */
export const DINO = { long: 84, wide: 30, high: 38 } as const;

/** The bones of something very big, half of it still in the ground, as it stood there and roared. */
export function dino(): Volume {
  const { long, wide, high } = DINO;
  const v = new Volume(long, wide, high);
  const d = wide / 2;
  const tone = (n: number): number => (n % 3 ? M.white : M.furLight);
  /** Its back, from the tip of its tail to its neck. */
  const back: readonly Vec3[] = [
    [2, d, 2],
    [12, d, 6],
    [24, d, 12],
    [33, d, 16],
    [44, d, 18],
    [54, d, 20],
    [61, d, 25],
    [64, d, 29],
  ];
  const at = (t: number): Vec3 => {
    const k = Math.min(back.length - 2, Math.floor(t));
    const [a, b] = [back[k]!, back[k + 1]!];
    const f = t - k;
    return [0, 1, 2].map((n) => a[n]! + (b[n]! - a[n]!) * f) as unknown as Vec3;
  };
  const joints = 30;
  for (let i = 0; i <= joints; i++) {
    const t = (i / joints) * (back.length - 1);
    const [x, y, z] = at(t);
    const r = 1 + Math.min(1.3, t * 0.45);
    tube(v, [x - 0.6, y, z], [x + 0.6, y, z], r, tone(i));
    // a point on each of them
    if (i > 5 && i < joints - 3) tube(v, [x, y, z], [x - 1.5, y, z + r + 2.4], 0.8, M.furLight);
  }
  // its ribs, down into the ground
  for (let i = 0; i < 6; i++) {
    const x = 38 + i * 3.6;
    const [, , z] = at(3.4 + i * 0.32);
    const wideAt = 6 + Math.sin(((i + 0.6) / 6) * Math.PI) * 5;
    for (const s of [-1, 1]) {
      let was: Vec3 = [x, d, z];
      for (let k = 1; k <= 8; k++) {
        const a = (k / 8) * 2.5;
        const to: Vec3 = [
          x + 1.5 * (k / 8),
          d + s * Math.sin(a) * wideAt,
          Math.max(0, z - (1 - Math.cos(a)) * (z / 1.75)),
        ];
        tube(v, was, to, 0.95, tone(k + i));
        was = to;
      }
    }
  }
  // its hips and legs, and the arms it is laughed at for
  for (const s of [-1, 1]) {
    tube(v, [30, d, 15], [30, d + s * 6, 14], 2, M.white);
    tube(v, [30, d + s * 6, 14], [37, d + s * 9, 8], 1.7, M.white);
    tube(v, [37, d + s * 9, 8], [30, d + s * 10, 2], 1.4, M.furLight);
    tube(v, [30, d + s * 10, 1], [37, d + s * 11, 1], 1.3, M.white);
    tube(v, [57, d, 20], [58, d + s * 6, 15], 1.2, M.white);
    tube(v, [58, d + s * 6, 15], [63, d + s * 7, 13], 1, M.furLight);
  }
  // its head: a snout full of teeth, holes for its eyes, its mouth wide open
  v.shape(
    (x, y, z, was) => {
      const b = Math.abs(y - d);
      const u = (x - 62) / 20;
      const half = 6.4 - u * 2.6;
      if (b > half) return was;
      const top = 37 - Math.max(0, u - 0.25) * 7;
      // deep where its jaws are hung, and up from there to its teeth
      const under = 29 - Math.max(0, 1 - u / 0.45) * 3;
      if (z < top && z > under) {
        // the eye, and a hole before it
        if (b > half - 3 && within(x, 66, 70) && within(z, 32, 35.5)) return M.black;
        if (b > half - 2 && within(x, 74, 76) && within(z, 31.4, 33)) return M.boneDark;
        if (b < half - 2.2 && z < top - 2 && x > 64) return 0;
        return dice(x / 3, y / 3, z / 3) > 0.8 ? M.furLight : M.white;
      }
      if (within(z, 27, 29) && b > half - 1.3 && x > 66) return Math.floor(x) % 2 ? M.goldLight : 0;
      return was;
    },
    [62, 0, 24, 82, wide, high],
  );
  for (const s of [-1, 1]) {
    tube(v, [64, d + s * 5, 28], [80, d + s * 2.6, 20], 1.2, M.white);
    for (let x = 69; x < 80; x += 2)
      v.set(
        x,
        Math.floor(d + s * (5 - ((x - 64) / 16) * 2.4)),
        Math.floor(29 - ((x - 64) / 16) * 8),
        M.goldLight,
      );
  }
  tube(v, [80, d - 2.6, 20], [80, d + 2.6, 20], 1.2, M.furLight);
  // those who dug it up have put a trestle under its jaw, or it would fall on its nose
  const props = [73, Math.floor(d - 6), Math.floor(d + 5)] as const;
  for (const y of props.slice(1))
    v.shape(
      (_x, _y, z) => (Math.floor(z / 5) % 2 ? M.plank : M.plankDark),
      [props[0], y, 0, props[0] + 2, y + 2, 23],
    );
  v.shape(() => M.woodDark, [props[0], props[1] - 1, 21, props[0] + 2, props[2] + 3, 23]);
  return v;
}
