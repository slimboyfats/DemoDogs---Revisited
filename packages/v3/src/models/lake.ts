import { sq } from '../engine/exact';
import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import { Volume } from '../engine/volume';
import { curve, dice, tube, within } from './kit';
import { star } from './wheel';

/**
 * What stands on a frozen lake in winter: huts of those who fish there, snowmen, an igloo, spikes of
 * ice, a sailing ship that froze in, a great fir with all that hangs on one, a sleigh full of
 * presents, a goal as high as a house; and firs and cabins in the snow about it.
 */

/** How big the blocks of those are. */
export const FROZEN = {
  icehut: 3,
  snowman: 3,
  igloo: 3,
  spikes: 3,
  whaler: 4,
  'xmas-tree': 4,
  sleigh: 3,
  'ice-goal': 5,
  fir: 3,
  cabin: 5,
} as const;

const TURN = Math.PI * 2;

/** Snow that lies on something: a little of it bluer than the rest. */
const snowy = (x: number, y: number, z: number): number =>
  dice(x >> 1, y >> 1, z >> 1) > 0.74 ? M.snowShade : M.snow;

// ---- the huts of those who fish

const PAINTS = [
  [M.kerbRed, M.redDark, M.white],
  [M.blue, M.navy, M.white],
  [M.yellow, M.yellowDark, M.kerbRed],
  [M.teal, M.tealDark, M.white],
] as const;
export const ICEHUTS = PAINTS.length;
export const ICEHUT = { long: 26, wide: 24, high: 40 } as const;

/** A wooden hut with a thick white roof, its door to +x and a golden fish over that. */
export function icehut(i: number): Volume {
  const [paint, dark, trim] = PAINTS[i]!;
  const { long, wide, high } = ICEHUT;
  const v = new Volume(long, wide, high);
  const c = wide / 2;
  const wall = 18;
  /** How high its roof is at so far from the middle of it. */
  const roof = (a: number): number => wall + 10 - a * 0.92;
  v.shape((x, y, z) => {
    const a = Math.abs(y - c);
    const end = Math.min(x - 3, long - 3 - x);
    if (z > 1 && z < roof(a) && a < 9 && end > 0) {
      const shell = Math.min(end, 9 - a, roof(a) - z);
      if (shell > 1.6) return z < 2 ? M.plankDark : 0;
      if (9 - a < 1.5 && end < 1.5) return trim;
      return Math.floor(end < 1.6 ? y : x) % 4 === 0 ? dark : paint;
    }
    if (z < 2) return a < 9 && end > 0 ? M.plankDark : 0;
    // the snow on it hangs over on every side, and drips
    const up = z - roof(a);
    if (a < 11.5 && within(up, 0, 3.6 - a * 0.06)) return snowy(x, y, z);
    if (a > 10 && a < 11.5 && within(up, -2.6 * dice(x, 1, i), 0) && dice(x, 2, i) > 0.4)
      return M.iceLight;
    return 0;
  });
  // the door with its frame, a window in it
  const face = long - 5;
  v.box(face, c - 4, 2, long - 3, c + 4, 15, trim);
  v.box(face, c - 3, 2, long - 3, c + 3, 14, M.woodDark);
  v.box(face, c - 1, 8, long - 3, c + 2, 12, M.lamp);
  v.set(long - 3, c - 3, 7, M.brass);
  // a lamp behind the windows at its sides
  for (const y of [c - 9, c + 8]) {
    v.box(8, y, 7, 16, y + 1, 15, trim);
    v.box(9, y, 8, 15, y + 1, 14, M.lamp);
    v.box(12, y, 8, 13, y + 1, 14, trim);
  }
  // the pipe of its stove
  v.rod(2, wall + 2, high - 3, 7, c + 4, 1.6, M.steelDark);
  v.rod(2, high - 3, high - 1, 7, c + 4, 2.7, M.coal);
  v.rod(2, high - 1, high, 7, c + 4, 2.4, M.snow);
  // the fish on its front
  v.shape(
    (x, y, z, was) => {
      if (x < long - 3 || x > long - 1) return was;
      const [q, h] = [y - c, z - 19];
      const body = Math.hypot(q + 1.4, h * 1.7) < 5;
      const tail = within(q, 3, 7) && Math.abs(h) < (q - 2) * 0.75;
      if (!body && !tail) return was;
      if (Math.hypot(q + 4, h - 0.6) < 0.9) return M.black;
      return tail || h < -1.4 ? M.brass : M.gold;
    },
    [long - 3, c - 8, 15, long, c + 8, 24],
  );
  return v;
}

