import { pow } from '../engine/exact';
import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { dice, tube, within } from './kit';
import { write } from './letters';

/**
 * What stands on the moon: the dogs' base, domes with rooms in them and the tunnels between those,
 * panels that catch the sun, rovers, the lander they came in, a dish to listen with, grey rock all
 * round, and the rocket on its pad.
 */
export const LUNAR = {
  dome: 2,
  tunnel: 2,
  lander: 2,
  radar: 2,
  moonrock: 2,
  crag: 3,
  ship: 2,
  gantry: 2,
} as const;

const TURN = Math.PI * 2;

// ---- the domes

/** How broad each of the domes is and how high, in its own blocks, and what is painted on it. */
export const DOMES = [
  { r: 31, high: 31, wide: 0, paint: M.orange, dark: M.orangeDark },
  { r: 23, high: 23, wide: 0, paint: M.teal, dark: M.tealDark },
  { r: 23, high: 23, wide: 1, paint: M.blue, dark: M.navy },
] as const;
/** How thick their skin is. */
const SKIN = 2;

/** A dome to live in: white panels between ribs, a painted band, round windows, a way in to every
 * side, and in it all that a dog needs on the moon. */
export function dome(i: number): Volume {
  const { r, high, wide, paint, dark } = DOMES[i]!;
  const n = r * 2;
  const v = new Volume(n, n, high + 9);
  const c = r;
  const ribs = r > 25 ? 12 : 8;
  v.shape((x, y, z) => {
    const [dx, dy] = [x - c, y - c];
    const flat = Math.hypot(dx, dy);
    // it stands on a low wall and closes over that
    const foot = 5;
    const up = Math.max(0, z - foot) / (high - foot);
    if (up > 1) return 0;
    const out = r * Math.sqrt(1 - up * up);
    if (flat > out) return 0;
    const over = Math.max(0, z + 1 - foot) / (high - foot);
    const thin = (over > 1 ? 0 : r * Math.sqrt(1 - over * over)) - 0.6;
    if (flat < Math.min(out - SKIN, thin)) return z < 1 ? floor(x, y) : 0;
    const a = Math.atan2(dy, dx);
    const turn = (a / TURN + 1) * ribs;
    const off = Math.abs(turn - Math.round(turn)) * (TURN / ribs) * flat;
    // a way in to each side, big enough for a dog in its suit
    const [p, q] = Math.abs(dx) > Math.abs(dy) ? [Math.abs(dy), 1] : [Math.abs(dx), 0];
    if (p < 5.5 && z < 12) {
      if (p > 4.4 || z > 10.8) return dark;
      return Math.max(Math.abs(dx), Math.abs(dy)) > r - 1.2 ? (q ? M.steel : M.steelDark) : 0;
    }
    if (z < 2) return M.steelDark;
    if (within(z, 13, 17)) {
      // a window between each rib and the next
      const pane = Math.abs((turn % 1) - 0.5) * (TURN / ribs) * flat;
      if (pane < 2.1 && within(z, 13.4, 16.6)) return M.pane;
      return within(z, 13.4, 16.6) && pane < 3.2 ? dark : paint;
    }
    if (off < 0.8) return M.steel;
    if (up > 0.93) return M.steelDark;
    if (wide && up > 0.42) return Math.floor(turn * 2) % 2 ? M.pane : M.hull;
    const seam = Math.floor(z) === 23 || Math.floor(z) === 27;
    return seam
      ? M.hullDark
      : dice(Math.floor(turn), Math.floor(z / 5), i) > 0.86
        ? M.hullDark
        : M.hull;
  });
  // what sticks out on top
  v.rod(2, high - 1, high + 6, c, c, 1.1, M.steelDark);
  v.box(c - 1, c - 1, high + 6, c + 1, c + 1, high + 9, M.tail);
  furnish(v, c, i);
  return v;
}

const floor = (x: number, y: number): number =>
  (Math.floor(x / 4) + Math.floor(y / 4)) & 1 ? M.butter : M.cream;

