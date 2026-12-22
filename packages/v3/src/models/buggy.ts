import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { dog, DOG_AT, type DogLook } from './dog';
import { gatling } from './guns';
import { curve, dice, figure, tube, wheel, wheels, within, type Vehicle } from './kit';

/**
 * The buggy: a tub, a cage of pipes, an engine out in the open behind the driver, and big knobbly
 * wheels on long arms that stand well clear of it.
 */
const L = 58;
const W = 28;
const mid = W / 2;
const AXLES = { rear: 10, front: 47, out: 18.4, r: 7, rr: 8.5 } as const;
const PIPE = 1.05;

export interface BuggyPaint {
  readonly paint: number;
  readonly dark: number;
  readonly number: number;
  readonly driver: DogLook;
}

function body({ paint, dark, number }: BuggyPaint): Volume {
  const v = new Volume(L, W + 2, 34);
  const c = v.sy / 2;
  const at = (x: number, a: number, z: number): [number, number, number] => [x, c + a, z];
  const half = curve([
    [0, 6],
    [14, 8],
    [34, 8],
    [44, 6],
    [57, 4],
  ]);
  const top = curve([
    [33, 15],
    [45, 13],
    [57, 9],
  ]);
  // the tub, with a floor of plate, and the nose that slopes down to a skid
  v.shape(
    (x, y, z) => {
      const a = Math.abs(y - c);
      if (x < 13 || z < 5 || a > half(x)) return 0;
      if (z < 6) return M.steelDark;
      if (x < 34) return a > half(x) - 1.6 && z < 13 ? (z < 7 ? M.coal : paint) : 0;
      if (z > top(x) || (x > 54 && z < 6 + (x - 54) * 0.4)) return 0;
      return z > top(x) - 1 && a < 2.2 ? M.white : paint;
    },
    [13, 7, 5, 58, 23, 15],
  );
  // panels on the sides, wider than the tub, with a number on each
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      if (!within(x, 17, 35) || !within(a, 8, 10.6) || !within(z, 6, 14 - Math.abs(x - 26) * 0.12))
        return was;
      return z < 7 || x < 18 || x > 34 ? dark : paint;
    },
    [17, 4, 6, 35, 26, 14],
  );
  v.paint((x, y, z, was) => {
    if (was !== paint || Math.abs(y - c) < 9.5) return was;
    const cx = Math.floor(x) - 26;
    const cz = Math.floor(z) - 10;
    if (Math.abs(cx) > 3 || Math.abs(cz) > 3) return was;
    return figure(number, (y < c ? cx : -cx) + 1, 2 - cz) ? M.black : M.white;
  });
  // the dash, the wheel to steer by, the seat's back
  v.box(33, c - 7, 11, 35, c + 7, 16, M.coal);
  tube(v, at(32, 1.6, 15), at(32, -1.6, 15), 1.2, M.black);
  v.box(17, c - 4, 6, 20, c + 4, 18, M.leather);
  v.box(16, c - 4, 12, 17, c + 4, 19, M.black);

  // the engine: a block, two banks of pots, a round filter on top, a belt at the back
  v.box(3, c - 4, 7, 14, c + 4, 13, M.steelDark);
  v.pair(4, 3, 11, 13, 6, 15, M.steel);
  v.paint((x, y, z, was) => (was === M.steel && Math.floor(x) % 3 === 0 ? M.gun : was));
  v.rod(2, 13, 17, 9, c, 3.6, M.chrome);
  v.rod(2, 14, 16, 9, c, 3.8, M.kerbRed);
  v.box(2, c - 3, 8, 3, c + 3, 13, M.tread);
  // its pipes sweep up and out behind
  for (const s of [-1, 1]) {
    tube(v, at(9, s * 6, 10), at(4, s * 7.5, 11), 1.2, M.chrome);
    tube(v, at(4, s * 7.5, 11), at(1.6, s * 7.5, 18), 1.2, M.chrome);
    v.box(1, Math.round(c + s * 7.5) - 1, 19, 2, Math.round(c + s * 7.5) + 1, 20, M.seam);
  }

  // the cage: a hoop behind the driver, one in front, rails between, stays to nose and tail
  const pipe = (a: [number, number, number], b: [number, number, number]): void => {
    tube(v, a, b, PIPE, dark);
  };
  for (const s of [-1, 1]) {
    pipe(at(17, s * 8, 8), at(17, s * 7, 27));
    pipe(at(40, s * 7, 13), at(33, s * 6.5, 27));
    pipe(at(17, s * 7, 27), at(33, s * 6.5, 27));
    pipe(at(17, s * 7, 27), at(3, s * 6, 12));
    pipe(at(17, s * 8, 14), at(38, s * 7.6, 14));
  }
  pipe(at(17, -7, 27), at(17, 7, 27));
  pipe(at(33, -6.5, 27), at(33, 6.5, 27));
  pipe(at(17, -7, 20), at(17, 7, 20));
  // a plate behind over the hoop for the gun, and a bar of lamps over the front one
  v.box(11, c - 5, 27, 19, c + 5, 28, M.steelDark);
  pipe(at(11.5, -4, 27), at(9, -4, 17));
  pipe(at(11.5, 4, 27), at(9, 4, 17));
  for (const y of [-6, -2, 2, 6]) {
    v.box(33, c + y - 1.5, 28, 35, c + y + 1.5, 31, M.black);
    v.box(35, c + y - 1, 28, 36, c + y + 1, 30, M.lamp);
  }
  // lamps on the nose, a bar before it, a red lamp each side behind
  v.pair(50, 3, 11, 53, 6, 14, M.chrome);
  v.pair(53, 3.5, 11, 54, 5.5, 13, M.lamp);
  tube(v, at(57, -5, 7), at(57, 5, 7), 1.1, M.chrome);
  tube(v, at(56, -4, 7), at(56, -4, 12), 1, M.chrome);
  tube(v, at(56, 4, 7), at(56, 4, 12), 1, M.chrome);
  tube(v, at(56, -4, 12), at(56, 4, 12), 1, M.chrome);
  v.pair(1, 3, 13, 2, 5, 15, M.tail);

  // arms out to the wheels, and a spring over each
  for (const [x, z] of [
    [AXLES.rear, 8],
    [AXLES.front, 7],
  ] as const)
    for (const s of [-1, 1]) {
      tube(v, at(x - 4, s * 5, z - 1), at(x, s * 13.4, z - 1), 1, M.steelDark, true);
      tube(v, at(x + 4, s * 5, z - 1), at(x, s * 13.4, z - 1), 1, M.steelDark, true);
      for (let i = 0; i < 8; i++) {
        const t = i / 7;
        const p = at(x, s * (12 - t * 6), z + 1 + t * 8);
        tube(v, p, p, i % 2 ? 1.1 : 1.7, i % 2 ? M.steelDark : M.yellow, true);
      }
    }
  // mud thrown up low on its flanks
  v.paint((x, y, z, was) =>
    was === paint && z < 9 && dice(x, y, z) < (9 - z) * 0.12 ? M.mud : was,
  );
  return v;
}

export function buggy(p: BuggyPaint): Vehicle {
  const front = wheel({ r: 7, wide: 6, rim: 3.4, lugs: 11, hub: M.yellow });
  const rear = wheel({ r: 8.5, wide: 9, rim: 4, lugs: 13, hub: M.yellow });
  return {
    name: 'buggy',
    size: [L, W + 10, 40],
    parts: [
      { name: 'body', vol: body(p), pivot: [L / 2, mid + 1, 0], at: [0, 0, 1.5] },
      ...wheels(L, AXLES, front, rear),
      { name: 'dog', vol: dog(p.driver), pivot: DOG_AT, at: [25 - L / 2, 0, 11.5], on: 'body' },
      {
        name: 'gun',
        vol: gatling(p.paint),
        pivot: [7, 7, 0],
        at: [15 - L / 2, 0, 28],
        on: 'body',
      },
    ],
  };
}
