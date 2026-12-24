import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { cloud, dice, within } from './kit';

/**
 * What grows and lies about: every one built from a number, so no two trees need be the same. What
 * grows is made of bigger blocks than the rest, so that a leaf is something one sees fly.
 */
export const GROWN = { tree: 3, pine: 2, bush: 2, stump: 3 } as const;

const LEAVES = [M.leafDark, M.leaf, M.leafLight] as const;
/** Young leaves, and those of a tree in bloom. */
const YOUNG = [M.leaf, M.leafLight, M.leafPale] as const;
const BLOOM = [M.leaf, M.blossom, M.petalWhite] as const;
const PINES = [M.pineDark, M.pine, M.pineLight] as const;

/** A clump of leaves: its middle, how far it reaches to the sides and up, and how light it is. */
interface Clump {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
  readonly h: number;
  readonly tone: number;
}

/**
 * Leaves in clumps, each a heap of blocks with its edges cut off and a few of them standing out:
 * light on top, dark underneath, and darkest in the gaps between one and the next, where one looks
 * at what lies behind (`core`, more than 0: there).
 */
function clumps(
  v: Volume,
  seed: number,
  tones: readonly number[],
  all: readonly Clump[],
  core: (x: number, y: number, z: number) => number,
): void {
  v.shape((x, y, z, was) => {
    if (was) return was;
    const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
    let best = 0;
    let next = 0;
    let of: Clump | null = null;
    for (const c of all) {
      const a = Math.abs(x - c.x) / c.r;
      const b = Math.abs(y - c.y) / c.r;
      const u = Math.abs(z - c.z) / c.h;
      // a box with its edges cut off, and its corners more so
      const t = 1 - Math.max(a, b, u, (a + b) * 0.7, (a + u) * 0.68, (b + u) * 0.68);
      if (t > best) [next, best, of] = [best, t, c];
      else if (t > next) next = t;
    }
    const n = dice(ix + seed, iy, iz);
    if (of && best > 0) {
      // where two of them meet there is a gap
      if (next > 0 && best - next < 0.17 && best < 0.5) return core(x, y, z) > 0 ? tones[0]! : 0;
      const up = (z - of.z) / of.h;
      const t = of.tone + up * 0.5 + n * 0.9;
      return tones[t < 0.36 ? 0 : t < 1.02 ? 1 : 2]!;
    }
    return core(x, y, z) > 0 ? tones[0]! : 0;
  });
  // some leaves stand out by themselves
  const { sx, sy, sz } = v;
  const loose: [number, number][] = [];
  for (let z = 1; z < sz; z++)
    for (let y = 1; y < sy - 1; y++)
      for (let x = 1; x < sx - 1; x++) {
        const i = x + sx * (y + sy * z);
        if (v.cells[i] || dice(x, y + seed, z) > 0.085) continue;
        const on = v.cells[i - sx * sy]! || v.cells[i + sx]! || v.cells[i - 1]! || v.cells[i + 1]!;
        if (on && tones.includes(on)) loose.push([i, on]);
      }
  for (const [i, m] of loose) v.cells[i] = m;
}

/** How many broad trees there are: the first few are green, two are young ones, the last blooms. */
export const TREES = { green: 4, young: 2, all: 7 } as const;

/** A broad tree: a trunk that splits, and a crown of a few round heaps of leaves. */
export function tree(i: number): Volume {
  const { green, young } = TREES;
  if (i < green) return broad(i + 1, 0.8 + i * 0.12, LEAVES);
  if (i < green + young) return broad(i + 2, 0.72 + (i - green) * 0.16, YOUNG);
  return broad(i + 5, 0.74, BLOOM);
}