/** What is in a dome: nobody sees it before there is a hole in the wall. */
function furnish(v: Volume, c: number, i: number): void {
  const at = (
    x: number,
    y: number,
    z: number,
    l: number,
    w: number,
    h: number,
    m: number,
  ): void => {
    v.box(c + x, c + y, z, c + x + l, c + y + w, z + h, m);
  };
  if (i === 0) {
    // a round table with bowls on it, a pillar of screens, beds along the wall
    v.rod(2, 1, 5, c, c, 1.6, M.steel).rod(2, 5, 6, c, c, 6, M.woodLight);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TURN;
      at(Math.round(Math.cos(a) * 4) - 1, Math.round(Math.sin(a) * 4) - 1, 6, 2, 2, 1, M.red);
    }
    for (const [x, y] of [
      [-20, -17],
      [-20, 9],
      [10, -17],
      [10, 9],
    ] as const) {
      at(x, y, 1, 10, 7, 3, M.steelDark);
      at(x, y, 4, 10, 7, 1, x < 0 ? M.sky : M.coral);
      at(x < 0 ? x : x + 7, y + 1, 5, 3, 5, 1, M.white);
    }
    at(-3, 13, 1, 6, 6, 10, M.steelDark);
    at(-2, 12, 5, 4, 1, 4, M.go);
  } else {
    // racks of plants under lamps, or of tools
    for (const x of [-13, 7])
      for (let k = 0; k < 3; k++) {
        const z = 1 + k * 4;
        at(x, -8, z, 6, 16, 1, M.steel);
        for (let y = -8; y < 8; y += 2)
          at(
            x + 1,
            y,
            z + 1,
            4,
            1,
            2,
            i === 1 ? (y & 4 ? M.leafLight : M.petalRed) : y & 4 ? M.yellow : M.kerbRed,
          );
      }
    at(-2, -2, 1, 4, 4, 8, i === 1 ? M.sky : M.steelDark);
  }
}

/** A tunnel from one dome to the next: half a pipe with rings about it, open at both ends. */
export function tunnel(): Volume {
  const [long, r] = [34, 9];
  const v = new Volume(long, r * 2 + 2, r + 5);
  const c = r + 1;
  return v.shape((x, y, z) => {
    const d = Math.hypot(y - c, Math.max(0, z - 4));
    const ring = Math.floor(x) % 8 < 2;
    if (d > r + (ring ? 1 : 0) || (z > 4 && z - 4 > r)) return 0;
    if (d < r - 1.6) return z < 1 ? M.steelDark : 0;
    if (ring) return M.steelDark;
    if (within(z, 6, 9) && Math.floor(x) % 8 > 2 && Math.floor(x) % 8 < 7) return M.pane;
    return Math.floor(x) % 16 < 8 ? M.hull : M.hullDark;
  });
}

// ---- what stands about

/** A panel that turns its face to the sun, on a leg. */
export function solar(): Volume {
  const [long, wide, high] = [64, 34, 40];
  const v = new Volume(long, wide, high);
  const [c, d] = [long / 2, wide / 2];
  // its face slants: how high it is there, and one block of it is a cell, its frame or a wire
  v.shape((x, y, z) => {
    if (z < 2) return Math.hypot((x - c) / 1.5, y - d) < 8 ? M.stone : 0;
    const face = 15 + (y / wide) * 22;
    if (z > face || z < face - 2) return 0;
    const e = Math.min(x, long - x, y, wide - y);
    if (e < 1.2) return M.hullDark;
    if (z < face - 1) return M.steelDark;
    const [a, b] = [Math.floor(x - 2) % 10, Math.floor(y - 2) % 10];
    if (a === 9 || b === 9) return M.hullDark;
    return (Math.floor((x - 2) / 10) + Math.floor((y - 2) / 10)) & 1 ? M.solar : M.solarLight;
  });
  tube(v, [c, d, 1], [c, d, 25], 1.9, M.steel, true);
  for (const s of [-1, 1]) tube(v, [c + s * 2, d, 12], [c + s * 20, d, 25], 1.2, M.steel, true);
  return v;
}

