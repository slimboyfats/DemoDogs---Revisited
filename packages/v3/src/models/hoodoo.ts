import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { dice } from './kit';

/**
 * What the canyon of the arena is made of: towers of rocks that lie one on top of the other and look
 * as if one push were enough, and the wall round it all, cut out of the same layers.
 */
export const RED = { hoodoo: 3, 'hoodoo-giant': 3, bluff: 4, ledge: 4 } as const;

// ---- the towers

/** One of the rocks a tower is made of: how high it is and how far out it goes, both beside those of
 * the whole tower, and what it is made of. */
type Rock = readonly [high: number, r: number, m: number];

/** From the ground up: broad at its foot, slim in the middle, and a great flat one to top it off. */
const PILES: readonly (readonly Rock[])[] = [
  [
    [0.18, 1, M.rust1],
    [0.16, 0.76, M.rust2],
    [0.12, 0.62, M.rust4],
    [0.18, 0.76, M.rust2],
    [0.13, 0.54, M.rust1],
    [0.16, 1, M.rust3],
    [0.07, 0.8, M.rust4],
  ],
  [
    [0.2, 1, M.rust1],
    [0.13, 0.72, M.rust3],
    [0.19, 0.82, M.rust2],
    [0.1, 0.56, M.rust4],
    [0.17, 0.62, M.rust1],
    [0.14, 1.04, M.rust2],
    [0.07, 0.74, M.rust3],
  ],
  [
    [0.15, 0.96, M.rust1],
    [0.2, 0.82, M.rust2],
    [0.1, 0.6, M.rust4],
    [0.15, 0.72, M.rust3],
    [0.17, 0.56, M.rust2],
    [0.17, 1, M.rust1],
    [0.06, 0.84, M.rust4],
  ],
  [
    [0.19, 1, M.rust1],
    [0.11, 0.7, M.rust4],
    [0.2, 0.84, M.rust2],
    [0.14, 0.58, M.rust1],
    [0.12, 0.7, M.rust3],
    [0.18, 1.02, M.rust2],
    [0.06, 0.7, M.rust4],
  ],
];
export const HOODOOS = PILES.length;

/** How high they are and how far out they go at the most, one of a row and the giant one in the
 * middle; in their own blocks. */
export const TOWER = { high: 84, r: 13 } as const;
export const GIANT = { high: 126, r: 20 } as const;

/** What the whole town came for is in the heart of them, a sort of its own in each, and comes to the
 * light here and there: so what flies out of one that breaks is not all of one colour. */
const ORES = [
  [M.gold, M.goldLight, M.gold],
  [M.teal, M.sky, M.mint],
  [M.purple, M.catLight, M.pink],
  [M.gold, M.butter, M.goldLight],
] as const;
/** How far out that goes, by how far it is to the face of the rock; how big a spot of it is that one
 * sees, more or less; and on what part of the rocks there is none. */
const HEART = 0.56;
const SPOT = { r: 1.9, more: 2.1, none: 0.3 } as const;

/** Rocks one on top of the other, each a little off the middle of the one under it. */
function pile(rocks: readonly Rock[], high: number, r: number, seed: number): Volume {
  const ores = ORES[(seed - 1) % ORES.length]!;
  const n = r * 2 + 6;
  const v = new Volume(n, n, high + 1);
  const c = n / 2;
  let from = 0;
  const all = rocks.map(([tall, wide, m], i) => {
    const z0 = Math.round(from * high);
    from += tall;
    const off = (k: number): number => (i ? (dice(i, seed, k) - 0.5) * r * 0.46 : 0);
    const squash = 1 + (dice(i, seed, 3) - 0.5) * 0.2;
    // where it comes to the light on this one: on two sides of it
    const a = dice(i, seed, 4) * Math.PI;
    return {
      way: [Math.cos(a), Math.sin(a)] as const,
      spot: Math.round((from - tall * (0.3 + dice(i, seed, 5) * 0.4)) * high),
      wide: dice(i, seed, 6) < SPOT.none ? 0 : SPOT.r + dice(i, seed, 7) * SPOT.more,
      z0,
      z1: Math.round(from * high),
      x: c + off(1),
      y: c + off(2),
      rx: r * wide * squash,
      ry: (r * wide) / squash,
      m,
    };
  });
  return v.shape((x, y, z) => {
    const k = all.find((o) => z < o.z1);
    if (!k) return 0;
    const t = (z - k.z0) / (k.z1 - k.z0);
    // round at its top and at its foot, where the next one lies on it
    const edge = Math.max(0, Math.abs(t * 2 - 1) - 0.55) / 0.45;
    const round = 1 - edge * edge * 0.2;
    const [u, w] = [Math.abs(x - k.x) / (k.rx * round), Math.abs(y - k.y) / (k.ry * round)];
    // it is no ball and no box
    const far = Math.max(Math.max(u, w), (u + w) * 0.73);
    const chip = dice(Math.floor(x / 4), Math.floor(y / 4), Math.floor(z / 4) + seed * 9);
    if (far + chip * 0.17 > 1.04) return 0;
    const ore = ores[Math.floor(dice(x, y, z + seed) * ores.length)]!;
    if (far < HEART) return ore;
    const [c, s] = k.way;
    const beside = (x - k.x) * s - (y - k.y) * c;
    if (Math.hypot(beside, z - k.spot) < k.wide * (0.6 + chip * 0.6)) return ore;
    if (edge > 0.9) return M.rustDark;
    // water ran down it here and there, and it lies in layers
    if (k.m !== M.rust4 && chip > 0.86) return M.rustDark;
    if (k.m !== M.rust4 && Math.floor(z) === k.z0 + Math.floor((k.z1 - k.z0) * 0.6)) return M.rust4;
    return k.m;
  });
}

