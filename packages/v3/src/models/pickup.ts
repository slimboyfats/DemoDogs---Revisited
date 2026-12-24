import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { dog, DOG_AT, type DogLook } from './dog';
import { launcher, twin } from './guns';
import { dice, figure, tube, wheel, wheels, within, type Vehicle } from './kit';

/**
 * The pickup: high on fat tyres, black flares over them, a cab with four doors, lamps all along
 * its roof, and a bed at the back with a heavy gun bolted to its floor and rockets on a side rail.
 */
const L = 70;
const W = 32;
const AXLES = { rear: 14, front: 55, out: 16.6, r: 8 } as const;
/** The cab, from the wall behind the seats to the foot of the windscreen. */
const CAB = { back: 25, front: 48, roof: 30 } as const;
const BELT = 20;
const DRIVER = 5;

export interface PickupPaint {
  readonly paint: number;
  readonly dark: number;
  readonly number: number;
  readonly driver: DogLook;
}

/** How high the cab stands at a place along it. */
const roof = (x: number): number =>
  !within(x, CAB.back, CAB.front)
    ? 0
    : x < CAB.back + 2
      ? CAB.roof - 2
      : x < 40
        ? CAB.roof
        : CAB.roof - 1 - Math.floor((x - 40) * 1.15);

function body({ paint, dark, number }: PickupPaint): Volume {
  const v = new Volume(L + 3, W + 4, 38);
  const c = v.sy / 2;
  const deck = (x: number): number => (x < CAB.back ? 19 : x < CAB.front ? BELT : x < 67 ? 19 : 18);
  const arch = (x: number, z: number): number =>
    Math.min(Math.hypot(x - AXLES.rear, z - 7.6), Math.hypot(x - AXLES.front, z - 7.6));

  v.shape(
    (x, y, z) => {
      const a = Math.abs(y - c);
      const top = deck(x);
      if (x > L || z < 6 || z > top) return 0;
      const w = arch(x, z);
      // flares over the wheels, black and square, standing out from the sides
      if (w > 9.4 && w < 11.6 && z > 9 && a < 16.6 && a > 8) return M.coal;
      let h = x < 1 || x > 69 ? 13 : 14.5;
      if (z < 8) h -= 1;
      if (z > top - 1 && x > CAB.front) h -= 1;
      if (a > h) return 0;
      if (w < 9.6 && a > 8) return a < 9 && z < 17 ? M.seam : 0;
      // the bed: walls round a floor of planks
      if (within(x, 2, CAB.back - 1) && a < 12 && z > 11) return 0;
      if (within(x, 2, CAB.back - 1) && a < 12 && z > 10)
        return Math.floor(y) % 4 === 0 ? M.seam : M.woodDark;
      return z < 9 ? M.coal : paint;
    },
    [0, 1, 6, 70, 35, 20],
  );

  // the cab, glass between its posts
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      const top = roof(x);
      if (was || z < BELT || z > top) return was;
      const h = z < 23 ? 12.5 : z < 27 ? 12 : 11;
      if (a > h) return 0;
      if (x > 40 && z > top - 1.3) return a > h - 1.4 ? paint : M.glass;
      if (z > CAB.roof - 1) return paint;
      if (x < CAB.back + 2) return within(z, 21, 27) && a < 9 ? M.glass : paint;
      if (a < h - 1) return M.seam;
      if (z > 27) return paint;
      return within(x, 36, 38) || x < 28 ? paint : M.glass;
    },
    [25, 5, 20, 48, 31, 30],
  );
  // the hatch over the driver
  v.shape(
    (x, y, z, was) => {
      const d = Math.max(Math.abs(x - 33.5) * 0.9, Math.abs(y - c - DRIVER));
      if (z < 24 || d > 5.4) return was;
      return d < 4.6 ? 0 : was && z > CAB.roof - 1 ? M.black : was;
    },
    [27, 18, 24, 40, 28, 30],
  );
  v.paint((x, y, z, was) => {
    if (was !== M.glass) return was;
    const s = x > 40 ? y - c + (x - 40) * 0.6 : (x + z) % 9;
    return within(s, -4, -1) || within(s, 1, 2) ? M.glassHi : was;
  });

  // a black hood panel with a scoop, seams of doors and hood, handles
  v.paint((x, y, z, was) => {
    if (was !== paint) return was;
    const a = Math.abs(y - c);
    const ix = Math.floor(x);
    if (z > deck(x) - 1 && within(x, 51, 66) && a < 6) return a > 5 || ix === 51 ? M.seam : M.black;
    if (z > deck(x) - 1 && ix === CAB.front + 1 && a < 13) return M.seam;
    if (a > 13 && within(z, 9, BELT) && (ix === 27 || ix === 37 || ix === 46)) return M.seam;
    if (a > 13 && within(z, 17, 18) && ix > 2 && ix < 67) return dark;
    return was;
  });
  v.pair(54, 0.5, 19, 61, 4, 21, M.black);
  v.pair(60, 1, 19, 61, 4, 20, M.seam);
  v.pair(29, 14, 15, 32, 15, 16, M.black);
  v.pair(39, 14, 15, 42, 15, 16, M.black);
  // mirrors, steps along the sills
  v.pair(44, 13, 21, 46, 16, 25, M.black);
  v.pair(27, 14, 6, 45, 17, 7, M.steelDark);
  // a white board with its number on the doors
  v.paint((x, y, z, was) => {
    const a = Math.abs(y - c);
    if ((was !== paint && was !== dark && was !== M.seam) || a < 13 || !within(z, 9, 17))
      return was;
    const cx = Math.floor(x) - 33;
    const cz = Math.floor(z) - 12;
    if (Math.abs(cx) > 3 || Math.abs(cz) > 3) return was;
    return figure(number, (y < c ? cx : -cx) + 1, 2 - cz) ? M.black : M.white;
  });

  // lamps along the front of the roof, on their own rail, and two amber ones behind
  v.pair(38, 0, CAB.roof, 40, 11, CAB.roof + 1, M.black);
  for (const a of [2, 5.5, 9]) {
    v.pair(37, a - 1.5, CAB.roof + 1, 39, a + 1.5, CAB.roof + 4, M.black);
    v.pair(39, a - 1, CAB.roof + 1, 40, a + 1, CAB.roof + 3, M.lamp);
  }
  // the bar behind the cab, with stays down into the bed
  for (const s of [-1, 1]) {
    tube(v, [22.5, c + s * 11.5, 18], [22.5, c + s * 10, 32], 1.3, M.steelDark);
    tube(v, [22.5, c + s * 10, 31], [6, c + s * 12, 19], 1.2, M.steelDark);
  }
  tube(v, [22.5, c - 10, 32], [22.5, c + 10, 32], 1.3, M.steelDark);

  // the face: a grille with bars, square lamps, a bar to push with and a winch in it
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      if (x < 69 || !within(z, 10, 18) || a > 13) return was;
      if (x > 70) return 0;
      if (a < 8) return Math.floor(z) % 2 ? M.steelDark : M.seam;
      return within(a, 9, 12) && within(z, 12, 16) ? M.lamp : M.black;
    },
    [69, 5, 10, 70, 31, 18],
  );
  v.box(69, c - 14, 6, 72, c + 14, 10, M.steelDark);
  v.box(71, c - 4, 7, 73, c + 4, 9, M.steel);
  for (const s of [-1, 1]) {
    tube(v, [71.5, c + s * 7, 8], [71.5, c + s * 6, 18], 1.2, M.steelDark);
    v.pair(72, 9, 7, 73, 11, 9, M.kerbRed);
  }
  tube(v, [71.5, c - 6, 18], [71.5, c + 6, 18], 1.2, M.steelDark);
  // the tail: a gate with a seam, tall red lamps, a step
  v.paint((x, y, z, was) => {
    const a = Math.abs(y - c);
    if (x > 1 || was === M.coal) return was;
    if (within(a, 11, 13) && within(z, 11, 17)) return M.tail;
    return a > 10 || Math.floor(z) === 18 || (a < 2.5 && within(z, 14, 16)) ? M.seam : was;
  });
  v.box(0, c - 12, 6, 2, c + 12, 8, M.steelDark);

  // mud up its flanks, bare steel in its scratches
  v.paint((x, y, z, was) => {
    if (was !== paint) return was;
    const n = dice(x, y, z);
    if (z < 13 && n < (13 - z) * 0.07) return M.mud;
    return n > 0.996 ? M.steel : was;
  });
  return v;
}

