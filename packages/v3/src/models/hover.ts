import { pow } from '../engine/exact';
import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { dog, DOG_AT, type DogLook } from './dog';
import { gatling, launcher } from './guns';
import { curve, figure, tube, within, type Vehicle } from './kit';

/**
 * The hovercraft: a round pink hull on a fat black cushion, a dog behind a windscreen in the middle
 * of it, and at the back a fan as high as a house in a ring, with two fins to steer by.
 */
const L = 68;
const W = 40;
const mid = L / 2;
/** How high the cushion is, and the deck. */
const SKIRT = 9;
const DECK = 14;
/** The fan's ring: where it stands, how high its middle is, how big it is and how thick. */
const RING = { from: 4, to: 14, up: 28, r: 15, thick: 2.4 } as const;

export interface HoverPaint {
  readonly paint: number;
  readonly dark: number;
  readonly second: number;
  readonly number: number;
  readonly driver: DogLook;
}

/** How far out a place is on an outline `k` times the hull's own: 1 is its edge. */
const out = (x: number, a: number, k: number): number => {
  const u = Math.abs((x - mid) / (mid * k));
  const w = Math.abs(a / ((W / 2) * k));
  return pow(pow(u, 3.2) + pow(w, 2.6), 1 / 2.9);
};

/** Half of the cushion: `s` is -1 for the right one. Fingers of black rubber, blown up. */
function skirt(s: number): Volume {
  const v = new Volume(L, W / 2, SKIRT);
  const fat = curve([
    [0, 0.9],
    [2, 0.97],
    [4.5, 1],
    [7, 0.97],
    [9, 0.88],
  ]);
  v.shape((x, y, z) => {
    const a = s < 0 ? W / 2 - y : y;
    const o = out(x, a, fat(z));
    if (o > 1 || o < 0.72) return 0;
    // round the edge by its angle: a fold between every two fingers
    const turn = (Math.atan2(a / W, (x - mid) / L) / Math.PI) * 17 + 40;
    const fold = Math.abs((turn % 1) - 0.5) > 0.36;
    if (fold && o > 0.955) return 0;
    return fold ? M.seam : z > 7 ? M.gun : M.tyre;
  });
  return v;
}