const ROVERS = [
  { paint: M.orange, dark: M.orangeDark },
  { paint: M.blue, dark: M.navy },
  { paint: M.hull, dark: M.kerbRed },
] as const;

/** A rover: a floor on six broad wheels of wire, two seats, a roll bar, a dish and a flag. */
export function rover(i: number): Volume {
  const { paint, dark } = ROVERS[i]!;
  const [long, wide, high] = [58, 36, 42];
  const v = new Volume(long, wide, high);
  const c = wide / 2;
  const axles = [9, 29, 49];
  v.shape((x, y, z) => {
    const a = Math.abs(y - c);
    for (const w of axles) {
      const r = Math.hypot(x - w, z - 7.5);
      if (r < 7.5 && a > 11) {
        if (r > 5.6) return (Math.atan2(z - 7.5, x - w) * 3 + 20) % 1 < 0.5 ? M.steel : M.steelDark;
        if (r < 2) return M.chrome;
        return a > 16 ? ((Math.floor(x) + Math.floor(z)) & 1 ? M.steel : 0) : M.gun;
      }
      if (r < 8.6 && a > 10.5) return 0;
    }
    if (z < 6 || a > 15) return 0;
    if (z < 9) return a < 11 ? M.steelDark : 0;
    if (z < 11) return Math.min(x, long - x) < 2 ? dark : paint;
    // its nose, a box of gold behind the seats
    if (x > long - 14) return z < 11 + (long - x) * 0.45 && a < 12 ? paint : 0;
    if (x < 15)
      return z < 21 && a < 12 ? (dice(x / 2, y / 2, z / 2) > 0.6 ? M.foilDark : M.foil) : 0;
    return 0;
  });
  for (const s of [-1, 1]) {
    const y = s > 0 ? c + 2 : c - 9;
    v.box(20, y, 11, 29, y + 7, 14, M.white).box(18, y, 11, 21, y + 7, 25, M.white);
    v.box(20, y + 1, 14, 21, y + 6, 23, dark);
    tube(v, [16, c + s * 11, 11], [16, c + s * 11, 31], 1.1, M.steel);
    tube(v, [16, c + s * 11, 30], [40, c + s * 11, 12], 1.1, M.steel);
    v.box(long - 3, Math.round(c + s * 7) - 2, 11, long - 1, Math.round(c + s * 7) + 2, 14, M.lamp);
  }
  tube(v, [16, c - 11, 30.5], [16, c + 11, 30.5], 1.1, M.steel);
  // the dish looks up and ahead, the flag stands behind
  tube(v, [8, c + 6, 20], [8, c + 6, 33], 1, M.steelDark);
  v.shape(
    (x, y, z, was) => {
      const [u, w, q] = [x - 8, y - c - 6, z - 35];
      const deep = u * 0.6 + q * 0.8;
      const out = Math.sqrt(Math.max(0, u * u + w * w + q * q - deep * deep));
      return out < 6.5 && Math.abs(deep - out * out * 0.07) < 0.8 ? M.hull : was;
    },
    [0, 14, 26, 20, wide, high],
  );
  tube(v, [4, c - 9, 20], [4, c - 9, 40], 0.8, M.steel);
  v.box(5, c - 10, 33, 13, c - 9, 39, dark);
  return v;
}

/** The lander: gold foil about its tanks, four long legs, a white cabin with a ladder, and up top
 * what it goes home in. */
