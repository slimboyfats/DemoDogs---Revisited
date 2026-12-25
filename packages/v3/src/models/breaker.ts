import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import { Volume } from '../engine/volume';
import { curve, dice, tube, within } from './kit';

/**
 * The ship that lies in the ice of the lake: an icebreaker with the grin of a wolf, short, broad and
 * strong. The roof of its bridge is flat and has a paw on it: that is where whoever takes it stands.
 */

/** How big its blocks are. */
export const TIMBER = 3;
/** How long, broad and high it is, and how many blocks of it are under the ice. */
export const BREAKER = { long: 130, wide: 48, high: 50, under: 4 } as const;
const C = BREAKER.wide / 2;
/** Where its bridge is, how broad that is, and how high its roof. */
const BRIDGE = { from: 24, to: 62, half: 14, roof: 35 } as const;
/** The middle of that roof, from the middle of the ship: how far back, and how high over the ice. */
export const HELM = {
  back: (BREAKER.long / 2 - (BRIDGE.from + BRIDGE.to) / 2) * TIMBER,
  high: (BRIDGE.roof - BREAKER.under) * TIMBER,
} as const;
/** Its chimneys: where, from the middle of the ship, and how high. */
export const CHIMNEYS = {
  back: (BREAKER.long / 2 - 20) * TIMBER,
  aside: 14 * TIMBER,
  high: (43 - BREAKER.under) * TIMBER,
} as const;
/** How far its bow is before its middle, and half of how broad it is. */
export const HULL = { bow: 58 * TIMBER, half: 20.5 * TIMBER } as const;

/** Half as broad as it is at a place along it, where its rail is; and how high that is. */
const BEAM = curve([
  [2, 15],
  [6, 18.5],
  [14, 20.5],
  [84, 20.5],
  [100, 19],
  [112, 15.4],
  [120, 10.6],
  [125, 6],
  [128, 2.2],
]);
const RAIL = curve([
  [2, 20],
  [30, 18],
  [84, 18],
  [112, 23],
  [129, 29],
]);

/** What is painted on its bow, on both sides alike: a mouth full of teeth, and an eye that means it. */
function grins(x: number, z: number): number {
  // the corner of the mouth is up, as it grins
  const lift = Math.max(0, 100 - x) * 0.3;
  const [low, top] = [4.4 + lift, 14 + lift * 0.45];
  if (x > 85 && z > low - 1.2 && z < top + 1.2) {
    if (z < low || z > top) return M.white;
    const at = Math.abs((((x % 5.6) + 5.6) % 5.6) / 5.6 - 0.5) * 2;
    const long = 4.3 * (1 - at);
    return z > top - long || z < low + long * 0.8 ? M.white : M.seam;
  }
  const [u, w] = [x - 104, z - 20];
  const eye = Math.hypot(u, w * 1.15);
  // its brow comes down to the front
  if (Math.abs(u) < 7 && within(w + u * 0.42, 2.1, 4.8)) return M.black;
  if (eye > 4.4 || w + u * 0.42 > 2.1) return 0;
  return Math.hypot(u - 1.3, w) < 1.9 ? M.black : eye > 3.7 ? M.yellow : M.white;
}

function hull(v: Volume): void {
  const { long, wide } = BREAKER;
  v.shape(
    (x, y, z) => {
      const top = RAIL(x);
      if (z > top || !within(x, 2, 129)) return 0;
      // its bow falls back towards the ice, to ride up on that and break it
      const on = x + Math.max(0, (x - 84) / 44) * (1 - z / 27) * 20;
      const out = BEAM(on) * (0.86 + 0.14 * Math.min(1, z / 12));
      const a = Math.abs(y - C);
      if (a > out || on > 128.4) return 0;
      const deck = top - 3;
      if (out - a > 1.7 && x > 3.6) {
        if (z > deck) return 0;
        if (z < deck - 1) return z < 2 ? M.steelDark : 0;
        return Math.floor(y) % 4 === 0 ? M.plankDark : M.plankLight;
      }
      if (z > top - 1.1) return M.yellow;
      // ice hangs from its rail
      if (z > top - 1.1 - dice(x >> 1, y > C ? 1 : 0, 3) * 5 && dice(x >> 1, 7) > 0.55)
        return M.iceWhite;
      const face = x > 84 && grins(x, z);
      if (face) return face;
      if (z < 4) return M.redDark;
      if (z < 12) return M.red;
      if (z < 13.6) return M.white;
      return M.navy;
    },
    [0, 0, 0, long, wide, 30],
  );
}