function body({ paint, dark, second }: HoverPaint): Volume {
  const v = new Volume(L, W + 2, 46);
  const c = v.sy / 2;
  const at = (x: number, a: number, z: number): [number, number, number] => [x, c + a, z];

  // a rail round it like a boat's, and the hull over that, drawn in towards its deck
  v.shape(
    (x, y, z) => {
      const a = Math.abs(y - c);
      if (z < SKIRT || z > DECK) return 0;
      const k = z < 11 ? 0.94 : 0.93 - (z - 11) * 0.035;
      const o = out(x, a, k);
      if (o > 1) return 0;
      if (z < 11) return o > 0.9 ? second : M.steelDark;
      return paint;
    },
    [0, 0, 0, L, W + 2, DECK],
  );

  // the cabin: a drop, round in front and long behind, that the driver sits in
  const half = curve([
    [15, 5],
    [24, 8],
    [38, 9],
    [48, 7.5],
    [55, 3],
  ]);
  const top = curve([
    [15, 25],
    [22, 26],
    [31, 25],
    [44, 21],
    [50, 18],
    [56, 14],
  ]);
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      if (!within(x, 15, 56) || z < DECK || z > top(x)) return was;
      const h = half(x) - Math.max(0, z - (top(x) - 3)) * 0.9;
      if (a > h) return was;
      return z > top(x) - 1.2 && a < 2.4 ? second : paint;
    },
    [15, 8, DECK, 57, 34, 28],
  );
  // where the driver sits, with a rim round it, and the windscreen before that
  v.shape(
    (x, y, z, was) => {
      const d = Math.hypot((x - 34) / 6.4, (y - c) / 5.6);
      if (z < 16 || d > 1.2) return was;
      return d < 1 ? 0 : was ? M.leather : 0;
    },
    [26, 13, 16, 43, 29, 28],
  );
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      const lean = 45.5 - (z - 19) * 0.75 - (a * a) / 22;
      if (!within(z, 19, 29 - a * 0.35) || a > 7.4 || !within(x, lean, lean + 1.5)) return was;
      if (z > 28 - a * 0.35 || a > 6.4) return M.chrome;
      return within(y - c + z * 0.5, 9, 12) ? M.glassHi : M.glass;
    },
    [34, 12, 19, 48, 30, 29],
  );

  // stripes over the nose, white dots on the deck
  v.paint((x, y, z, was) => {
    if (was !== paint) return was;
    const a = Math.abs(y - c);
    const deck = z > DECK - 1 && z < DECK;
    if (x > 46 && within(a, 2.4, 5) && (deck || z > DECK)) return second;
    if (deck) return DOTS.some(([bx, by, r]) => Math.hypot(x - bx, a - by) < r) ? second : was;
    return z < 12 ? dark : was;
  });
  // two round eyes on the nose, a red lamp behind on each side, grips to hold on to
  for (const s of [-1, 1]) {
    v.rod(0, 56, 62, c + s * 8, DECK + 1.6, 3.1, M.chrome);
    v.rod(0, 60, 63, c + s * 8, DECK + 1.6, 2.2, M.lamp);
    v.box(5, Math.round(c + s * 13) - 2, DECK, 8, Math.round(c + s * 13) + 2, DECK + 3, M.tail);
    tube(v, at(43, s * 15, DECK), at(45, s * 14.6, DECK + 3), 0.9, M.chrome);
    tube(v, at(45, s * 14.6, DECK + 3), at(53, s * 12, DECK + 3), 0.9, M.chrome);
    tube(v, at(53, s * 12, DECK + 3), at(54, s * 11, DECK), 0.9, M.chrome);
    // a nozzle for its boost beside the fan
    v.rod(0, 2, 13, c + s * 13, DECK + 5.4, 3, M.steel);
    v.rod(0, 1, 3, c + s * 13, DECK + 5.4, 2, M.seam);
    v.rod(0, 11, 13, c + s * 13, DECK + 5.4, 3.3, second);
    // the plinths its weapons stand on
    v.box(
      24,
      Math.round(c + s * 13) - 4,
      DECK,
      34,
      Math.round(c + s * 13) + 4,
      DECK + 2,
      M.steelDark,
    );
  }

  // the ring round the fan: a lip in front, stripes behind, a foot under it and stays across it
  v.shape(
    (x, y, z, was) => {
      if (!within(x, RING.from, RING.to)) return was;
      const d = Math.hypot(y - c, z - RING.up);
      const r = RING.r + (x > RING.to - 2 ? 0.8 : 0);
      if (d > r || d < RING.r - RING.thick) {
        const foot = Math.abs(y - c) < 6 && z < RING.up - 11 && z > DECK - 1;
        return foot ? dark : was;
      }
      if (x > RING.to - 2) return second;
      if (x > RING.from + 3) return paint;
      const turn = (Math.atan2(z - RING.up, y - c) / Math.PI) * 9 + 20;
      return (turn + x * 0.12) % 1 < 0.5 ? M.petalYellow : M.black;
    },
    [RING.from, 4, DECK - 1, RING.to, 38, 45],
  );
  for (const a of [0, 1, 2, 3, 4, 5]) {
    const t = (a / 6) * Math.PI * 2 + Math.PI / 6;
    tube(
      v,
      [RING.from + 0.8, c + Math.cos(t) * 3, RING.up + Math.sin(t) * 3],
      [RING.from + 0.8, c + Math.cos(t) * 13.4, RING.up + Math.sin(t) * 13.4],
      0.9,
      M.steel,
    );
  }
  // what turns it: a motor on a stalk behind the driver
  v.rod(0, RING.from, RING.from + 3, c, RING.up, 3.4, M.steelDark);
  v.rod(0, 11, 23, c, RING.up, 3, M.steelDark);
  v.rod(0, 21, 24, c, RING.up, 3.4, M.kerbRed);
  v.rod(0, 14, 16, c, RING.up, 3.5, M.chrome);
  v.box(15, c - 2, DECK, 21, c + 2, RING.up, M.steelDark);
  for (const s of [-1, 1]) tube(v, at(19, s * 3, RING.up), at(24, s * 6, DECK + 8), 1.1, M.chrome);
  return v;
}

