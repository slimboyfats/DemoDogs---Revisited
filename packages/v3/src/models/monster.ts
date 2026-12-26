import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { dog, DOG_AT, type DogLook } from './dog';
import { gatling, launcher } from './guns';
import { dice, figure, tube, wheels, within, type Vehicle } from './kit';

/**
 * The monster truck: four wheels as high as a car, a frame of pipes between them with a yellow
 * spring at every corner, and a small loud pickup far up on top of it all.
 */
const L = 66;
const W = 28;
const AXLES = { rear: 12, front: 54, out: 21, r: 13.5 } as const;
/** Where the body starts, how high its hood is, and its cab. */
const SILL = 23;
const HOOD = 36;
const CAB = { back: 20, front: 42, roof: 48 } as const;
/** The rack over the bed that the weapons stand on. */
const RACK = 43;

export interface MonsterPaint {
  readonly paint: number;
  readonly dark: number;
  readonly second: number;
  readonly number: number;
  readonly driver: DogLook;
}

/** A paw, from the tips of its toes down. */
const PAW = [
  '...##.##...',
  '.#.##.##.#.',
  '##.##.##.##',
  '##.......##',
  '....###....',
  '..#######..',
  '.#########.',
  '.#########.',
  '..##...##..',
] as const;
const paw = (c: number, r: number): boolean => PAW[r]?.[c] === '#';

/** How high the cab stands at a place along it: a steep windscreen, a flat top. */
const roof = (x: number): number =>
  !within(x, CAB.back, CAB.front)
    ? 0
    : x < CAB.back + 2
      ? CAB.roof - 1
      : x < 35
        ? CAB.roof
        : CAB.roof - Math.floor((x - 35) * 1.55);