export function lander(): Volume {
  const n = 58;
  const v = new Volume(n, n, 58);
  const c = n / 2;
  /** How far from the middle a place is of what has eight sides. */
  const eight = (x: number, y: number): number => {
    const [a, b] = [Math.abs(x - c), Math.abs(y - c)];
    return Math.max(a, b, (a + b) * 0.7071);
  };
  v.shape((x, y, z) => {
    const r = eight(x, y);
    // the bell under it
    if (z < 13) {
      if (z < 5) return 0;
      const bell = 3 + (13 - z) * 0.55;
      const d = Math.hypot(x - c, y - c);
      return d < bell && d > bell - 1.6 ? M.gun : 0;
    }
    if (z < 28) {
      const w = 17 - Math.max(0, z - 26) * 1.5;
      if (r > w) return 0;
      if (r < w - 2) return M.steelDark;
      const fold = dice(Math.floor((x + y) / 3), Math.floor(z / 3), Math.floor((x - y) / 4));
      if (within(z, 19, 21)) return M.black;
      return fold > 0.66 ? M.foilDark : fold < 0.12 ? M.goldLight : M.foil;
    }
    if (z < 47) {
      // the cabin: round, a flat face with two windows to the front
      const [dx, dy] = [x - c, y - c];
      const w = z > 42 ? 12 - (z - 42) * 1.4 : 12;
      if (Math.hypot(dx, dy) > w || dx > 10) return 0;
      if (Math.hypot(dx, dy) < w - 2 && dx < 8 && z < 44) return z < 29 ? M.steel : 0;
      if (dx > 9 && within(z, 35, 41) && within(Math.abs(dy), 2, 7)) return M.glassHi;
      if (dx > 9 && within(z, 28, 34) && Math.abs(dy) < 3.5) return M.black;
      if (within(z, 42, 43)) return M.kerbRed;
      return dice(Math.floor((dx + dy) / 6), Math.floor(z / 7), 3) > 0.72 ? M.hullDark : M.hull;
    }
    return 0;
  });
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TURN + TURN / 8;
    const [s, t] = [Math.cos(a), Math.sin(a)];
    const foot = [c + s * 27, c + t * 27, 2] as const;
    tube(v, [c + s * 15, c + t * 15, 25], foot, 1.5, M.steel, true);
    tube(v, [c + s * 14, c + t * 14, 15], [c + s * 24, c + t * 24, 8], 1.1, M.steelDark, true);
    v.rod(2, 0, 2, foot[0], foot[1], 4.4, M.foil);
  }
  for (let z = 3; z < 28; z += 3) v.box(c + 18, c - 3, z, c + 19, c + 3, z + 1, M.steel);
  for (const y of [c - 4, c + 3]) v.box(c + 18, y, 0, c + 19, y + 1, 30, M.steel);
  // four small jets, a dish, and a hatch on top
  for (const [s, t] of [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ] as const)
    v.box(c + s * 11 - 1, c + t * 11 - 1, 33, c + s * 11 + 2, c + t * 11 + 2, 36, M.gun);
  v.rod(2, 47, 49, c, c, 5, M.steelDark);
  tube(v, [c - 7, c, 44], [c - 9, c, 52], 0.9, M.steel);
  v.shape(
    (x, y, z, was) => {
      const [u, w, q] = [x - c + 9, y - c, z - 53];
      const deep = -u * 0.5 + q * 0.87;
      const out = Math.sqrt(Math.max(0, u * u + w * w + q * q - deep * deep));
      return out < 6 && Math.abs(deep - out * out * 0.08) < 0.8 ? M.white : was;
    },
    [8, 18, 46, 32, 42, 58],
  );
  return v;
}

/** A great dish on a tower, to hear what is said back home. */
export function radar(): Volume {
  const [n, high] = [60, 74];
  const v = new Volume(n, n, high);
  const c = n / 2;
  v.box(c - 9, c - 9, 0, c + 9, c + 9, 3, M.stone);
  for (const [s, t] of [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ] as const) {
    tube(v, [c + s * 7, c + t * 7, 3], [c + s * 3, c + t * 3, 34], 1.2, M.kerbRed);
    const [u, w] = s === t ? [-s, t] : [s, -t];
    for (let z = 4; z < 32; z += 10) {
      const [a, b] = [7 - (z / 34) * 4, 7 - ((z + 9) / 34) * 4];
      tube(v, [c + s * a, c + t * a, z], [c + u * b, c + w * b, z + 9], 0.8, M.white, true);
    }
  }
  v.box(c - 5, c - 5, 34, c + 5, c + 5, 39, M.steelDark);
  // it looks up and to +x
  const way = [0.38, 0, 0.925] as const;
  v.shape(
    (x, y, z, was) => {
      const [u, w, q] = [x - c, y - c, z - 42];
      const deep = u * way[0] + q * way[2];
      const out = Math.sqrt(Math.max(0, u * u + w * w + q * q - deep * deep));
      if (out > 28.5) return was;
      const bowl = out * out * 0.016;
      if (Math.abs(deep - bowl) < 1) {
        if (out > 26.6) return M.kerbRed;
        return Math.floor(out / 6) % 2 ? M.hull : M.hullDark;
      }
      // what holds the bowl from behind
      return deep < bowl && deep > bowl - 5 && out < 7 ? M.steelDark : was;
    },
    [0, 0, 24, n, n, high],
  );
  const tip = [c + way[0] * 22, c, 42 + way[2] * 22] as const;
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TURN;
    const [p, q] = [Math.cos(a) * 18, Math.sin(a) * 18];
    tube(v, [c + p * way[2] + 3, c + q, 42 - p * way[0] + 5], tip, 0.8, M.steel, true);
  }
  tube(v, tip, [tip[0] + 2, tip[1], tip[2] + 4], 2, M.tail);
  return v;
}