/** Its house in two storeys, the upper one with windows all round. */
function house(v: Volume): void {
  const { from, to, half, roof } = BRIDGE;
  v.shape(
    (x, y, z) => {
      const a = Math.abs(y - C);
      if (z < 24) {
        const end = Math.min(x - 20, to + 2 - x);
        if (end < 0 || a > 15) return 0;
        if (Math.min(end, 15 - a) > 1.5) return z > 22.4 ? M.hullDark : 0;
        // round windows with rims of brass
        const on = 15 - a < 1.5 ? x - 1 : y;
        const far = Math.hypot((((on % 7) + 7) % 7) - 3.5, z - 20);
        return far < 1.3 ? M.glassHi : far < 2.2 ? M.brass : M.hull;
      }
      if (z < roof - 2) {
        // its front leans out over what is before it
        const end = Math.min(x - from - 2, to - 3 + (z - 24) * 0.22 - x);
        if (end < 0 || a > half - 1.5) return 0;
        if (Math.min(end, half - 1.5 - a) > 1.4) return 0;
        const side = half - 1.5 - a < 1.4;
        const on = side ? x : y - C + 40;
        if (within(z, 27, 32)) return Math.floor(on) % 6 === 0 ? M.hull : M.glass;
        return z < 26 ? M.red : M.hull;
      }
      return 0;
    },
    [18, 6, 15, 68, 42, roof - 2],
  );
  // the roof: a deck with a paw on it
  v.shape(
    (x, y, z) => {
      const [u, w] = [x - (from + to) / 2, y - C];
      const edge = Math.min(BRIDGE.to + 2 - x, x - from + 2, half + 1 - Math.abs(w));
      if (edge < 0) return 0;
      if (edge < 2) return Math.floor((x + y) / 3) % 2 ? M.yellow : M.black;
      if (z < roof - 1) return M.steelDark;
      const pad = Math.hypot((u + 4) / 6.4, w / 7.4) < 1;
      let toe = false;
      for (const [q, p] of [
        [6, -7],
        [9.4, -2.5],
        [9.4, 2.5],
        [6, 7],
      ] as const)
        toe ||= Math.hypot((u - q) / 3, (w - p) / 2.1) < 1;
      return pad || toe ? M.white : M.slate;
    },
    [from - 2, 6, roof - 2, to + 4, 42, roof],
  );
}

/** Chimneys, boats, a crane, lights, crates and a flag. */
function gear(v: Volume): void {
  const { from, to, roof } = BRIDGE;
  for (const s of [-1, 1]) {
    const y = C + s * 14;
    v.rod(2, 15, 43, from - 4, y, 4.2, M.red);
    v.rod(2, 33, 37, from - 4, y, 4.2, M.white);
    v.rod(2, 40, 43, from - 4, y, 4.7, M.coal);
    v.rod(2, 41, 43, from - 4, y, 3, M.seam);
    // a boat on each side
    v.shape(
      (x, q, z, was) => {
        const [u, w, h] = [(x - 42) / 10, (q - C - s * 18.5) / 3.4, (z - 26) / 4.6];
        const far = Math.hypot(u, w, h);
        if (far > 1 || h > 0.12) return was;
        return h > -0.12 ? M.white : M.orange;
      },
      [31, 0, 20, 53, BREAKER.wide, 28],
    );
    // a light at each corner of the bridge
    v.box(to, C + s * 10 - 2, roof, to + 3, C + s * 10 + 2, roof + 3, M.steelDark);
    v.box(to + 3, C + s * 10 - 1, roof, to + 4, C + s * 10 + 1, roof + 2, M.lamp);
  }
  // the hatch, and what was caught
  v.box(70, C - 9, 15, 86, C + 9, 18, M.orangeDark);
  v.box(71, C - 8, 18, 85, C + 8, 19, M.steelDark);
  for (const [x, y, n, m] of [
    [72, C - 7, 6, M.woodLight],
    [79, C - 4, 5, M.blue],
    [73, C + 2, 5, M.woodLight],
  ] as const) {
    v.box(x, y, 19, x + n, y + n, 19 + n, m);
    v.box(x, y, 19 + n - 1, x + n, y + n, 19 + n, M.snow);
  }
  // the crane
  v.rod(2, 16, 29, 92, C + 9, 2.4, M.yellow);
  tube(v, [92, C + 9, 28], [112, C + 2, 33], 1.4, M.yellow);
  tube(v, [111, C + 2.4, 32], [111, C + 2.4, 27], 0.7, M.black);
  // the winch at the stern, and a flag
  v.rod(1, C - 6, C + 6, 11, 20, 3.4, M.steel);
  for (const y of [C - 7, C + 6]) v.rod(1, y, y + 1, 11, 20, 4.6, M.yellow);
  v.rod(2, 17, 38, 4, C, 0.9, M.steelDark);
  v.shape(
    (x, y, z, was) => {
      if (Math.floor(y - Math.sin(x * 0.8) * 0.9) !== C) return was;
      const [u, w] = [x + 4, z - 34];
      // a bone on it
      const bone = Math.abs(w) < 0.8 && Math.abs(u - 3) < 3;
      return bone ? M.white : M.kerbRed;
    },
    [0, C - 2, 30, 4, C + 3, 38],
  );
}