/** On the deck beside the driver, the same on both sides: where, and how big. */
const DOTS = [
  [47, 12, 2.7],
  [40, 15.6, 1.9],
  [53, 8.6, 1.6],
  [18, 14, 2.7],
  [12, 11, 1.6],
] as const;

/** Five blades, twisted, yellow at their tips. */
function fan(m: number): Volume {
  const n = 25;
  const v = new Volume(5, n, n);
  const c = n / 2;
  return v.shape((x, y, z) => {
    const d = Math.hypot(y - c, z - c);
    if (d > c) return 0;
    if (d < 3) return d < 1.5 && x > 4 ? M.chrome : M.kerbRed;
    const turn = (Math.atan2(z - c, y - c) / (Math.PI * 2)) * 5 + 10;
    // each leans: its front edge is further round than its back one
    const t = (turn - (x - 2.5) * 0.09) % 1;
    if (Math.abs(t - 0.5) > 0.17 || Math.abs(x - 2.5) > 2.6 - d * 0.06) return 0;
    return d > c - 2.6 ? M.petalYellow : m;
  });
}

/** The two fins behind the fan that it steers by, a board with its number on the outside of each. */
function fins({ paint, second, number }: HoverPaint): Volume {
  const v = new Volume(11, 15, 24);
  const c = 7.5;
  return v.shape((x, y, z) => {
    const a = Math.abs(y - c);
    if (a < 6 && within(x, 8, 10) && (within(z, 2, 3) || within(z, 21, 22))) return M.steel;
    if (!within(a, 4.5, 6.5) || x > 10 - Math.abs(z - 12) * 0.12) return 0;
    const [u, w] = [Math.floor(x) - 5, Math.floor(z) - 12];
    if (a > 5.5 && Math.abs(u) <= 3 && Math.abs(w) <= 3)
      return figure(number, (y < c ? u : -u) + 1, 2 - w) ? M.black : M.white;
    return z > 20 || z < 3 ? second : x < 1 ? M.petalYellow : paint;
  });
}

export function hover(p: HoverPaint): Vehicle {
  return {
    name: 'hover',
    size: [L, W + 2, 46],
    parts: [
      { name: 'body', vol: body(p), pivot: [mid, W / 2 + 1, 0], at: [0, 0, 1] },
      {
        name: 'skirt-r',
        vol: skirt(-1),
        pivot: [mid, W / 2, 0],
        at: [0, 0, 0],
        on: 'body',
      },
      { name: 'skirt-l', vol: skirt(1), pivot: [mid, 0, 0], at: [0, 0, 0], on: 'body' },
      {
        name: 'fan',
        vol: fan(M.navy),
        pivot: [2.5, 12.5, 12.5],
        at: [9.5 - mid, 0, RING.up],
        on: 'body',
      },
      {
        name: 'fins',
        vol: fins(p),
        pivot: [10, 7.5, 0],
        at: [4 - mid, 0, RING.up - 12],
        on: 'body',
      },
      { name: 'dog', vol: dog(p.driver), pivot: DOG_AT, at: [33 - mid, 0, 17], on: 'body' },
      {
        name: 'gun',
        vol: gatling(p.second),
        pivot: [7, 7, 0],
        at: [29 - mid, -13, DECK + 2],
        on: 'body',
      },
      {
        name: 'pod',
        vol: launcher(p.second, p.dark, 1),
        pivot: [10, 5.5, 0],
        at: [29 - mid, 13, DECK + 2],
        on: 'body',
      },
    ],
  };
}