/** What the base is supplied with: a white box in a frame, a paw on every side. */
export function box(): Volume {
  const n = 22;
  const v = new Volume(n, n, n);
  /** A paw's print about the middle of a side. */
  const paw = (a: number, b: number): boolean =>
    Math.hypot(a, b + 2) < 2.9 ||
    Math.hypot(Math.abs(a) - 1.6, b - 3) < 1.25 ||
    Math.hypot(Math.abs(a) - 4, b - 1) < 1.25;
  return v.shape((x, y, z) => {
    const e = [Math.min(x, n - x), Math.min(y, n - y), Math.min(z, n - z)];
    const rims = e.filter((d) => d < 3).length;
    if (rims >= 2) {
      if (rims === 3) return e.some((d) => d < 1) ? M.orangeDark : M.orange;
      return M.orange;
    }
    if (e.some((d) => d < 1)) return 0;
    if (!e.some((d) => d < 2)) return M.steelDark;
    const [a, b] = e[2]! < 2 ? [x - 11, y - 11] : [e[0]! < 2 ? y - 11 : x - 11, z - 11];
    return paw(a, b) ? M.navy : M.hull;
  });
}

// ---- rock

/** How light a piece of the moon's rock is on its sides, by dice of its own. */
const TONES = [M.crag, M.crag, M.cragDark, M.crag] as const;

/** A boulder with flat faces, as if it had been struck off something bigger: it goes to pieces when
 * somebody drives into it. */
export function moonrock(i: number): Volume {
  const n = [14, 18, 23, 16][i]!;
  const high = Math.round(n * 0.74);
  const v = new Volume(n, n, high);
  const c = n / 2;
  // the planes it is cut by: which way each looks, and how far off the middle it is
  const cuts = Array.from({ length: 11 }, (_, k) => {
    const a = (k * 2.4 + dice(i, k)) % TURN;
    const up = k < 6 ? 0.1 + dice(i, k, 1) * 0.35 : 0.7 + dice(i, k, 1) * 0.28;
    const flat = Math.sqrt(1 - up * up);
    const far = c * (k < 6 ? 0.8 + dice(i, k, 2) * 0.18 : 0.85 + dice(i, k, 2) * 0.3);
    return { x: Math.cos(a) * flat, y: Math.sin(a) * flat, z: up, far, k };
  });
  return v.shape((x, y, z) => {
    let [near, face] = [Infinity, 0];
    for (const p of cuts) {
      const d = p.far - ((x - c) * p.x + (y - c) * p.y + z * p.z);
      if (d < near) [near, face] = [d, p.k];
    }
    if (near < 0) return 0;
    if (near > 1.2) return M.cragDark;
    return cuts[face]!.z > 0.62 ? M.cragLight : TONES[(face + i) % TONES.length]!;
  });
}

/** How long a piece of the crater's wall is and how deep, a low one and a high one, in its own
 * blocks. */
export const CRAG = { long: 74, deep: [30, 36] } as const;
/** It is made of great blocks in three rows: where one ends along it and the next begins, how high
 * those of each row are at the least, and how many steps of what height more some of them have. */