function body({ paint, dark, second, number }: MonsterPaint): Volume {
  const v = new Volume(L + 4, 46, 63);
  const c = v.sy / 2;
  const { rear, front, r } = AXLES;
  const at = (x: number, a: number, z: number): [number, number, number] => [x, c + a, z];

  // the frame: two pipes a side from axle to axle, braced
  for (const s of [-1, 1]) {
    tube(v, at(4, s * 6, 19), at(62, s * 6, 19), 1.4, second);
    tube(v, at(20, s * 5, 12), at(46, s * 5, 12), 1.4, second);
    tube(v, at(20, s * 5, 12), at(10, s * 6, 19), 1.2, second);
    tube(v, at(46, s * 5, 12), at(56, s * 6, 19), 1.2, second);
    for (const x of [26, 33, 40]) tube(v, at(x, s * 5, 12), at(x, s * 6, 19), 1.1, second);
    // the arms that hold the axles
    for (const [axle, to] of [
      [rear, 24],
      [front, 42],
    ] as const) {
      tube(v, at(axle, s * 8, r - 2), at(to, s * 5, 12), 1.1, M.chrome);
      tube(v, at(axle, s * 5, r + 3), at(to, s * 5, 18), 1, M.steel);
      // and the springs over them, a turn of yellow and a turn of steel
      for (let i = 0; i < 13; i++) {
        const t = i / 12;
        const p = at(axle + (axle < 33 ? 4 : -4), s * (9 - t * 1.5), r + 1 + t * 14);
        tube(v, p, p, i % 2 ? 1.3 : 2.1, i % 2 ? M.steelDark : M.petalYellow);
      }
    }
  }
  // the axles, each with a big round case in its middle
  for (const x of [rear, front]) {
    v.rod(1, c - 12, c + 12, r, x, 2.1, M.steelDark);
    v.shape(
      (px, y, z, was) => {
        const d = Math.hypot(px - x, y - c, z - r);
        return d < 4.6 ? (Math.abs(px - x) < 0.6 ? M.steelDark : M.chrome) : was;
      },
      [x - 5, c - 5, 8, x + 5, c + 5, 19],
    );
  }

  const deck = (x: number): number =>
    x < CAB.back ? HOOD + 1 : x < CAB.front ? HOOD + 1 : HOOD - Math.max(0, x - 58) * 0.35;
  const arch = (x: number, z: number): number =>
    Math.min(Math.hypot(x - rear, z - r), Math.hypot(x - front, z - r));
  // the body: cut out high over the wheels, flares round the cuts
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      const top = deck(x);
      if (x > L || z < SILL || z > top) return was;
      const w = arch(x, z);
      if (within(w, 15, 17.2) && z > r + 4 && a < 17 && a > 9) return a > 16 ? dark : second;
      let h = x < 1.5 || x > 64.5 ? 12.5 : 14;
      if (z < SILL + 2) h -= 1;
      if (z > top - 1 && x > CAB.front) h -= 1;
      if (a > h) return was;
      if (w < 15.2 && a > 7) return a < 8 ? M.seam : was;
      // the bed: walls round a floor
      if (within(x, 3, CAB.back - 1) && a < 11.5 && z > 31.5) return 0;
      if (within(x, 3, CAB.back - 1) && a < 11.5 && z > 30.5)
        return Math.floor(x) % 3 ? M.steelDark : M.gun;
      return paint;
    },
    [0, 6, SILL, L, 40, HOOD + 2],
  );

  // the cab, glass between its posts
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      const top = roof(x);
      if (z < HOOD + 1 || z > top) return was;
      const h = z < 40 ? 12.5 : z < 44 ? 11.8 : 10.8;
      if (a > h) return was;
      if (x > 35 && z > top - 1.6) return a > h - 1.5 ? paint : M.glass;
      if (z > CAB.roof - 1) return paint;
      if (x < CAB.back + 2) return within(z, 38, 45) && a < 8 ? M.glass : paint;
      if (a < h - 1) return M.seam;
      if (z > 45) return paint;
      return x < 24 ? paint : M.glass;
    },
    [20, 9, HOOD + 1, 42, 37, CAB.roof],
  );
  // the hatch in the middle of the roof
  v.shape(
    (x, y, z, was) => {
      const d = Math.max(Math.abs(x - 30), Math.abs(y - c));
      if (d > 5.6) return was;
      return d < 4.8 ? 0 : was && z > CAB.roof - 1 ? M.black : was;
    },
    [24, 17, 40, 36, 29, CAB.roof],
  );
  v.paint((x, y, z, was) => {
    if (was !== M.glass) return was;
    const s = x > 35 ? y - c + (x - 35) * 0.7 : (x + z) % 9;
    return within(s, -4, -1) || within(s, 1, 2) ? M.glassHi : was;
  });

  // a paw on the hood, two stripes over the roof and down the tail
  v.paint((x, y, z, was) => {
    if (was !== paint) return was;
    const a = Math.abs(y - c);
    if (x > CAB.front + 1 && z > deck(x) - 1.4) {
      // the engine stands in the back half of it
      if (a > 10.5) return was;
      const row = Math.floor(64 - x);
      return x > 53 && paw(Math.floor(y - c + 5.5), row) ? M.white : second;
    }
    if (z > CAB.roof - 1 && within(a, 5.6, 8.2)) return second;
    if (x < CAB.back && z > 32 && within(a, 12, 15) && Math.floor(x) % 6 < 3) return second;
    return was;
  });
  // seams of the doors, a handle on each, and a board with the number
  v.paint((x, y, z, was) => {
    const a = Math.abs(y - c);
    if (a < 13 || was !== paint || z > HOOD) return was;
    if (Math.floor(x) === 25 || Math.floor(x) === 41) return M.seam;
    const cx = Math.floor(x) - 33;
    const cz = Math.floor(z) - 29;
    if (Math.abs(cx) > 3 || Math.abs(cz) > 3) return was;
    return figure(number, (y < c ? cx : -cx) + 1, 2 - cz) ? M.black : M.white;
  });
  v.pair(37, 14, 33, 40, 15, 34, M.chrome);
  v.pair(26, 14, SILL, 40, 16, SILL + 1, M.chrome);

  // the engine stands out of the hood: a block, a blower with its belt, a red scoop with three mouths
  v.box(44, c - 5, HOOD, 53, c + 5, HOOD + 2, M.steelDark);
  v.pair(44, 3, HOOD + 1, 53, 6, HOOD + 3, M.chrome);
  v.box(45, c - 3, HOOD + 2, 52, c + 3, HOOD + 6, M.steel);
  v.paint((x, _y, z, was) =>
    was === M.steel && z > HOOD + 2 && z < HOOD + 6 && Math.floor(x) % 2 ? M.steelDark : was,
  );
  v.box(52, c - 2, HOOD + 1, 53, c + 2, HOOD + 6, M.tread);
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      if (a > 4.6 || z > HOOD + 9.6 + (x - 46) * 0.2) return was;
      if (x > 52)
        return a < 4 && z > HOOD + 7 ? (Math.floor(y - c + 60) % 3 ? M.seam : M.red) : M.red;
      return M.red;
    },
    [45, 18, HOOD + 6, 53, 28, HOOD + 11],
  );

  // two chimneys behind the cab, and the rack over the bed, on four legs
  for (const s of [-1, 1]) {
    v.rod(2, HOOD, CAB.roof + 4, 18, c + s * 12.4, 1.7, M.chrome);
    v.rod(2, CAB.roof + 3, CAB.roof + 5, 18, c + s * 12.4, 1, M.seam);
    tube(v, at(4, s * 10.5, HOOD), at(8, s * 9, RACK - 1), 1.1, M.chrome);
    tube(v, at(18, s * 9.5, HOOD), at(18, s * 9, RACK - 1), 1.1, M.chrome);
  }
  v.box(6, c - 11, RACK - 2, 20, c + 11, RACK - 1, M.steelDark);
  v.paint((x, _y, z, was) =>
    was === M.steelDark &&
    within(z, RACK - 2, RACK - 1) &&
    within(x, 6, 20) &&
    Math.floor(x) % 4 === 0
      ? M.gun
      : was,
  );

  // a rail of round lamps over the windscreen
  v.box(34, c - 11, CAB.roof, 36, c + 11, CAB.roof + 1, second);
  for (const a of [-9, -4.5, 4.5, 9]) {
    v.rod(0, 34, 37, c + a, CAB.roof + 2.5, 2.2, M.black);
    v.rod(0, 36, 37, c + a, CAB.roof + 2.5, 1.5, M.lamp);
  }

  // the face: slanted eyes, and a mouth full of teeth
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      if (!was || x < 64 || a > 12.5) return was;
      if (within(z, 31, 35) && within(a, 5, 11.5)) {
        const brow = 32.4 + (a - 5) * 0.42;
        return z > brow ? M.black : a > 6 && a < 10.5 ? M.lamp : M.black;
      }
      if (z > 30.5) return was;
      const jaw = 3.6 + Math.sin((a / 12) * 3) * 0.6;
      const up = z - (26.8 - jaw);
      const t = Math.abs(((a + 1.5) % 3) - 1.5) * 1.6;
      if (up < 0 || z > 30.4) return dark;
      // the teeth stand down from above and up from below
      return z > 30.2 - 2.6 + t || up < 2.6 - t ? M.white : M.kerbRed;
    },
    [62, 9, SILL, L, 37, HOOD],
  );
  // a bar under it with two hooks, and one behind
  tube(v, at(66.5, -9, SILL - 1), at(66.5, 9, SILL - 1), 1.5, M.chrome);
  for (const s of [-1, 1]) tube(v, at(66.5, s * 6, SILL - 1), at(60, s * 6, 19), 1.2, M.chrome);
  v.pair(66, 4, SILL - 3, 69, 5, SILL - 1, M.kerbRed);
  tube(v, at(1, -9, SILL), at(1, 9, SILL), 1.3, M.chrome);
  // red lamps and a dark gate between them
  v.paint((x, y, z, was) => {
    const a = Math.abs(y - c);
    if (x > 1 || was !== paint) return was;
    if (within(a, 9, 12) && within(z, 27, 33)) return M.tail;
    return a < 7 && within(z, 26, 34) ? second : was;
  });

  // a whip at the back with a flag on it: a bone
  tube(v, at(3, 12.5, HOOD), at(1.4, 12.5, 62), 0.8, M.steel);
  v.shape(
    (x, y, z, was) => {
      if (Math.floor(y) !== Math.floor(c + 12) || !within(x, 2, 15) || !within(z, 54, 62))
        return was;
      const [u, w] = [x - 8.5, z - 58];
      const end = Math.min(
        Math.hypot(Math.abs(u) - 3.6, w - 1.3),
        Math.hypot(Math.abs(u) - 3.6, w + 1.3),
      );
      return end < 1.5 || (Math.abs(u) < 3.6 && Math.abs(w) < 1) ? M.white : second;
    },
    [2, Math.floor(c + 12), 54, 15, Math.floor(c + 12) + 1, 62],
  );

  // mud thrown up its flanks
  v.paint((x, y, z, was) =>
    was === paint && z < 30 && dice(x, y, z) < (30 - z) * 0.07 ? M.mud : was,
  );
  return v;
}