function broad(seed: number, size: number, tones: readonly number[]): Volume {
  const wide = Math.round(18 * size);
  const high = Math.round(27 * size);
  const v = new Volume(wide, wide, high);
  const c = wide / 2;
  const low = high * 0.34;
  v.shape((x, y, z) => {
    if (z > high * 0.62) return 0;
    const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
    const a = Math.max(Math.abs(x - c), Math.abs(y - c));
    const root = iz === 0 && a < 2.6 && dice(ix, iy, seed) > 0.5;
    if (a < 1.5 || root) return dice(ix, iy, iz + seed) > 0.5 ? M.bark : M.barkDark;
    // boughs, going out as they go up
    if (z > low - 2) {
      const out = (z - low + 2) * 0.9;
      if (out > wide * 0.34) return 0;
      const q = seed % 2 ? [x - c, y - c] : [(x - c + y - c) * 0.7, (y - x) * 0.7];
      if (Math.abs(Math.abs(q[0]!) - out) < 0.75 && Math.abs(q[1]!) < 0.75) return M.barkDark;
    }
    return 0;
  });
  // one clump on top, some round its shoulders, some hanging lower down
  const all: Clump[] = [];
  const ring = (n: number, out: number, z: number, r: number, turn: number): void => {
    for (let i = 0; i < n; i++) {
      const a = ((i + turn) / n) * Math.PI * 2 + (dice(seed, i, n) - 0.5) * 0.7;
      const big = r * (0.86 + 0.3 * dice(seed, i, n + 3));
      all.push({
        x: c + Math.cos(a) * out * wide,
        y: c + Math.sin(a) * out * wide,
        z: (z + (dice(seed, i, n + 5) - 0.5) * 0.1) * high,
        r: big * wide,
        h: big * wide * 0.82,
        tone: dice(seed, i, n + 7) * 0.3,
      });
    }
  };
  const turn = dice(seed, 40);
  ring(6, 0.33, 0.52, 0.165, turn);
  ring(5, 0.23, 0.72, 0.165, turn + 0.4);
  ring(3, 0.11, 0.86, 0.14, turn);
  clumps(v, seed, tones, all, (x, y, z) => {
    const a = (x - c) / (wide * 0.31);
    const b = (y - c) / (wide * 0.31);
    const u = (z - high * 0.64) / (high * 0.21);
    return 1 - (a * a + b * b + u * u);
  });
  return v;
}

/** A pine: skirts of needles, each a little narrower than the one below, ragged at the hem. */
export function pine(seed: number, size = 1): Volume {
  const wide = Math.round(17 * size);
  const high = Math.round(46 * size);
  const v = new Volume(wide, wide, high);
  const c = wide / 2;
  const foot = Math.round(high * 0.13);
  const skirts = 5;
  const step = (high - foot) / (skirts + 0.35);
  v.shape((x, y, z) => {
    const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
    const dx = Math.abs(x - c);
    const dy = Math.abs(y - c);
    if (iz >= foot) {
      const k = Math.floor((iz - foot) / step);
      const up = (iz - foot - k * step) / step;
      // each skirt goes in further than where the next one begins, which hangs over it
      const out = (wide * 0.5) / (skirts + 0.2);
      const r = (skirts + 0.2 - k) * out - (Math.floor(up * 3) / 3) * (out + 2);
      // boughs to eight sides, and to the eight between them on the next skirt
      const far = Math.max(dx, dy, (dx + dy) * (k % 2 ? 0.8 : 0.66));
      const hem = up * step < 1.01;
      if (far < Math.max(r, 0.9)) {
        // the hem is ragged: a bough, a gap, a bough
        if (hem && far > r - 1.1 && dice(ix, iy, k + seed) > 0.6) return 0;
        const t = dice(ix, iy + seed, iz) * 0.8 + (up > 0.66 ? -0.25 : far > r - 1.6 ? 0.4 : 0.1);
        return PINES[t < 0.36 ? 0 : t < 0.92 ? 1 : 2]!;
      }
    }
    if (iz > high * 0.6 || Math.max(dx, dy) > 1.5) return 0;
    return dice(ix, iy, Math.floor(z / 2) + seed) > 0.5 ? M.bark : M.barkDark;
  });
  return v;
}

export function bush(seed: number): Volume {
  const wide = 10 + Math.round((seed % 3) * 2.5);
  const v = new Volume(wide, wide, 9);
  const c = wide / 2;
  const all = Array.from({ length: 4 }, (_, i): Clump => {
    const a = i * 1.7 + dice(seed, i) * 1.2;
    const r = wide * (0.2 + 0.09 * dice(seed, i, 4)) + (i ? 0 : 0.6);
    return {
      x: c + (i ? Math.cos(a) * wide * 0.24 : 0),
      y: c + (i ? Math.sin(a) * wide * 0.24 : 0),
      z: i ? 1.5 + 1.6 * dice(seed, i, 2) : 3.2,
      r,
      h: r * (i ? 1.05 : 1.2),
      tone: dice(seed, i, 6) * 0.35,
    };
  });
  clumps(v, seed, LEAVES, all, (x, y, z) =>
    z < 4 ? 1 - Math.hypot(x - c, y - c) / (wide * 0.3) : 0,
  );
  if (seed % 3 === 0)
    v.paint((x, y, z, was) =>
      dice(Math.floor(x), Math.floor(y), Math.floor(z) + seed) > 0.94 && z > 3.5
        ? [M.petalRed, M.petalWhite, M.petalYellow][seed % 2 ? 1 : 0]!
        : was,
    );
  return v;
}