const CUTS = [
  [0, 12, 27, 38, 52, 63, 74],
  [0, 15, 26, 41, 51, 65, 74],
  [0, 10, 24, 36, 47, 61, 74],
] as const;
const ROWS = [
  [9, 16, 23],
  [27, 35, 41],
] as const;
const RISE = { steps: 4, each: 4 } as const;

/** A piece of the wall of the crater all of it lies in: rock broken into great blocks, rising from
 * its front at y = 0. The first three are low, the others stand behind them. */
export function crag(i: number): Volume {
  const row = i < 3 ? 0 : 1;
  const [long, deep] = [CRAG.long, CRAG.deep[row]];
  const cuts = CUTS[i % 3]!;
  const rows = ROWS[row];
  const each = deep / rows.length;
  /** Where a block of a row begins, seen from its front. */
  const front = (a: number, b: number): number =>
    b === 0 ? 0 : Math.round(each * b + (dice(a, b, i + 40) - 0.5) * 7);
  const v = new Volume(long, deep, rows[2] + (RISE.steps - 1) * RISE.each + 1);
  return v.shape((x, y, z) => {
    const a = cuts.findIndex((_, k) => x < (cuts[k + 1] ?? long + 1));
    const b = y >= front(a, 2) ? 2 : y >= front(a, 1) ? 1 : 0;
    const top = rows[b]! + Math.floor(dice(a, b, i * 7 + 3) * RISE.steps) * RISE.each;
    if (z > top) return 0;
    // how far it is to the nearest edge of it: a step goes round its top
    const ends = Math.min(x - cuts[a]!, cuts[a + 1]! - x);
    const edge = Math.min(ends, y - front(a, b));
    if (z > top - 1) return edge < 1 ? 0 : dice(a, b, i) > 0.6 ? M.cragPale : M.cragLight;
    if (z > top - 2 && edge < 1) return M.cragLight;
    // a crack down some of them
    const crack = cuts[a]! + 4 + Math.floor(dice(a, b, i + 9) * 4);
    if (Math.floor(x) === crack + (Math.floor(z / 5) & 1) && dice(a, b, i + 5) > 0.5)
      return M.cragDark;
    return dice(a, b, i + 21) > 0.62 ? M.cragDark : M.crag;
  });
}

// ---- the rocket

/** How broad it is without its fins, and how high, in its own blocks. */
export const SHIP = { r: 13, high: 104, foot: 12, wide: 58 } as const;

/** How far out its body goes at a height: broadest low down, and all in one line to its tip. */
function slim(z: number): number {
  const { r, high, foot } = SHIP;
  const t = (z - foot) / (high - foot);
  if (t < 0.34) return r * (0.7 + 0.3 * Math.sin((t / 0.34) * (Math.PI / 2)));
  return r * Math.max(0, 1 - pow((t - 0.34) / 0.66, 2.1));
}