export function pickup(p: PickupPaint): Vehicle {
  const w = wheel({ r: 8, wide: 9, rim: 4, lugs: 13, hub: M.steelDark });
  return {
    name: 'pickup',
    size: [L, W + 4, 46],
    parts: [
      { name: 'body', vol: body(p), pivot: [L / 2, W / 2 + 2, 0], at: [0, 0, 0] },
      ...wheels(L, AXLES, w),
      {
        name: 'dog',
        vol: dog(p.driver),
        pivot: DOG_AT,
        at: [34 - L / 2, DRIVER, 23.5],
        on: 'body',
      },
      {
        name: 'gun',
        vol: post(twin(p.paint, p.dark)),
        pivot: [9, 10, 0],
        at: [13 - L / 2, 0, 11],
        on: 'body',
      },
      {
        name: 'pod',
        vol: launcher(M.olive, M.oliveDark, 1),
        pivot: [10, 5.5, 0],
        at: [13 - L / 2, -11.5, 19],
        on: 'body',
      },
    ],
  };
}

/** The gun on a post tall enough to shoot over the cab. */
function post(gun: Volume): Volume {
  const up = 15;
  const v = new Volume(gun.sx, gun.sy, gun.sz + up);
  v.stamp(gun, 0, 0, up);
  const [x, y] = [9, gun.sy / 2];
  v.shape(
    (a, b, z, was) => {
      const r = Math.hypot(a - x, b - y);
      if (z > up) return was;
      if (z < 2) return r < 6 ? M.steelDark : 0;
      return r < 3 ? (z % 5 < 1 ? M.steel : M.gun) : was;
    },
    [3, 4, 0, 15, 16, 15],
  );
  return v;
}