/** Reeds: stalks close together in the shallows, some with a brown head on them. */
export function reeds(seed: number): Volume {
  const [wide, high] = [18, 26];
  const v = new Volume(wide, wide, high);
  const c = wide / 2;
  for (let i = 0; i < 34; i++) {
    const a = dice(seed, i) * Math.PI * 2;
    const far = Math.sqrt(dice(seed, i, 1));
    const x = Math.floor(c + Math.cos(a) * far * (c - 2));
    const y = Math.floor(c + Math.sin(a) * far * (c - 2));
    const top = Math.round(high * (0.94 - far * 0.4) * (0.66 + 0.34 * dice(seed, i, 2)));
    const thick = i % 3 ? 1 : 2;
    v.box(x, y, 0, x + thick, y + 1, Math.round(top * 0.3), M.leafDark);
    v.box(x, y, Math.round(top * 0.3), x + thick, y + 1, Math.round(top * 0.72), M.leaf);
    v.box(x, y, Math.round(top * 0.72), x + 1, y + 1, top, i % 2 ? M.leafLight : M.leafPale);
    if (i % 5 === 0) v.box(x, y, top - 7, x + 2, y + 2, top - 1, M.bark);
  }
  return v;
}

/** A few leaves of a water lily, round with a slit in them, and a flower on some. */
export function lily(seed: number): Volume {
  const wide = 30;
  const v = new Volume(wide, wide, 5);
  const pads = Array.from({ length: 5 }, (_, i) => ({
    x: 7 + (i % 2) * 14 + dice(seed, i) * 4 - (i > 3 ? 8 : 0),
    y: 6 + Math.floor(i / 2) * 11 + dice(seed, i, 1) * 3 - 3,
    r: 3.6 + dice(seed, i, 2) * 2.6,
    slit: dice(seed, i, 3) * Math.PI * 2,
  }));
  v.shape(
    (x, y) => {
      for (const p of pads) {
        const [dx, dy] = [x - p.x, y - p.y];
        const far = Math.hypot(dx, dy);
        if (far > p.r) continue;
        const [c, s] = [Math.cos(p.slit), Math.sin(p.slit)];
        if (dx * c + dy * s > 0 && Math.abs(dy * c - dx * s) < 0.7) continue;
        return far > p.r - 1.1 ? M.leafPale : dice(x, y, seed) > 0.75 ? M.leafLight : M.leaf;
      }
      return 0;
    },
    [0, 0, 0, wide, wide, 1],
  );
  if (seed % 3 === 1) return v;
  const [m, p] = [seed % 2 ? M.white : M.pink, pads[seed % 5]!];
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(x - Math.floor(p.x) - 0.5);
      const b = Math.abs(y - Math.floor(p.y) - 0.5);
      if (z > 3) return Math.max(a, b) < 0.6 ? M.yellow : 0;
      return z > 1 && a + b < (z > 2 ? 2.6 : 3.6) ? m : was;
    },
    [0, 0, 1, wide, wide, 4],
  );
  return v;
}

/** A rock: a heap of hewn lumps, moss on top of some of it. */
export function rock(seed: number, wide = 26, high = 18): Volume {
  const v = new Volume(wide, wide, high);
  const c = wide / 2;
  const step = 4;
  v.shape((x, y, z) => {
    const ix = Math.floor(x / step);
    const iy = Math.floor(y / step);
    const out = Math.hypot((ix + 0.5) * step - c, (iy + 0.5) * step - c) / c;
    const top = high * (1.12 - out * out * 1.1) * (0.6 + 0.5 * dice(ix, iy, seed));
    if (z > Math.floor(top / 2) * 2) return 0;
    if (z > top - 3 && cloud(x / 6, y / 6, seed) > 0.58) return M.moss;
    const n = dice(x / 3, y / 3, z / 2 + seed);
    return n > 0.72 ? M.stoneDark : n < 0.14 ? M.stoneLight : M.stone;
  });
  return v;
}

/** An old wall fallen in: hewn stones in courses, gaps where the top ones are gone. */
export function ruin(seed: number, long = 60): Volume {
  const v = new Volume(long, 12, 26);
  v.shape((x, y, z) => {
    if (!within(y, 1, 11)) return 0;
    const row = Math.floor(z / 5);
    const col = Math.floor((x + (row % 2) * 5) / 10);
    const top = 26 * (0.35 + 0.65 * cloud(x / 15, seed));
    if ((row + 1) * 5 > top) return 0;
    const joint = z % 5 < 1 || (x + (row % 2) * 5) % 10 < 1;
    if (joint) return within(y, 2, 10) ? M.stoneDark : 0;
    const n = dice(col, row, seed);
    return n > 0.7 ? M.stoneDark : n < 0.25 ? M.stoneLight : M.stone;
  });
  return v;
}
