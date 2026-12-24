import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { dog, DOG_AT, type DogLook } from './dog';
import { launcher, twin } from './guns';
import { dice, figure, tube, wheel, wheels, within, type Vehicle } from './kit';

/**
 * The hauler: the front half of a big lorry, racing without its load. A long square bonnet with a
 * wall of chrome before it, a cab as high as a house, two chimneys, and a bare frame behind.
 */
const L = 80;
const W = 34;
const AXLES = { rear: 13, front: 64, out: 17.4, r: 8.5 } as const;
const CAB = { back: 21, front: 46, roof: 38 } as const;
const HOOD = 25;
const DRIVER = 6;

export interface HaulerPaint {
  readonly paint: number;
  readonly dark: number;
  readonly stripe: number;
  readonly number: number;
  readonly driver: DogLook;
}

function body({ paint, dark, stripe, number }: HaulerPaint): Volume {
  const v = new Volume(L + 4, W + 4, 52);
  const c = v.sy / 2;
  // the frame it is all bolted to
  v.pair(0, 4, 8, 76, 7, 12, M.steelDark);
  v.pair(0, 4, 11, 76, 7, 12, M.gun);
  for (const x of [1, 8, 17]) v.box(x, c - 5, 8, x + 2, c + 5, 11, M.steelDark);
  // the plate a load would turn on, and mudguards over the rear wheels
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      const r = Math.hypot(x - 12, y - c);
      if (within(z, 12, 14) && r < 7.5 && !(a < 1.4 && x < 12)) return z > 13 ? M.steel : M.gun;
      const w = Math.hypot(x - AXLES.rear, z - 8.5);
      if (within(w, 10, 11.4) && z > 11 && within(a, 8, 18)) return a > 17 ? stripe : paint;
      return was;
    },
    [2, 1, 11, 24, 37, 20],
  );

  // the bonnet, straight and square, its edges just taken off
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      if (!within(x, CAB.front, 77) || !within(z, 11, HOOD)) return was;
      const h = 9.5 - Math.max(0, z - (HOOD - 2)) - (x > 76 ? 0.5 : 0);
      return a < h ? paint : was;
    },
    [46, 10, 11, 77, 28, 25],
  );
  // wings over the front wheels, round, with a step behind each
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      const w = Math.hypot(x - AXLES.front, z - 8.5);
      if (within(a, 8, 18) && within(w, 10, 12) && z > 8) return paint;
      if (within(a, 9, 17) && within(x, 44, 54) && within(z, 7, 9)) return M.chrome;
      if (within(a, 9, 16) && within(x, 26, 45) && within(z, 6, 12))
        // the tanks for its fuel, round and bright, with straps
        return Math.hypot((a - 12.5) * 0.9, z - 9) < 3.4
          ? Math.floor(x) % 8
            ? M.chrome
            : M.steelDark
          : was;
      return was;
    },
    [26, 1, 6, 76, 37, 20],
  );

  // the cab: a box with a slanting brow, glass in front and in the doors
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      if (!within(x, CAB.back, CAB.front) || !within(z, 12, CAB.roof)) return was;
      const h = 14.5 - Math.max(0, z - (CAB.roof - 2)) * 1;
      if (a > h || x > CAB.front - Math.max(0, z - 27) * 0.34) return was;
      const front = x > CAB.front - 1.4 - Math.max(0, z - 27) * 0.34;
      if (within(z, 26, 34)) {
        if (front) return a < 12.5 && a > 0.5 ? M.glass : paint;
        if (a > h - 1.2) return within(x, 34, 43) ? M.glass : paint;
        return M.seam;
      }
      return paint;
    },
    [21, 4, 12, 46, 34, 38],
  );
  v.paint((x, y, z, was) => {
    if (was !== M.glass) return was;
    const s = Math.abs(y - c) > 13 ? (x + z) % 9 : (y + z * 0.7 + 40) % 12;
    return within(s, 1, 4) || within(s, 5, 6) ? M.glassHi : was;
  });
  // the hatch over the driver
  v.shape(
    (x, y, z, was) => {
      const d = Math.max(Math.abs(x - 35.5) * 0.9, Math.abs(y - c - DRIVER));
      if (z < 31 || d > 5.4) return was;
      return d < 4.6 ? 0 : was && z > CAB.roof - 1 ? M.black : was;
    },
    [29, 20, 31, 42, 30, 38],
  );
  // a visor over the glass, five amber lamps on the brow
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      return within(x, 43, 47) && within(z, 34, 35) && a < 13 ? M.chrome : was;
    },
    [43, 6, 34, 47, 32, 35],
  );
  for (const a of [-10, -5, 0, 5, 10])
    v.box(
      41,
      Math.round(c + a) - 1,
      CAB.roof - 1,
      43,
      Math.round(c + a) + 1,
      CAB.roof + 1,
      M.amber,
    );

  // stripes down the bonnet and along the cab, seams, handles, its number
  v.paint((x, y, z, was) => {
    if (was !== paint) return was;
    const a = Math.abs(y - c);
    const ix = Math.floor(x);
    if (z > HOOD - 1 && x > CAB.front && within(a, 2, 5)) return stripe;
    if (z > CAB.roof - 1 && within(a, 10, 12) && x < 34) return stripe;
    if (a > 8 && within(z, 19, 22) && x > 20 && (a < 10 || x < CAB.front))
      return z < 20 ? dark : stripe;
    if (a > 13 && (ix === 32 || ix === 44) && within(z, 12, 36)) return M.seam;
    if (a > 13 && within(x, 40, 43) && within(z, 17, 18)) return M.chrome;
    if (a > 8 && within(x, 50, 58) && within(z, 14, 18) && a < 10) return ix % 2 ? M.seam : was;
    return was;
  });
  v.paint((x, y, z, was) => {
    const a = Math.abs(y - c);
    if ((was !== paint && was !== stripe && was !== dark) || a < 13 || x > 32) return was;
    const cx = Math.floor(x) - 26;
    const cz = Math.floor(z) - 29;
    if (Math.abs(cx) > 3 || Math.abs(cz) > 3) return was;
    return figure(number, (y < c ? cx : -cx) + 1, 2 - cz) ? M.black : M.white;
  });

  // two chimneys behind the cab, guards round them, their mouths cut on a slant
  for (const s of [-1, 1]) {
    const y = c + s * 12;
    tube(v, [18.5, y, 10], [18.5, y, 48], 1.9, M.chrome);
    v.shape(
      (x, b, z, was) => {
        const r = Math.hypot(x - 18.5, b - y);
        if (within(z, 16, 34) && r < 3 && r > 1.9) return Math.floor(z) % 3 ? M.steelDark : was;
        if (z > 47 && r < 2) return z > 48 + (x - 18.5) * 0.6 ? 0 : r < 1 ? M.seam : was;
        return was;
      },
      [16, 4, 16, 21, 34, 50],
    );
  }
  // the air filter, a drum at the side of the bonnet
  v.shape(
    (x, y, z, was) => {
      const r = Math.hypot(x - 49, y - c + 12);
      return within(z, 16, 26) && r < 3 ? (z > 25 || z < 17 ? M.steelDark : M.chrome) : was;
    },
    [46, 4, 16, 52, 10, 26],
  );

  // the face: a wall of chrome bars in a frame, lamps on arms beside it, a bumper like a girder
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      if (within(x, 76, 78) && within(z, 11, HOOD - 1) && a < 8.5) {
        if (a > 7.4 || z > HOOD - 2.2 || z < 12) return M.chrome;
        return Math.floor(y) % 2 ? M.chrome : M.seam;
      }
      if (within(x, 74, 77) && within(a, 10, 14.5) && within(z, 13, 18))
        return x > 76 ? (within(a, 11, 13.6) && within(z, 14, 17) ? M.lamp : M.chrome) : M.chrome;
      if (within(x, 78, 82) && within(z, 5, 11) && a < 17 - (x > 81 ? 1 : 0))
        return within(z, 7, 9) && within(a, 9, 13) && x > 81
          ? M.amber
          : z > 10
            ? M.steel
            : M.chrome;
      return was;
    },
    [74, 2, 5, 82, 36, 24],
  );
  v.pair(75, 6, 6, 79, 8, 9, M.steelDark);
  // spikes on the bumper: it is a race with guns in it, after all
  for (const a of [-13, -6, 1, 8]) {
    v.box(82, Math.round(c + a), 7, 84, Math.round(c + a) + 3, 10, M.steelDark);
  }
  // mirrors on brackets, red lamps at the back of the frame
  v.pair(44, 14, 27, 46, 17, 34, M.chrome);
  v.pair(0, 8, 9, 1, 13, 12, M.tail);
  v.pair(1, 8, 9, 3, 14, 12, M.coal);
  v.paint((x, y, z, was) => {
    if (was !== paint) return was;
    const n = dice(x, y, z);
    if (z < 16 && n < (16 - z) * 0.05) return dark;
    return n > 0.997 ? M.steel : was;
  });
  return v;
}

export function hauler(p: HaulerPaint): Vehicle {
  const front = wheel({ r: 8.5, wide: 7, rim: 5, lugs: 20, hub: M.chrome });
  const rear = wheel({ r: 8.5, wide: 11, rim: 5, lugs: 20, hub: M.chrome });
  return {
    name: 'hauler',
    size: [L, W + 4, 52],
    parts: [
      { name: 'body', vol: body(p), pivot: [L / 2, W / 2 + 2, 0], at: [0, 0, 0] },
      ...wheels(L, AXLES, front, rear),
      {
        name: 'dog',
        vol: dog(p.driver),
        pivot: DOG_AT,
        at: [36 - L / 2, DRIVER, 31.5],
        on: 'body',
      },
      {
        name: 'gun',
        vol: twin(p.paint, p.dark),
        pivot: [9, 10, 0],
        at: [25 - L / 2, -7, 38],
        on: 'body',
      },
      {
        name: 'pod',
        vol: launcher(M.steel, M.steelDark, 2),
        pivot: [10, 5.5, 0],
        at: [12 - L / 2, 0, 14],
        on: 'body',
      },
    ],
  };
}
