import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { dog, DOG_AT, type DogLook } from './dog';
import { curve, dice, within, type Vehicle } from './kit';

/**
 * The mech, eighty blocks high on two legs: feet like shovels, shins like shields, a cockpit
 * slung low between two shoulders, a cannon for one arm and three turning barrels for the other,
 * and a box of rockets on its back.
 */

/** Plates over a surface: seams where they meet, a bolt here and there, scratches to the metal. */
function plated(v: Volume, seed: number, w = 7): void {
  v.paint((x, y, z, was) => {
    if (was !== M.plate && was !== M.red) return was;
    const jog = Math.floor(z / w) % 2 ? w / 2 : 0;
    const sx = (x + jog + 70) % w;
    const sy = (y + jog + 70) % w;
    const sz = z % w;
    if (sz < 1) return M.plateDark;
    if (sx < 1 && sy < 1) return M.plateDark;
    const n = dice(x + seed, y, z);
    if (was === M.red) return n > 0.97 ? M.steel : was;
    return n > 0.985 ? M.steel : n < 0.05 ? M.plateDark : was;
  });
}

/** A box with its edges cut off. */
function hewn(
  v: Volume,
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  cut: number,
  m: number,
): void {
  const c = [0, 1, 2].map((i) => (a[i]! + b[i]!) / 2);
  const r = [0, 1, 2].map((i) => (b[i]! - a[i]!) / 2);
  v.shape((x, y, z, was) => {
    const d = [Math.abs(x - c[0]!), Math.abs(y - c[1]!), Math.abs(z - c[2]!)].map(
      (e, i) => e - r[i]!,
    ) as [number, number, number];
    if (d[0] > 0 || d[1] > 0 || d[2] > 0) return was;
    if (d[0] + d[1] > -cut || d[1] + d[2] > -cut || d[0] + d[2] > -cut) return was;
    return m;
  });
}

function foot(): Volume {
  const v = new Volume(26, 16, 9);
  const top = curve([
    [0, 4],
    [5, 7],
    [12, 8],
    [25, 3],
  ]);
  v.shape((x, y, z) => {
    const a = Math.abs(y - 8);
    if (z > top(x) || a > 7.6 - Math.max(0, z - 2) * 0.35) return 0;
    // three toes in front, two behind, each with a steel tip
    if (x > 15 && (within(a, 2.4, 3.6) || (x > 24 && a > 5.4))) return 0;
    if (x < 4 && a < 2) return 0;
    if (z < 2) return M.gun;
    if (x > 22 || x < 1.5) return M.steelDark;
    return z > top(x) - 1.2 && within(x, 8, 15) ? M.red : M.plate;
  });
  plated(v, 11, 6);
  v.rod(1, 2, 14, 7, 11, 3, M.gun);
  return v;
}

function shin(): Volume {
  const v = new Volume(18, 15, 30);
  const front = curve([
    [0, 11],
    [8, 13.5],
    [22, 15.5],
    [29, 13],
  ]);
  const back = curve([
    [0, 6],
    [10, 4],
    [20, 1.5],
    [29, 5],
  ]);
  v.shape((x, y, z) => {
    const a = Math.abs(y - 7.5);
    const h = 4.2 + Math.min(z, 18) * 0.17 - Math.max(0, z - 24) * 0.4;
    if (z < 3) return Math.hypot(x - 9, z - 2) < 3 && a < 5 ? M.gun : 0;
    if (x < back(z) || x > front(z) || a > h) return 0;
    // the shield in front stands proud of the works behind it
    if (x > front(z) - 3.4) return a > h - 1.2 && x > front(z) - 1.2 ? 0 : M.plate;
    if (a > h - 1.4) return x > 6 ? M.plate : M.plateDark;
    return M.gun;
  });
  v.paint((x, y, z, was) =>
    was === M.plate && x > front(z) - 1.8 && within(z, 12, 23) && Math.abs(y - 7.5) < 2.4
      ? M.red
      : was,
  );
  plated(v, 23, 8);
  // rams down the back of it
  for (const y of [3, 11]) {
    v.box(1, y, 6, 3, y + 2, 20, M.chrome);
    v.box(0, y - 1, 14, 4, y + 3, 24, M.steelDark);
  }
  // the knee
  v.rod(1, 1, 14, 27, 8.5, 3.6, M.steelDark);
  v.rod(1, 0, 15, 27, 8.5, 2, M.steel);
  return v;
}

function thigh(): Volume {
  const v = new Volume(14, 13, 28);
  hewn(v, [1, 1.5, 4], [13, 11.5, 24], 2, M.plate);
  v.shape((x, y, z, was) => {
    if (was && x < 4) return M.gun;
    if (was && within(z, 10, 18) && (y < 3 || y > 10) && within(x, 5, 11)) return M.red;
    return was;
  });
  plated(v, 31, 7);
  v.rod(1, 0, 13, 24, 7, 4, M.gun);
  v.rod(1, 0, 13, 24, 7, 2, M.steel);
  v.rod(1, 1, 12, 3, 7, 3.4, M.gun);
  v.box(0, 5, 5, 2, 8, 18, M.chrome);
  return v;
}