// ---- snowmen

const SCARVES = [
  [M.kerbRed, M.white],
  [M.green, M.yellow],
  [M.blue, M.orange],
] as const;
export const SNOWMEN = SCARVES.length;

/** Three balls of snow, one on the other: a carrot, coal, a scarf, a hat, and two sticks to wave. */
export function snowman(i: number): Volume {
  const [scarf, other] = SCARVES[i]!;
  const [n, wide, high] = [30, 40, 58];
  const v = new Volume(n, wide, high);
  const [c, d] = [n / 2 - 1, wide / 2];
  const balls = [
    [10, 12.4],
    [26, 9.2],
    [38.4, 7],
  ] as const;
  v.shape((x, y, z) => {
    for (const [h, r] of balls) {
      const far = Math.hypot(x - c, y - d, z - h);
      if (far < r) return snowy(x, y, z);
    }
    // some of it lies about its foot
    const foot = Math.hypot(x - c, y - d);
    return z < 2 && foot < 14 + dice(x >> 1, y >> 1) * 2 - z ? M.snowShade : 0;
  });
  // what is on the front of it: coal and a carrot
  const front = (h: number, r: number, y: number, z: number): number =>
    Math.floor(c + Math.sqrt(Math.max(0, sq(r) - sq(y - d) - sq(z - h))));
  const coal = (k: 0 | 1 | 2, y: number, z: number, big = 2): void => {
    const [h, r] = balls[k];
    const x = front(h, r, y, z);
    v.box(x - 1, y - big / 2, z - big / 2, x + 1, y + big / 2, z + big / 2, M.coal);
  };
  for (const z of [21, 26, 31]) coal(1, d, z);
  for (const y of [d - 3, d + 3]) coal(2, y, 41, 2);
  for (let k = -3; k <= 3; k++) {
    const [y, z] = [d + k, 34 + Math.round(k * k * 0.22)];
    const x = front(38.4, 7, y, z);
    v.set(x, y, z, M.coal);
  }
  tube(v, [c + 6, d, 38.4], [c + 13.5, d, 38], 1.5, M.orange);
  v.set(n - 1, d, 38, M.orangeDark);
  // the scarf, and what hangs down of it
  v.shape(
    (x, y, z, was) => {
      const far = Math.hypot(x - c, y - d);
      if (within(z, 31, 34.4) && far < 8.4) return Math.floor(y / 3) % 2 ? scarf : other;
      const down = within(y, d + 2, d + 6) && within(z, 20, 32) && within(x, c + 6.6, c + 9);
      return down ? (Math.floor(z / 3) % 2 ? scarf : other) : was;
    },
    [0, 0, 20, n, wide, 35],
  );
  for (const s of [-1, 1]) {
    const [y, tip] = [d + s * 8, d + s * 18];
    tube(v, [c, y, 28], [c + 2, tip, 37 + i], 0.9, M.bark);
    tube(v, [c + 1.6, d + s * 15, 34.5 + i], [c + 5, d + s * 18, 34 + i], 0.8, M.bark);
    tube(v, [c + 1.6, d + s * 15, 34.5 + i], [c, d + s * 16.5, 40 + i], 0.8, M.bark);
  }
  if (i === 1) {
    // a woollen hat with a bobble
    v.shape(
      (x, y, z, was) => {
        const far = Math.hypot(x - c, y - d, (z - 41) * 0.92);
        if (z > 42.5 && far < 7.8) return z < 45 ? other : Math.floor(z / 2) % 2 ? scarf : other;
        return Math.hypot(x - c, y - d, z - 51) < 2.8 ? M.white : was;
      },
      [0, 0, 41, n, wide, high],
    );
    return v;
  }
  if (i === 2) {
    // somebody's bucket, on a slant
    v.shape(
      (x, y, z, was) => {
        const far = Math.hypot(x - c + (z - 44) * 0.18, y - d + (z - 44) * 0.12);
        if (!within(z, 43, 54)) return was;
        const r = 4.4 + (54 - z) * 0.24;
        if (far > r) return was;
        return z < 44.6 || z > 53 ? M.steel : M.blue;
      },
      [0, 0, 43, n, wide, 55],
    );
    return v;
  }
  v.rod(2, 43, 45, c, d, 9, M.coal);
  v.rod(2, 45, 57, c, d, 5.8, M.coal);
  v.rod(2, 45, 48, c, d, 6.2, scarf);
  return v;
}