/** Snow lies on whatever is flat and has the sky over it. */
function snows(v: Volume): void {
  const { long, wide } = BREAKER;
  for (let y = 0; y < wide; y++)
    for (let x = 0; x < long; x++) {
      const lies = dice(x >> 2, y >> 2, 11) * 0.7 + dice(x, y, 12) * 0.3;
      let z = BREAKER.high - 1;
      while (z > 0 && !v.get(x, y, z)) z--;
      // the roof is swept, and so is whatever is thin
      if (z < 6 || (z >= BRIDGE.roof - 1 && z < 39) || lies < 0.62) continue;
      if (v.get(x, y, z) !== M.yellow || lies > 0.7)
        v.set(x, y, z, lies > 0.8 ? M.snowShade : M.snow);
    }
}

export function icebreaker(): Volume {
  const { long, wide, high } = BREAKER;
  const v = new Volume(long, wide, high);
  hull(v);
  house(v);
  gear(v);
  snows(v);
  return v;
}

/** Slabs of ice that were pushed up all round it, for as long as it lies there. */
export const COLLAR = { long: 146, wide: 64, high: 17 } as const;

export function collar(): Volume {
  const { long, wide, high } = COLLAR;
  const v = new Volume(long, wide, high);
  const [u, w] = [(long - BREAKER.long) / 2, (wide - BREAKER.wide) / 2];
  const n = 46;
  for (let i = 0; i < n; i++) {
    // round it, evenly along its side
    const t = (i / n) * 2;
    const s = t < 1 ? 1 : -1;
    const x = u + 4 + (t % 1) * 116;
    const far = BEAM(Math.min(127, x - u + Math.max(0, (x - u - 84) / 44) * 17)) * 0.88;
    const y = w + C + s * (far + 1);
    const tall = 5 + dice(i, 1) * 10;
    const lean = 0.35 + dice(i, 2) * 0.4;
    const broad = 2.2 + dice(i, 3) * 3;
    const at = (h: number): Vec3 => [x + (dice(i, 4) - 0.5) * h * 0.6, y + s * h * lean * 0.55, h];
    v.shape(
      (px, py, pz, was) => {
        if (was) return was;
        const [ax, ay] = at(pz);
        const thick = 1.5 * (1 - (pz / tall) * 0.5);
        const wide_ = broad * (1 - (pz / tall) * 0.55);
        if (pz > tall || Math.abs(px - ax) > wide_ || Math.abs(py - ay) > thick) return 0;
        if (pz > tall - 1.6) return M.snow;
        return dice(i, 5) > 0.5 ? M.iceLight : M.ice;
      },
      [
        Math.max(0, Math.floor(x - 12)),
        Math.max(0, Math.floor(y - 10)),
        0,
        Math.min(long, Math.ceil(x + 12)),
        Math.min(wide, Math.ceil(y + 10)),
        high,
      ],
    );
  }
  return v;
}

export const FROST_BOUND: Readonly<Record<string, () => Volume>> = {
  icebreaker,
  'breaker-ice': collar,
};