function hips(): Volume {
  const v = new Volume(18, 40, 14);
  const mid = 20;
  hewn(v, [2, 11, 2], [16, 29, 11], 3, M.plateDark);
  v.rod(1, 2, 38, 6, 9, 3, M.gun);
  v.pair(4, 9, 3, 14, 12, 10, M.plate);
  v.box(15, mid - 4, 1, 17, mid + 4, 9, M.red);
  v.box(16, mid - 1, 3, 18, mid + 1, 6, M.steel);
  v.rod(2, 10, 14, 9, mid, 6, M.gun);
  plated(v, 5, 6);
  return v;
}

function torso(): Volume {
  const v = new Volume(40, 46, 34);
  const mid = 23;
  // the trunk: deep at the chest, narrow at the waist
  const front = curve([
    [0, 27],
    [6, 32],
    [14, 35],
    [20, 33],
    [26, 26],
  ]);
  const back = curve([
    [0, 12],
    [6, 8],
    [22, 6],
    [26, 9],
  ]);
  const half = curve([
    [0, 8],
    [6, 12],
    [16, 14],
    [22, 13],
    [26, 9],
  ]);
  v.shape(
    (x, y, z) => {
      const a = Math.abs(y - mid);
      if (z > 26 || x < back(z) || x > front(z)) return 0;
      const h = half(z) - Math.max(0, x - 26) * 0.6 - Math.max(0, 10 - x) * 0.5;
      return a > h ? 0 : M.plate;
    },
    [6, 9, 0, 35, 37, 26],
  );
  plated(v, 9, 8);
  // the cockpit: a wide pane in a red brow, with a lamp under each side
  v.paint((x, y, z, was) => {
    const a = Math.abs(y - mid);
    if (x > front(z) - 3.5 && within(z, 13, 21) && a < 6.6) {
      if (within(a, 2.2, 3)) return M.plateDark;
      return (y - mid + z) % 9 < 2.4 && a < 6 ? M.glassHi : M.glass;
    }
    if (x > 20 && within(z, 21, 24) && a < 9) return M.red;
    if (x > front(z) - 2 && within(z, 6, 11) && a < 7) return Math.floor(z) % 2 ? M.seam : M.gun;
    if (x > front(z) - 3 && within(z, 8, 11) && within(a, 8, 11)) return M.lamp;
    return was;
  });
  // shoulders: big plates over the joints, striped red
  for (const s of [-1, 1]) {
    const y = mid + s * 16.5;
    v.rod(1, Math.min(y - 5, y + 5), Math.max(y - 5, y + 5), 17, 18, 5, M.gun);
    v.shape(
      (x, py, z, was) => {
        const a = (py - y) * s;
        if (!within(a, -4, 6.5) || !within(x, 9, 28) || !within(z, 15, 27)) return was;
        const over = Math.hypot((x - 18.5) / 1.1, z - 16);
        if (over > 9.4 || over < 6.8) return was;
        if (a > 5.4 && over < 8) return was;
        return a > 3 ? M.red : M.plate;
      },
      [9, 0, 15, 28, 46, 25],
    );
  }
  // the engine on its back: two pipes, a grille
  v.box(2, mid - 9, 6, 8, mid + 9, 20, M.plateDark);
  v.paint((x, y, z, was) =>
    x < 3 && was && within(z, 8, 18) ? (Math.floor(z) % 2 ? M.seam : M.gun) : was,
  );
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - mid);
      const d = Math.hypot(x - 5, a - 7);
      if (within(z, 18, 29) && d < 2.6)
        return d < 1.5 && z > 27 ? M.seam : z > 25 ? M.rust : M.steelDark;
      return was;
    },
    [2, 13, 18, 8, 33, 29],
  );
  // the pilot looks out on top, between a headrest and a low screen
  v.shape(
    (x, y, z, was) => {
      const d = Math.hypot((x - 19) * 0.9, y - mid);
      if (z < 21) return was;
      if (d < 5.4) return 0;
      return z < 27 && d < 7 && z > 24 ? (was ? M.red : 0) : was;
    },
    [11, 16, 21, 27, 30, 26],
  );
  v.box(10, mid - 5, 25, 13, mid + 5, 32, M.plateDark);
  v.box(12, mid - 4, 27, 13, mid + 4, 31, M.leather);
  v.box(25, mid - 5, 25, 26, mid + 5, 28, M.glassHi);
  v.box(10, mid + 6, 25, 11, mid + 7, 34, M.seam);
  return v;
}