// ---- the igloo

export const IGLOO = { r: 30, high: 32, door: 12 } as const;

/** A house of blocks of snow, its way in to +x: a fire is lit in there. */
export function igloo(): Volume {
  const { r, high, door } = IGLOO;
  const v = new Volume(r * 2 + door, r * 2, high + 10);
  const [c, thick] = [r, 4];
  /** The face of one of its blocks, or the groove beside it. */
  const brick = (along: number, z: number, own: number): number => {
    const row = Math.floor(z / 6);
    const u = along + (row % 2) * 6;
    if (z - row * 6 < 1 || ((u % 12) + 12) % 12 < 1) return M.snowDeep;
    return dice(Math.floor(u / 12), row, own) > 0.55 ? M.snowShade : M.snow;
  };
  v.shape((x, y, z) => {
    const [dx, dy] = [x - c, y - c];
    const far = Math.hypot(dx, dy, z);
    const a = Math.abs(dy);
    // the way in, low and round
    const out = Math.hypot(dy, z - 2);
    if (dx > r - 8 && out < 12.5) {
      if (out < 8.6) return z < 1 ? M.snowShade : 0;
      return x > c + r + door - 1 ? 0 : brick(dy + 40, z, 3);
    }
    if (far > r) return 0;
    if (far > r - thick) return brick((Math.atan2(dy, dx) / TURN + 1) * 192, z, 1);
    if (z > 1) {
      const fire = Math.hypot(dx, dy);
      if (z < 3) return fire < 5 ? M.woodDark : 0;
      return fire < 4.4 - (z - 3) * 0.6 ? (fire < 2 ? M.fire : M.flame) : 0;
    }
    return a < 9 && dx < -6 ? M.kerbRed : M.snowShade;
  });
  // a flag on top
  v.rod(2, high - 4, high + 10, c, c, 0.9, M.woodDark);
  for (let k = 0; k < 10; k++) {
    const w = Math.max(0, 3 - Math.floor(k / 3));
    v.box(c + 1 + k, c - 1, high + 6 - w, c + 2 + k, c, high + 7 + w, M.kerbRed);
  }
  return v;
}

// ---- spikes of ice

export const SPIKED = 3;

