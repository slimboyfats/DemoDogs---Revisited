import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { dog, DOG_AT, type DogLook } from './dog';
import { gatling } from './guns';
import { curve, dice, figure, wheel, wheels, within, type Vehicle } from './kit';

/**
 * The racer: a wedge that lies on the road, wide hips over its rear wheels, a glass bubble in the
 * middle, and a wing across the back on two blades.
 */
const L = 68;
const W = 32;
const AXLES = { rear: 13, front: 53, out: 15.6, r: 6 } as const;
const DRIVER = 3.5;

export interface RacerPaint {
  readonly paint: number;
  readonly dark: number;
  readonly stripe: number;
  readonly number: number;
  readonly driver: DogLook;
}

/** Its line from the side: up the tail, along the engine lid, over the bubble, down the nose. */
const deck = curve([
  [0, 11],
  [6, 12],
  [24, 12],
  [44, 11],
  [60, 8],
  [68, 5],
]);
const bubble = curve([
  [16, 12],
  [24, 16],
  [35, 16.4],
  [47, 10],
]);
/** Its waist from above: hips, drawn in at the doors, wide again over the front wheels. */
const half = curve([
  [0, 13],
  [5, 15],
  [20, 15],
  [28, 12.5],
  [40, 12.5],
  [47, 14.5],
  [59, 14.5],
  [65, 11],
  [68, 7],
]);

function body({ paint, dark, stripe, number }: RacerPaint): Volume {
  const v = new Volume(L + 2, W + 2, 28);
  const c = v.sy / 2;
  const arch = (x: number, z: number): number =>
    Math.min(Math.hypot(x - AXLES.rear, z - 5.8), Math.hypot(x - AXLES.front, z - 5.8));
  v.shape(
    (x, y, z) => {
      const a = Math.abs(y - c);
      if (x > L || z < 2) return 0;
      const w = arch(x, z);
      // the wings swell up over the wheels, higher than the nose between them
      const near = Math.min(Math.abs(x - AXLES.rear), Math.abs(x - AXLES.front));
      const wing = a > 8 && near < 9.5 ? 5.8 + Math.sqrt(90.25 - near * near) * 0.95 : 0;
      const top = Math.max(deck(x), wing);
      if (z > top) return 0;
      let h = half(x);
      if (z < 4) h -= 1;
      if (z > top - 1) h -= 1;
      if (a > h) return 0;
      if (w < 7 && a > 8) return a < 9 ? M.seam : 0;
      return z < 3.4 ? M.coal : paint;
    },
    [0, 2, 2, 68, 32, 15],
  );
  // the bubble, all glass but for a rib down its middle and its frame
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      const top = bubble(x);
      if (was || !within(x, 16, 47) || z < 9 || z > top) return was;
      const h = 8.6 - Math.max(0, z - 13) * 0.9;
      if (a > h) return 0;
      if (within(x, 22, 24) || (a < 1 && x < 24)) return paint;
      return z > top - 1.2 || a > h - 1.2 ? M.glass : M.seam;
    },
    [17, 8, 11, 44, 26, 16],
  );
  v.paint((x, y, z, was) => {
    if (was !== M.glass) return was;
    const s = y - c + (x - 36) * 0.7;
    return within(s, -5, -2) || within(s, -0.6, 0.6) ? M.glassHi : was;
  });
  // the driver looks out of it
  v.shape(
    (x, y, z, was) => {
      const d = Math.max(Math.abs(x - 30) * 0.9, Math.abs(y - c - DRIVER));
      if (z < 11 || d > 5.4) return was;
      return d < 4.6 ? 0 : was && z > 14 ? M.black : was;
    },
    [24, 15, 11, 36, 25, 16],
  );

  // two stripes from nose to tail, slats over the engine, scoops in the flanks
  v.paint((x, y, z, was) => {
    if (was !== paint) return was;
    const a = Math.abs(y - c);
    const ix = Math.floor(x);
    if (within(x, 7, 17) && a < 6) return ix % 2 ? M.seam : dark;
    if (z > deck(x) - 2.3 && within(a, 1, 4)) return stripe;
    if (a > 10 && within(x, 23, 28) && within(z, 5, 10)) return ix > 25 ? M.seam : dark;
    if (a > 11 && ix === 41 && within(z, 4, 11)) return M.seam;
    if (z > deck(x) - 1 && ix === 48 && a < 8) return M.seam;
    return was;
  });
  // vents in the nose and a splitter under it
  v.paint((x, y, z, was) => {
    const a = Math.abs(y - c);
    return was === paint && within(x, 56, 60) && within(a, 4.5, 7) && z > deck(x) - 1.2
      ? M.seam
      : was;
  });
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      return x > 58 && z < 3 && z > 1 && a < 15 - Math.max(0, x - 64) * 1.4 ? M.coal : was;
    },
    [58, 2, 1, 70, 32, 3],
  );
  // lamps let into the front wings, narrow and bright; a bar of red across the tail
  v.paint((x, y, z, was) => {
    const a = Math.abs(y - c);
    if (was === paint && within(x, 60, 65) && within(a, 8, 11.5) && within(z, 4.4, 8))
      return M.lamp;
    if (x < 1 && within(z, 8, 10) && a < 12) return a < 3 ? M.seam : M.tail;
    if (x < 1 && z < 8) return Math.floor(y) % 3 ? M.coal : M.seam;
    return was;
  });
  v.pair(0, 1, 5, 2, 4, 8, M.chrome);
  v.pair(0, 2, 6, 1, 3, 7, M.seam);
  // the number, black on a white disc, on its doors
  v.paint((x, y, z, was) => {
    const a = Math.abs(y - c);
    if (was !== paint && was !== M.seam) return was;
    if (a < 10.5 || !within(z, 3.4, 11)) return was;
    const cx = Math.floor(x) - 35;
    const cz = Math.floor(z) - 7;
    if (Math.abs(cx) > 3 || Math.abs(cz) > 3) return was;
    return figure(number, (y < c ? cx : -cx) + 1, 2 - cz) ? M.black : M.white;
  });
  // the wing: two blades and a plank with turned-up ends
  v.pair(3, 7, 11, 8, 8, 21, M.coal);
  v.box(1, c - 14, 21, 9, c + 14, 22, dark);
  v.box(1, c - 14, 22, 3, c + 14, 23, stripe);
  v.pair(0, 13, 17, 10, 14, 24, paint);
  // mirrors
  v.pair(42, 10, 11, 45, 13, 13, paint);
  v.pair(42, 10, 11, 43, 13, 13, M.glassHi);
  v.paint((x, y, z, was) => (was === paint && dice(x, y, z) > 0.997 ? M.steel : was));
  return v;
}

export function racer(p: RacerPaint): Vehicle {
  const front = wheel({ r: 6, wide: 7, rim: 4.2, hub: M.brass });
  const rear = wheel({ r: 6, wide: 9, rim: 4.2, hub: M.brass });
  return {
    name: 'racer',
    size: [L, W, 26],
    parts: [
      { name: 'body', vol: body(p), pivot: [L / 2, W / 2 + 1, 0], at: [0, 0, 0] },
      ...wheels(L, AXLES, front, rear),
      { name: 'dog', vol: dog(p.driver), pivot: DOG_AT, at: [30 - L / 2, DRIVER, 9.5], on: 'body' },
      {
        name: 'gun',
        vol: gatling(p.stripe),
        pivot: [7, 7, 0],
        at: [22 - L / 2, -5.5, 13.5],
        on: 'body',
      },
    ],
  };
}