/** The rocket on its three fins: white and orange, a red nose, a dog at the round window. */
export function ship(): Volume {
  const { high, foot, wide } = SHIP;
  const v = new Volume(wide, wide, high + 6);
  const c = wide / 2;
  v.shape((x, y, z) => {
    const [dx, dy] = [x - c, y - c];
    const d = Math.hypot(dx, dy);
    if (z > high - 5 && d < 1.1) return z > high + 4 ? M.tail : M.steel;
    if (z > high) return 0;
    if (z < foot + 1) {
      // the bell all of it stands over
      const bell = 5 + (foot + 1 - z) * 0.42;
      return z > 4 && d < bell && d > bell - 1.8 ? M.gun : 0;
    }
    const r = slim(z);
    if (d > r) return 0;
    if (d < r - 2.2) return within(z, 30, 31) || within(z, 60, 61) ? M.steelDark : 0;
    if (z > high * 0.82) return M.kerbRed;
    if (z > high * 0.8) return M.steelDark;
    if (within(z, 34, 40)) return M.orange;
    if (within(z, 41.5, 43)) return M.orange;
    if (z < foot + 5) return M.steelDark;
    // round windows to four sides, a dog looking out
    const a = Math.atan2(dy, dx);
    const quarter = Math.abs(((a / (TURN / 4) + 8.5) % 1) - 0.5) * (TURN / 4) * r;
    const pane = Math.hypot(quarter, z - 62);
    if (pane < 5.4) return pane > 3.9 ? M.orange : M.glassHi;
    if (within(z, 76, 77) || within(z, 47, 48)) return M.hullDark;
    return M.hull;
  });
  // its name goes up two sides
  for (const s of [-1, 1])
    write('WOOF', 1, (u, w) => {
      const y = s > 0 ? c + 11 - u + 0 : c - 12 + u;
      const x = s > 0 ? c + 13 : c - 14;
      for (let k = 0; k < 4; k++) {
        const px = Math.round(x - s * k);
        if (!v.get(px, Math.round(y), 23 + w)) continue;
        v.set(px, Math.round(y), 23 + w, M.navy);
        return;
      }
    });
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TURN + TURN / 12;
    const [s, t] = [Math.cos(a), Math.sin(a)];
    v.shape((x, y, z, was) => {
      if (was || z > 46) return was;
      const [dx, dy] = [x - c, y - c];
      const [on, off] = [dx * s + dy * t, Math.abs(dx * t - dy * s)];
      const out = 26.5 - Math.max(0, z - 14) * 0.5;
      const under = z < 14 ? 26.5 - (14 - z) * 0.35 - 7 + z * 0.1 : 0;
      if (off > 1.7 || on < slim(Math.max(z, foot + 1)) - 2 || on > out || on < under) return was;
      return on > out - 2.2 || z < 2 ? M.orangeDark : M.orange;
    });
  }
  return v;
}

/** What stands beside the rocket and holds it: a tower of steel with two arms. */
export function gantry(): Volume {
  const v = new Volume(50, 16, 92);
  const [c, d] = [14, 8];
  for (const [s, t] of [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ] as const) {
    v.box(c + s * 5 - 1, d + t * 5 - 1, 0, c + s * 5 + 1, d + t * 5 + 1, 86, M.kerbRed);
    for (let z = 2; z < 80; z += 14) {
      const [u, w] = s === t ? [-s, t] : [s, -t];
      tube(v, [c + s * 5, d + t * 5, z], [c + u * 5, d + w * 5, z + 13], 0.8, M.white, true);
    }
  }
  for (let z = 14; z < 88; z += 14) v.box(c - 6, d - 6, z, c + 6, d + 6, z + 1, M.steelDark);
  v.box(c - 6, d - 6, 0, c + 6, d + 6, 2, M.stone);
  for (const z of [44, 72]) {
    v.box(c + 5, d - 3, z, 44, d + 3, z + 1, M.steel);
    for (const y of [d - 3, d + 2]) v.box(c + 5, y, z + 4, 44, y + 1, z + 5, M.kerbRed);
    for (let x = c + 6; x < 44; x += 6)
      for (const y of [d - 3, d + 2]) v.box(x, y, z, x + 1, y + 1, z + 5, M.kerbRed);
    v.box(44, d - 4, z - 1, 47, d + 4, z + 6, M.yellow);
  }
  // what its arms weigh is held up by as much behind it
  v.box(1, d - 6, 72, c - 6, d + 6, 83, M.steelDark);
  v.box(0, d - 6, 76, 1, d + 6, 79, M.yellow);
  v.box(c - 1, d - 1, 86, c + 1, d + 1, 92, M.tail);
  return v;
}

/** All of it, by name. */
export const MOON: Readonly<Record<string, () => Volume>> = {
  ...Object.fromEntries(DOMES.map((_, i) => [`dome${i}`, () => dome(i)])),
  tunnel,
  solar,
  ...Object.fromEntries(ROVERS.map((_, i) => [`rover${i}`, () => rover(i)])),
  lander,
  radar,
  'crate-moon': box,
  ...Object.fromEntries([0, 1, 2, 3].map((i) => [`moonrock${i}`, () => moonrock(i)])),
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [`crag${i}`, () => crag(i)])),
  ship,
  gantry,
};