/** Blue ones that lean out to all sides, as clear as glass. */
export function spikes(i: number): Volume {
  const n = 26;
  const v = new Volume(n, n, 40);
  const c = n / 2;
  const all = Array.from({ length: 6 }, (_, k) => {
    const a = (k / 5) * TURN + dice(i, k) * 0.8;
    const lean = k === 5 ? 0.04 : 0.24 + dice(i, k, 2) * 0.2;
    const at = k === 5 ? 0 : 3 + dice(i, k, 3) * 2;
    return {
      x: c + Math.cos(a) * at,
      y: c + Math.sin(a) * at,
      dx: Math.cos(a) * lean,
      dy: Math.sin(a) * lean,
      high: k === 5 ? 34 + (i % 3) * 2.6 : 14 + dice(i, k, 4) * 12,
      r: k === 5 ? 4.8 : 2.7 + dice(i, k, 5) * 1.3,
      turn: dice(i, k, 6) * 6,
    };
  });
  return v.shape((x, y, z) => {
    for (const s of all) {
      const [u, w] = [x - s.x - s.dx * z, y - s.y - s.dy * z];
      const up = z / s.high;
      if (up > 1) continue;
      // six flat sides, and a point
      const a = Math.atan2(w, u) + s.turn;
      const part = (((a / TURN) * 6) % 1) + (a < 0 ? 1 : 0);
      const far = Math.hypot(u, w) * Math.cos((part - 0.5) * (TURN / 6));
      const r = s.r * (up < 0.62 ? 1 : (1 - up) / 0.38);
      if (far > Math.max(r, 0.6)) continue;
      const side = Math.floor((a / TURN) * 6 + 12) % 3;
      if (up > 0.9) return M.iceWhite;
      return side === 0 ? M.frostDark : side === 1 || dice(x, y, z) > 0.93 ? M.frost : M.iceLight;
    }
    return z < 2 && Math.hypot(x - c, y - c) < 9 + dice(x >> 1, y >> 1, i) * 3 ? M.snowShade : 0;
  });
}

// ---- the ship that froze in

export const WHALER = { long: 104, wide: 40, high: 92 } as const;

/** A wooden ship with three masts, lying over to one side: snow on its deck and its yards, ice on
 * all its ropes. */
export function whaler(): Volume {
  const { long, wide, high } = WHALER;
  const v = new Volume(long, wide, high);
  const mid = wide / 2 - 5;
  const lean = 0.115;
  /** How broad it is at a place along it, and how high its side goes there. */
  const beam = curve([
    [6, 9],
    [12, 11.5],
    [30, 13],
    [58, 13],
    [74, 10.5],
    [84, 6],
    [91, 0.6],
  ]);
  const rail = curve([
    [6, 33],
    [26, 32],
    [27, 24],
    [66, 23],
    [82, 27],
    [92, 31],
  ]);
  v.shape(
    (x, y0, z) => {
      const y = y0 - mid - z * lean;
      const a = Math.abs(y);
      const top = rail(x);
      // it is narrower further down, and its bow falls off to the front
      const out =
        beam(x - Math.max(0, x - 60) * (1 - z / 34) * 0.1) * (0.72 + 0.28 * Math.min(1, z / 14));
      if (!within(x, 6, 91.5) || z > top || a > out) return 0;
      const deck = top - 4;
      const skin = out - a < 1.6 || x < 7.6;
      if (!skin) {
        if (within(z, deck - 1, deck)) return M.plankLight;
        if (within(z, deck, deck + 1.4)) return dice(x >> 2, y0 >> 1, 5) > 0.36 ? M.snow : 0;
        return 0;
      }
      if (z > top - 1) return M.snow;
      if (within(z, deck - 4, deck - 2)) return M.white;
      if (within(z, deck - 8, deck - 4)) {
        // its ports, every one with a lid
        const port = ((x % 10) + 10) % 10;
        return x > 26 && x < 74 && port < 4 && z > deck - 7.4 ? M.black : M.kerbRed;
      }
      if (x < 7.6 && within(z, 24, 29) && a < 8)
        return Math.floor(y + 40) % 4 < 1 ? M.white : M.lamp;
      return Math.floor(z / 2) % 2 ? M.woodDark : M.barkDark;
    },
    [0, 0, 0, long, wide, 35],
  );
  const at = (x: number, z: number, y = 0): Vec3 => [x, mid + y + z * lean, z];
  // the bowsprit, and a dog at the bow of it
  tube(v, at(84, 27), at(103, 37), 1.3, M.wood);
  tube(v, at(89, 24), at(93, 30), 1.8, M.gold);
  for (const [x, tall, yards] of [
    [20, 70, [44, 57]],
    [45, 90, [44, 60, 74]],
    [69, 78, [42, 56, 68]],
  ] as const) {
    tube(v, at(x, 18), at(x, tall), 1.5, M.wood);
    v.box(x - 1, mid - 1 + tall * lean, tall, x + 1, mid + 1 + tall * lean, tall + 1, M.snow);
    for (const [k, z] of yards.entries()) {
      const half = 17 - k * 3.6;
      // each lies across it, a sail rolled up on it and snow on top of that
      tube(v, at(x + 1.5, z, -half), at(x + 1.5, z, half), 1.1, M.woodDark);
      tube(v, at(x + 1.5, z - 1.7, -half + 2), at(x + 1.5, z - 1.7, half - 2), 1.6, M.cream);
      for (let y = -half; y < half; y++)
        if (dice(x, z, Math.floor(y)) > 0.2) {
          const [px, py, pz] = at(x + 1.5, z + 1, y);
          v.box(
            px - 1,
            Math.floor(py),
            Math.floor(pz),
            px + 1,
            Math.floor(py) + 1,
            Math.floor(pz) + 1,
            M.snow,
          );
        }
      // a rag of sail that came loose
      if (k === 0 && x !== 20)
        for (let y = 2; y < half - 3; y++)
          for (let q = 0; q < 6 + dice(x, y, 3) * 8; q++) {
            const [px, py, pz] = at(x + 1.5, z - 3 - q, y);
            v.set(Math.floor(px), Math.floor(py), Math.floor(pz), M.white);
          }
    }
    // ropes down to the rail on both sides, white with frost
    for (const s of [-1, 1])
      tube(v, at(x, tall - 6), at(x - 7, 24, s * 11.4), 0.62, M.iceWhite, true);
  }
  // the basket up in the middle one, and a flag
  v.rod(2, 78, 82, 45, mid + 80 * lean, 3.6, M.woodDark);
  for (let k = 0; k < 11; k++)
    v.box(
      46 + k,
      mid + 88 * lean - 1,
      86,
      47 + k,
      mid + 88 * lean,
      91 - (k >> 2),
      k % 4 < 2 ? M.kerbRed : M.white,
    );
  return v;
}