/** The box of rockets that sits on the left shoulder. */
function rockets(): Volume {
  const v = new Volume(18, 14, 12);
  hewn(v, [0, 0, 1], [17, 14, 12], 1, M.plate);
  plated(v, 77, 6);
  v.shape((x, y, z, was) => {
    if (x < 15 || !was) return was;
    const cy = (y - 1) % 4;
    const cz = (z - 2) % 4.6;
    if (!within(y, 1, 13) || !within(z, 2, 11.2)) return M.red;
    const d = Math.hypot(cy - 2, cz - 2.3);
    return d < 1.1 ? (x > 16 ? 0 : M.red) : d < 1.8 ? M.seam : M.plateDark;
  });
  // a lid with two handles, a stripe of warning
  v.paint((x, y, z, was) => {
    if (z < 11 || !was) return was;
    if (within(x, 10, 13)) return Math.floor(x + y) % 4 < 2 ? M.yellow : M.black;
    if (within(x, 3, 8) && within(y, 3, 11))
      return x < 4 || x > 7 || y < 4 || y > 10 ? M.plateDark : was;
    return was;
  });
  v.box(5, 5, 0, 12, 9, 1, M.gun);
  return v;
}

/** The right arm: one big gun. */
function cannon(): Volume {
  const v = new Volume(44, 14, 16);
  hewn(v, [2, 2, 2], [22, 12, 13], 2, M.plate);
  v.paint((x, y, z, was) => (within(x, 9, 14) && z > 5 ? M.red : was));
  plated(v, 51, 7);
  v.rod(1, 0, 14, 11, 8, 4, M.gun);
  v.rod(1, 0, 14, 11, 8, 2, M.steel);
  v.rod(0, 20, 26, 7, 7, 4, M.plateDark);
  v.rod(0, 26, 42, 7, 7, 2.7, M.steelDark);
  v.rod(0, 36, 44, 7, 7, 3.6, M.gun);
  v.rod(0, 42, 44, 7, 7, 2, M.seam);
  v.shape((x, y, z, was) =>
    within(x, 38, 42) && was && Math.floor(x) % 2 && Math.hypot(y - 7, z - 7) > 2.7 ? M.seam : was,
  );
  v.box(4, 4, 12, 16, 10, 14, M.gun);
  return v;
}

/** The left arm: three barrels that turn. */
function gatling(): Volume {
  const v = new Volume(42, 14, 16);
  hewn(v, [2, 2, 2], [20, 12, 13], 2, M.plate);
  v.paint((x, y, z, was) => (within(x, 4, 7) && z > 5 ? M.red : was));
  plated(v, 63, 7);
  v.rod(1, 0, 14, 11, 8, 4, M.gun);
  v.rod(1, 0, 14, 11, 8, 2, M.steel);
  v.rod(0, 19, 24, 7, 7, 4.4, M.steelDark);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    v.rod(0, 24, 42, 7 + Math.cos(a) * 2.7, 7 + Math.sin(a) * 2.7, 1.1, M.steel);
  }
  v.rod(0, 24, 40, 7, 7, 1.2, M.seam);
  v.rod(0, 32, 34, 7, 7, 4.2, M.gun);
  v.rod(0, 38, 40, 7, 7, 4.2, M.gun);
  v.box(5, 3, 0, 15, 11, 3, M.olive);
  v.box(8, 10, 3, 13, 13, 7, M.brass);
  return v;
}

const PILOT: DogLook = {
  fur: M.white,
  mask: M.white,
  ears: M.black,
  scarf: M.yellow,
  helmet: M.red,
};

export function mech(): Vehicle {
  const f = foot();
  const s = shin();
  const t = thigh();
  const leg = (side: 'r' | 'l'): Vehicle['parts'] => {
    const y = side === 'r' ? -14.5 : 14.5;
    return [
      { name: `thigh-${side}`, vol: t, pivot: [7, 6.5, 24], at: [0, y, 3], on: 'hips' },
      { name: `shin-${side}`, vol: s, pivot: [8.5, 7.5, 27], at: [0, 0, -21], on: `thigh-${side}` },
      { name: `foot-${side}`, vol: f, pivot: [10, 8, 7], at: [0.5, 0, -25], on: `shin-${side}` },
    ];
  };
  return {
    name: 'mech',
    size: [44, 60, 90],
    parts: [
      { name: 'hips', vol: hips(), pivot: [9, 20, 6], at: [0, 0, 55] },
      ...leg('r'),
      ...leg('l'),
      { name: 'torso', vol: torso(), pivot: [18, 23, 0], at: [0, 0, 8], on: 'hips' },
      { name: 'dog', vol: dog(PILOT), pivot: DOG_AT, at: [1, 0, 20.5], on: 'torso' },
      { name: 'arm-r', vol: cannon(), pivot: [11, 14, 8], at: [-1, -23, 16], on: 'torso' },
      { name: 'arm-l', vol: gatling(), pivot: [11, 0, 8], at: [-1, 23, 16], on: 'torso' },
      { name: 'rockets', vol: rockets(), pivot: [8, 7, 0], at: [-6, 16, 26.5], on: 'torso' },
    ],
  };
}
