import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { cloud, dice, within } from './kit';

/** What grows and lies about: every one built from a number, so no two trees need be the same. */

const LEAVES = [M.leafDark, M.leaf, M.leafLight] as const;
const PINES = [M.pineDark, M.pine, M.pineLight] as const;

/** Clumps of leaves: cubes of `c` blocks, where `f` says how thick they are (more than 0: there). */
function clumps(
  v: Volume,
  c: number,
  seed: number,
  tones: readonly number[],
  f: (x: number, y: number, z: number) => number,
): void {
  v.shape((x, y, z, was) => {
    if (was) return was;
    const ix = Math.floor(x / c);
    const iy = Math.floor(y / c);
    const iz = Math.floor(z / c);
    const n = dice(ix + seed, iy, iz);
    const thick = f((ix + 0.5) * c, (iy + 0.5) * c, (iz + 0.5) * c);
    if (thick + (n - 0.5) * 0.55 < 0) return 0;
    // light where the sun gets at it, dark low down and further in
    const tone = dice(ix, iy + seed, iz) * 0.9 + (iz * c) / v.sz + (thick < 0.2 ? 0.25 : -0.1);
    return tones[tone < 0.62 ? 0 : tone < 1.2 ? 1 : 2]!;
  });
}

/** A broad tree: a trunk that splits, and a crown of a few round heaps of leaves. */
export function tree(seed: number, size = 1): Volume {
  const wide = Math.round(54 * size);
  const high = Math.round(80 * size);
  const v = new Volume(wide, wide, high);
  const c = wide / 2;
  const low = high * 0.34;
  v.shape((x, y, z) => {
    if (z > high * 0.62) return 0;
    const flare = z < 5 ? (5 - z) * 0.5 : 0;
    const r = 3.6 * size + flare;
    const a = Math.max(Math.abs(x - c), Math.abs(y - c));
    if (a < r) return dice(x / 2, y / 2, z / 5 + seed) > 0.55 ? M.bark : M.barkDark;
    // boughs, going out as they go up
    if (z > low - 6) {
      const out = (z - low + 6) * 0.9;
      const q = seed % 2 ? [x - c, y - c] : [(x - c + y - c) * 0.7, (y - x) * 0.7];
      if (Math.abs(Math.abs(q[0]!) - out) < 2 && Math.abs(q[1]!) < 1.8) return M.barkDark;
    }
    return 0;
  });
  const heaps = Array.from({ length: 7 }, (_, i) => {
    const a = i * 2.4 + dice(seed, i) * 1.3;
    const out = i === 0 ? 0 : wide * (0.16 + 0.1 * dice(seed, i, 3));
    return {
      x: c + Math.cos(a) * out,
      y: c + Math.sin(a) * out,
      z: i === 0 ? high * 0.78 : low + high * (0.1 + 0.42 * dice(seed, i, 5)),
      r: wide * (i === 0 ? 0.3 : 0.21 + 0.09 * dice(seed, i, 7)),
    };
  });
  clumps(v, 3, seed, LEAVES, (x, y, z) => {
    let t = -1;
    for (const h of heaps)
      t = Math.max(t, 1 - Math.hypot(x - h.x, y - h.y, (z - h.z) * 1.15) / h.r);
    return t * 1.6;
  });
  return v;
}

/** A pine: skirts of needles, each a little narrower than the one below. */
export function pine(seed: number, size = 1): Volume {
  const wide = Math.round(38 * size);
  const high = Math.round(92 * size);
  const v = new Volume(wide, wide, high);
  const c = wide / 2;
  v.shape((x, y, z) => {
    if (z > high - 6 || Math.max(Math.abs(x - c), Math.abs(y - c)) > 2.6 * size) return 0;
    return dice(x / 2, y / 2, z / 5 + seed) > 0.5 ? M.bark : M.barkDark;
  });
  const skirt = high * 0.17;
  clumps(v, 2, seed, PINES, (x, y, z) => {
    if (z < high * 0.14) return -1;
    const up = (z - high * 0.14) / (high * 0.86);
    const step = ((z - high * 0.14) % skirt) / skirt;
    const r = (1 - up) * wide * 0.5 * (1.12 - 0.42 * step) + 1;
    return (r - Math.hypot(x - c, y - c)) / 5;
  });
  return v;
}

export function bush(seed: number): Volume {
  const wide = 20 + (seed % 3) * 5;
  const v = new Volume(wide, wide, 18);
  const c = wide / 2;
  clumps(v, 2, seed, LEAVES, (x, y, z) => {
    let t = -1;
    for (let i = 0; i < 4; i++) {
      const hx = c + (dice(seed, i) - 0.5) * wide * 0.5;
      const hy = c + (dice(seed, i, 2) - 0.5) * wide * 0.5;
      const r = wide * (0.22 + 0.13 * dice(seed, i, 4));
      t = Math.max(t, 1 - Math.hypot(x - hx, y - hy, (z - 4) * 0.85) / r);
    }
    return t * 1.3;
  });
  if (seed % 3 === 0)
    v.paint((x, y, z, was) =>
      dice(x / 2, y / 2, Math.floor(z / 2) + seed) > 0.94 && z > 7
        ? [M.petalRed, M.petalWhite, M.petalYellow][seed % 2 ? 1 : 0]!
        : was,
    );
  return v;
}

/** A tuft of long grass, some with flowers standing out of it. */
export function tuft(seed: number): Volume {
  const v = new Volume(9, 9, 9);
  const flower = [M.petalWhite, M.petalYellow, M.petalRed, 0][seed % 4]!;
  for (let i = 0; i < 15; i++) {
    const x = Math.floor(dice(seed, i) * 9);
    const y = Math.floor(dice(seed, i, 1) * 9);
    const mid = Math.hypot(x - 4, y - 4);
    const h = Math.max(1, Math.round(6.5 - mid * 0.9 + dice(seed, i, 2) * 2));
    const tone = [M.grassLight, M.leafLight, M.grass][i % 3]!;
    v.box(x, y, 0, x + 1, y + 1, h, tone);
    if (flower && i % 4 === 0) v.set(x, y, h, flower);
  }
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