// ---- the great fir

export const FIR = { r: 32, high: 92 } as const;

/** How far out a tree of so many skirts goes at a height, and which of them that is. */
const skirted = (
  z: number,
  foot: number,
  top: number,
  wide: number,
  n: number,
): [number, number] => {
  const step = (top - foot) / n;
  const k = Math.floor((z - foot) / step);
  const up = (z - foot - k * step) / step;
  const each = wide / (n + 0.4);
  return [(n + 0.4 - k) * each - up * (each + wide * 0.09), up];
};

/** The great fir: snow on its boughs, balls in every colour, lights all round it, a star on top. */
export function xmasTree(): Volume {
  const { r, high } = FIR;
  const n = r * 2;
  const v = new Volume(n, n, high);
  const [foot, top, skirts] = [9, high - 9, 6];
  v.shape((x, y, z) => {
    const [dx, dy] = [x - r, y - r];
    const far = Math.hypot(dx, dy);
    if (z < foot) {
      if (z < 5 && far < 6.5) return z > 4 ? M.snow : Math.floor(z / 2) % 2 ? M.kerbRed : M.redDark;
      return far < 2.6 ? M.bark : 0;
    }
    if (z > top) return 0;
    const [most, up] = skirted(z, foot, top, r - 1, skirts);
    // boughs to all sides, each with a point
    const k = Math.floor((z - foot) / ((top - foot) / skirts));
    const bough =
      Math.abs((((Math.atan2(dy, dx) / TURN + 1) * (13 - k) + (k % 2) * 0.5) % 1) - 0.5) * 2;
    const out = most - bough * (2.6 - k * 0.2) * (1 - up);
    if (far > Math.max(out, 1.2)) return 0;
    if (up < 0.1 && far > out - 1.4 && dice(x, y, k) > 0.62) return 0;
    // snow lies on the ends of them
    if (far > out - 2.2 && up > 0.05 && up < 0.62 && bough < 0.66 && dice(x >> 1, y >> 1, k) > 0.3)
      return snowy(x, y, z);
    const t = dice(x, y, z);
    return t < 0.32 ? M.pineDark : t < 0.86 ? M.pine : M.pineLight;
  });
  // a string of lights winds up round it, and balls hang at the ends of the boughs
  const COLOURS = [M.gold, M.kerbRed, M.blue, M.pink, M.orange, M.purple];
  for (let i = 0; i < 190; i++) {
    const t = i / 190;
    const z = foot + 3 + (top - foot - 8) * t;
    const a = t * TURN * 6.4;
    const [most] = skirted(z, foot, top, r - 1, skirts);
    const far = Math.max(1.4, most - 0.6);
    const [x, y] = [r + Math.cos(a) * far, r + Math.sin(a) * far];
    const m = i % 5 === 0 ? M.lamp : M.goldLight;
    v.set(Math.floor(x), Math.floor(y), Math.floor(z), m);
    if (i % 5 === 0)
      v.box(
        Math.floor(x),
        Math.floor(y),
        Math.floor(z),
        Math.floor(x) + 2,
        Math.floor(y) + 2,
        Math.floor(z) + 1,
        m,
      );
  }
  for (let k = 0; k < skirts; k++) {
    const step = (top - foot) / skirts;
    const z = foot + k * step + 1.6;
    const [most] = skirted(z, foot, top, r - 1, skirts);
    const balls = 11 - k * 1.5;
    for (let i = 0; i < Math.floor(balls); i++) {
      const a = ((i + (k % 2) * 0.5) / Math.floor(balls)) * TURN + 0.2;
      const [x, y] = [r + Math.cos(a) * (most - 1), r + Math.sin(a) * (most - 1)];
      const m = COLOURS[(i + k * 2) % COLOURS.length]!;
      const size = 2.7 - k * 0.16;
      v.shape(
        (px, py, pz, was) => {
          const off = Math.hypot(px - x, py - y, pz - z);
          if (off > size) return was;
          return Math.hypot(px - x + 0.9, py - y + 0.9, pz - z - 1.3) < 1 ? M.white : m;
        },
        [
          Math.max(0, Math.floor(x - 3)),
          Math.max(0, Math.floor(y - 3)),
          Math.max(0, Math.floor(z - 3)),
          Math.min(n, Math.ceil(x + 3)),
          Math.min(n, Math.ceil(y + 3)),
          Math.ceil(z + 3),
        ],
      );
    }
  }
  // the star: two of them, crosswise, so that it is one from every side
  v.shape(
    (x, y, z, was) => {
      const [dx, dy, dz] = [x - r, y - r, z - high + 9];
      if (Math.abs(dy) < 1.2 && star(dx, dz, 9)) return Math.abs(dy) < 1 ? M.goldLight : M.gold;
      if (Math.abs(dx) < 1.2 && star(dy, dz, 9)) return M.gold;
      return was;
    },
    [r - 10, r - 10, high - 19, r + 10, r + 10, high],
  );
  return v;
}