/** One of its wheels, the outer side at y = 0: deep lugs in two rows, a dished rim. */
function big(paint: number): Volume {
  const { r } = AXLES;
  const [n, wide] = [27, 12];
  const v = new Volume(n, wide, n);
  const c = n / 2;
  v.shape((x, y, z) => {
    const d = Math.hypot(x - c, z - c);
    if (d > r) return 0;
    const turn = Math.atan2(z - c, x - c) / (Math.PI * 2) + 1;
    const side = Math.min(y, wide - y);
    if (d > r - 2.2) {
      // the lugs of one row stand between those of the other, and lean
      const row = y < wide / 2;
      const t = (turn * 13 + (row ? 0 : 0.5) + Math.abs(y - wide / 2) * 0.035) % 1;
      if (side < 1 && d > r - 0.8) return 0;
      return t < 0.42 ? 0 : M.tyre;
    }
    if (d > 6.6) {
      // a ring of letters, all but worn off
      if (side < 1 && within(d, 8.2, 9.4) && (turn * 22) % 1 < 0.55) return M.stoneLight;
      return side < 1 && d > 10.4 ? M.tyre : M.tread;
    }
    if (y > wide - 1.5) return d < 3 ? M.steelDark : M.tread;
    // the rim: a bright lip, and a dish with five arms in it
    if (d > 5.6) return y < 1 ? M.chrome : M.steelDark;
    const deep = d < 2.2 ? 0 : 3 - d * 0.35;
    if (y < deep) return 0;
    if (y > deep + 1.5) return M.tread;
    if (d < 1.4) return M.kerbRed;
    if (d < 2.2) return M.chrome;
    return (turn * 5) % 1 < 0.56 ? paint : M.seam;
  });
  return v;
}

export function monster(p: MonsterPaint): Vehicle {
  const w = big(p.second);
  return {
    name: 'monster',
    size: [L + 2, W + 16, 63],
    parts: [
      { name: 'body', vol: body(p), pivot: [L / 2, 23, 0], at: [0, 0, 0] },
      ...wheels(L, AXLES, w),
      {
        name: 'dog',
        vol: dog(p.driver),
        // (its ears laid back)
        frames: [dog({ ...p.driver, up: false })],
        pivot: DOG_AT,
        at: [29 - L / 2, 0, 41.5],
        on: 'body',
      },
      {
        name: 'gun',
        vol: gatling(p.second),
        pivot: [7, 7, 0],
        at: [12 - L / 2, -7, RACK - 1],
        on: 'body',
      },
      {
        name: 'pod',
        vol: launcher(p.second, M.black, 2),
        pivot: [10, 5.5, 0],
        at: [13 - L / 2, 6, RACK - 1],
        on: 'body',
      },
    ],
  };
}