export const hoodoo = (i: number): Volume => pile(PILES[i]!, TOWER.high, TOWER.r, i + 1);

/** The one in the middle is twice what the others are, and has stones about its foot. */
export function giant(): Volume {
  const rocks: Rock[] = [
    [0.14, 1, M.rust1],
    [0.13, 0.84, M.rust2],
    [0.07, 0.66, M.rust4],
    [0.14, 0.78, M.rust3],
    [0.12, 0.64, M.rust1],
    [0.12, 0.72, M.rust2],
    [0.08, 0.52, M.rust4],
    [0.15, 1, M.rust1],
    [0.05, 0.84, M.rust4],
  ];
  return pile(rocks, GIANT.high, GIANT.r, 7);
}

// ---- the wall about the arena

/** The layers all of it was cut out of, from the ground up: what of, how thick, and how far each lies
 * back. They are at the same height in every piece, as it was one rock before the river came. */
const LAYERS: readonly (readonly [number, number, number])[] = [
  [M.rust1, 7, 0],
  [M.rust2, 6, 1],
  [M.rust4, 2, 0],
  [M.rust2, 5, 2],
  [M.rust1, 6, 1],
  [M.rust3, 5, 3],
  [M.rust4, 2, 2],
  [M.rust2, 7, 4],
  [M.rust1, 5, 3],
  [M.rust3, 4, 5],
  [M.rust4, 2, 4],
  [M.rust2, 8, 6],
  [M.rust1, 6, 5],
  [M.rust3, 9, 7],
];
interface Layer {
  readonly m: number;
  readonly back: number;
  readonly n: number;
}
const AT: readonly Layer[] = LAYERS.flatMap(([m, thick, back], n) =>
  Array.from({ length: thick }, () => ({ m, back, n })),
);

/** How long a piece of the wall is, how deep, and how high: so high at the least, and as many steps
 * more, some of it. */
export const BLUFF = { long: 74, deep: 34, high: 38, steps: 4, each: 7 } as const;
/** Where one pillar of it ends and the next begins. */
const CUTS = [
  [0, 11, 24, 33, 47, 60, 74],
  [0, 14, 23, 38, 48, 63, 74],
  [0, 9, 22, 36, 45, 61, 74],
  [0, 12, 27, 37, 52, 62, 74],
] as const;
export const BLUFFS = CUTS.length;

/** What a block in the face of the rock is made of: its layer, darker where water ran down. */
const stained = (l: Layer, x: number, seed: number): number =>
  l.m !== M.rust4 && dice(Math.floor(x / 2), seed, 9) > 0.88 ? M.rustDark : l.m;

/** A piece of the canyon's wall, its front at y = 0: pillars side by side, ledges where a layer ends,
 * a flat top with a little dry grass on it. */
export function bluff(i: number): Volume {
  const { long, deep, high, steps, each } = BLUFF;
  const cuts = CUTS[i]!;
  const v = new Volume(long, deep, high + steps * each);
  return v.shape((x, y, z) => {
    const a = cuts.findIndex((_, k) => x < (cuts[k + 1] ?? long + 1));
    const top = high + Math.floor(dice(a, i, 3) * steps) * each;
    // behind the front row stands a second one that may be higher
    const more = Math.floor(dice(a, i, 4) * 2) * each;
    if (z > top + (y > 17 ? more : 0)) return 0;
    const l = AT[Math.floor(z)]!;
    const ends = Math.min(x - cuts[a]!, cuts[a + 1]! - x);
    const lump = dice(Math.floor(x / 3), l.n, i + 5) * 1.6;
    const front = dice(a, i, 5) * 6 + l.back * 0.8 + lump + (ends < 1 ? 2.6 : 0);
    if (y < front) return 0;
    const up = z > (y > 17 ? top + more : top) - 1;
    if (up) return dice(Math.floor(x / 2), Math.floor(y / 2), i) > 0.86 ? M.dryGrass : M.rust4;
    return y < front + 3 ? stained(l, x, i) : l.m;
  });
}

/** The shelf the railway runs on, all round the arena: as long as a piece of the wall, how deep and
 * how high it is, and how far behind its front the middle of the line lies. */
export const LEDGE = { long: 74, deep: 26, high: 22, line: 11 } as const;

/** A piece of that, its front at y = 0: rock below, two rails on ties on top. */
export function ledge(i: number): Volume {
  const { long, deep, high, line } = LEDGE;
  const v = new Volume(long, deep, high + 2);
  v.shape((x, y, z) => {
    const l = AT[Math.floor(z)]!;
    if (z > high) return 0;
    const lump = dice(Math.floor(x / 5), l.n, i + 15) * 2.2;
    if (y < lump + l.back * 0.6 - 0.4) return 0;
    if (z > high - 1) return Math.abs(y - line) < 6 ? M.stone : M.rust3;
    return y < 6 ? stained(l, x, i + 4) : l.m;
  });
  for (let x = 1; x < long; x += 4) v.box(x, line - 5, high, x + 2, line + 5, high + 1, M.woodDark);
  for (const k of [-3, 2]) v.box(0, line + k, high + 1, long, line + k + 1, high + 2, M.steel);
  return v;
}