// ---- a sleigh full of presents

export const SLEIGH = { long: 50, wide: 24, high: 34 } as const;

/** It is red, its runners are of gold and turn up in front of it; it faces +x. */
export function sleigh(): Volume {
  const { long, wide, high } = SLEIGH;
  const v = new Volume(long, wide, high);
  const c = wide / 2;
  /** How high its side is. */
  const side = curve([
    [4, 25],
    [8, 26],
    [16, 18],
    [30, 14],
    [38, 17],
    [43, 23],
  ]);
  v.shape((x, y, z) => {
    const a = Math.abs(y - c);
    // the runners: long, then up and round
    if (within(a, 7, 9)) {
      if (z < 1.6 && within(x, 3, 42)) return M.gold;
      const [u, w] = [x - 41, z - 7];
      const far = Math.hypot(u, w);
      if (within(far, 5.4, 7) && (u > 0 || w > 4)) return M.gold;
      if (z < 7 && (within(x, 11, 13) || within(x, 31, 33))) return M.brass;
    }
    const top = side(x);
    const foot = x > 36 ? 7 + (x - 36) * 0.9 : x < 8 ? 7 + (8 - x) * 0.5 : 7;
    if (!within(x, 4, 44) || !within(z, foot, top) || a > 10) return 0;
    if (a > 8.4 || x < 5.6 || x > 42.4 || z < foot + 1.4) {
      if (z > top - 1.3) return M.gold;
      const swirl = Math.hypot(x - 14, (z - 15) * 1.2);
      return within(swirl, 3.4, 4.6) && a > 9 ? M.gold : z < foot + 1.4 ? M.redDark : M.kerbRed;
    }
    return z < foot + 3 ? M.woodDark : 0;
  });
  // the seat, and a sack behind it with what is for everybody
  v.box(26, c - 8, 8, 34, c + 8, 14, M.leather);
  v.shape(
    (x, y, z, was) => {
      const far = Math.hypot((x - 15) / 9.4, (y - c) / 8.6, (z - 17) / 12);
      if (far > 1 || was) return was;
      return within(z, 26, 28)
        ? M.gold
        : dice(x >> 1, y >> 1, z >> 1) > 0.8
          ? M.greenDark
          : M.green;
    },
    [5, 3, 8, 26, wide - 3, high],
  );
  for (const [x, y, z, s, m, o] of [
    [16, c - 6, 24, 8, M.blue, M.white],
    [10, c - 1, 25, 7, M.yellow, M.kerbRed],
    [17, c + 1, 26, 6, M.purple, M.yellow],
    [36, c - 6, 10, 6, M.lime, M.kerbRed],
  ] as const)
    v.shape(
      (px, py, _, was) => {
        const [a, b] = [Math.abs(px - x - s / 2), Math.abs(py - y - s / 2)];
        return Math.max(a, b) < s / 2 ? (Math.min(a, b) < 1 ? o : m) : was;
      },
      [x, Math.floor(y), z, x + s, Math.floor(y) + s, Math.min(high, z + s)],
    );
  return v;
}

// ---- a goal for giants

export const GOAL = { deep: 16, wide: 68, high: 36 } as const;

/** Two red posts, a bar across, and a net behind them: it is open to +x. */
export function iceGoal(): Volume {
  const { deep, wide, high } = GOAL;
  const v = new Volume(deep, wide, high);
  const c = wide / 2;
  v.shape((x, y, z) => {
    const a = Math.abs(y - c);
    // how far back it goes at a height
    const back = 1.5 + (z / high) * 6;
    const net = (Math.floor(y) % 4 === 0 ? 1 : 0) + (Math.floor(z + x) % 4 === 0 ? 1 : 0);
    if (x > deep - 3 && (a > c - 3 || z > high - 3)) return M.rinkRed;
    if (z > high - 3 || x < back - 1.5 || a > c - 1) return 0;
    if (x < back + 0.5 && a < c - 1) return net ? M.white : 0;
    const side = a > c - 2.4;
    if (side || z > high - 4)
      return (Math.floor(x) % 4 === 0 ? 1 : 0) + (Math.floor(z) % 4 === 0 ? 1 : 0) ? M.white : 0;
    return 0;
  });
  v.box(0, 1, 0, deep, 3, 2, M.rinkRed);
  v.box(0, wide - 3, 0, deep, wide - 1, 2, M.rinkRed);
  v.box(0, 1, 0, 2, wide - 1, 2, M.rinkRed);
  return v;
}

// ---- what stands about the lake

export const FIRS = 4;

/** A fir in winter: snow lies on every skirt of boughs and hangs down over it in tongues, and under
 * that it is as green as ever. */
export function fir(i: number): Volume {
  const size = 0.84 + (i % 4) * 0.12;
  const [r, high] = [Math.round(10 * size), Math.round(50 * size)];
  const v = new Volume(r * 2, r * 2, high);
  const [foot, skirts] = [5, 5];
  return v.shape((x, y, z) => {
    const [dx, dy] = [x - r, y - r];
    const far = Math.max(Math.abs(dx), Math.abs(dy), (Math.abs(dx) + Math.abs(dy)) * 0.72);
    if (z < foot) return far < 1.6 ? M.bark : 0;
    const [most, up] = skirted(z, foot, high, r, skirts);
    const k = Math.floor((z - foot) / ((high - foot) / skirts));
    if (far > Math.max(most, 0.9)) return 0;
    const tongue = Math.floor((Math.atan2(dy, dx) / TURN + 1) * (17 - k * 3) + dice(k, i));
    const down = 0.3 + 0.24 * dice(tongue, k, i + 3);
    if (up > down) return up < down + 0.12 ? M.snowShade : M.snow;
    if (up < 0.12 && far > most - 1.1 && dice(x, y, k + i) > 0.6) return 0;
    return up < 0.15 ? M.pineDark : dice(x, y + i, z) < 0.75 ? M.pine : M.pineLight;
  });
}

export const CABINS = 2;

/** A house of logs, deep in the snow, its windows lit; its front to where y is least. */
export function cabin(i: number): Volume {
  const [long, wide, high] = [40 + i * 8, 30, 36];
  const v = new Volume(long, wide, high);
  const c = wide / 2;
  const wall = 13;
  const roof = (a: number): number => wall + 14 - a * 0.95;
  v.shape((x, y, z) => {
    const a = Math.abs(y - c);
    const end = Math.min(x - 2, long - 2 - x);
    if (z < roof(a) && a < 12 && end > 0) {
      if (Math.min(end, 12 - a, roof(a) - z) > 1.6) return 0;
      if (end < 1 && 12 - a < 3) return M.barkDark;
      return Math.floor(z / 2) % 2 ? M.wood : M.woodDark;
    }
    const up = z - roof(a);
    if (a < 14.6 && within(up, 0, 4.4)) return snowy(x, y, z);
    return a > 13 && within(up, -3 * dice(x, 1, i), 0) && dice(x, 2, i) > 0.5 ? M.iceLight : 0;
  });
  // the door in the middle, windows beside it, all with a warm light behind
  const mid = Math.floor(long / 2);
  v.box(mid - 3, 3, 0, mid + 3, 5, 10, M.kerbRed);
  for (const x of [mid - 13, mid + 8]) {
    v.box(x - 1, 2, 3, x + 6, 5, 11, M.white);
    v.box(x, 2, 4, x + 5, 5, 10, M.amber);
    v.box(x + 2, 2, 4, x + 3, 4, 10, M.white);
  }
  for (const x of [2, long - 4]) v.box(x, c - 3, 15, x + 2, c + 3, 21, M.amber);
  v.box(7, c + 2, 20, 13, c + 8, high - 1, M.stoneDark);
  v.box(6, c + 1, high - 1, 14, c + 9, high, M.snow);
  return v;
}

const several = (
  name: string,
  n: number,
  make: (i: number) => Volume,
): Record<string, () => Volume> =>
  Object.fromEntries(Array.from({ length: n }, (_, i) => [`${name}${i}`, () => make(i)]));

export const LAKE: Readonly<Record<string, () => Volume>> = {
  ...several('icehut', ICEHUTS, icehut),
  ...several('snowman', SNOWMEN, snowman),
  igloo,
  ...several('spikes', SPIKED, spikes),
  whaler,
  'xmas-tree': xmasTree,
  sleigh,
  'ice-goal': iceGoal,
  ...several('fir', FIRS, fir),
  ...several('cabin', CABINS, cabin),
};
