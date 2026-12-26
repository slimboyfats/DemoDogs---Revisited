import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { dice, within } from './kit';

/** What lies on the road to be picked up, or driven round. */

/** What there is plenty of, and what is worth going out of one's way for: a weapon that takes the
 * place of the rockets until it is spent. */
export const PLENTY = ['rockets', 'repair', 'mines', 'boost'] as const;
export const ARMS = [
  'flame',
  'saw',
  'strike',
  'twister',
  'salvo',
  'glove',
  'missile',
  'hook',
  'wave',
  'laser',
  'ball',
] as const;
/** Those that hang over the road in a race, and all that hang in an arena, one after another where
 * one of them was taken: there are more missiles than anything else. There is another way to fill
 * the tank there. */
export const ROAD_ARMS = ['flame', 'saw', 'strike'] as const;
export const ARENA_ARMS = [
  'missile',
  'hook',
  'salvo',
  'wave',
  'missile',
  'laser',
  'glove',
  'missile',
  'ball',
  'twister',
  'strike',
] as const satisfies readonly (typeof ARMS)[number][];
/** The same where every make has a trick of its own instead of a missile for nothing now and then: as many
 * missiles are let go in a round like that. */
export const TRICK_ARMS = [
  'missile',
  'hook',
  'missile',
  'salvo',
  'wave',
  'missile',
  'laser',
  'glove',
  'missile',
  'ball',
  'missile',
  'twister',
  'missile',
  'strike',
] as const satisfies readonly (typeof ARMS)[number][];
/** And where rounds are easy to follow: five of them, that one knows at a glance and can do something about. */
export const CALM_ARMS = [
  'missile',
  'hook',
  'missile',
  'wave',
  'missile',
  'ball',
  'missile',
  'laser',
] as const satisfies readonly (typeof ARMS)[number][];
export const CARGO = [...PLENTY, ...ARMS] as const;
export type Arm = (typeof ARMS)[number];
export type Cargo = (typeof CARGO)[number];

/** What is drawn on each side of a crate, twelve blocks square, a row a string from the top. */
export const SIGNS: Readonly<Record<Cargo, readonly string[]>> = {
  rockets: [
    '.....##.....',
    '....####....',
    '....####....',
    '....#..#....',
    '....#..#....',
    '....####....',
    '....####....',
    '...######...',
    '..########..',
    '..##.##.##..',
    '.....##.....',
    '....#..#....',
  ],
  repair: [
    '............',
    '....####....',
    '....####....',
    '....####....',
    '.##########.',
    '.##########.',
    '.##########.',
    '.##########.',
    '....####....',
    '....####....',
    '....####....',
    '............',
  ],
  mines: [
    '.....##.....',
    '..#..##..#..',
    '...######...',
    '..########..',
    '..###..###..',
    '####....####',
    '####....####',
    '..###..###..',
    '..########..',
    '...######...',
    '..#..##..#..',
    '.....##.....',
  ],
  boost: [
    '......####..',
    '.....####...',
    '....####....',
    '...####.....',
    '..########..',
    '..#######...',
    '.....###....',
    '....###.....',
    '...###......',
    '...##.......',
    '..##........',
    '..#.........',
  ],
  flame: [
    '......#.....',
    '.....##.....',
    '.....###....',
    '..#.####....',
    '..#######...',
    '.########.#.',
    '.##########.',
    '.####.#####.',
    '.###...####.',
    '.###...####.',
    '..###..###..',
    '...######...',
  ],
  saw: [
    '.....##..#..',
    '..#.#####...',
    '...########.',
    '.####..####.',
    '.###....###.',
    '###......##.',
    '.##......###',
    '.###....###.',
    '.####..####.',
    '.########...',
    '...#####.#..',
    '..#..##.....',
  ],
  strike: [
    '.....##.....',
    '.....##.....',
    '....####....',
    '....####....',
    '.##########.',
    '############',
    '############',
    '....####....',
    '.....##.....',
    '...######...',
    '..########..',
    '.....##.....',
  ],
  twister: [
    '############',
    '............',
    '.##########.',
    '............',
    '...########.',
    '............',
    '...######...',
    '............',
    '....####....',
    '............',
    '.....##.....',
    '.....##.....',
  ],
  salvo: [
    '..#...#...#.',
    '.###.###.###',
    '.###.###.###',
    '.###.###.###',
    '.###.###.###',
    '.#.#.#.#.#.#',
    '............',
    '..#...#...#.',
    '.###.###.###',
    '.###.###.###',
    '.###.###.###',
    '.#.#.#.#.#.#',
  ],
  glove: [
    '...#####....',
    '..#######...',
    '.#########..',
    '.#########..',
    '.##########.',
    '.##########.',
    '.##########.',
    '..#########.',
    '...######...',
    '............',
    '...######...',
    '...######...',
  ],
  missile: [
    '........####',
    '.......#####',
    '......######',
    '.....######.',
    '.##.######..',
    '.########...',
    '..######....',
    '..######....',
    '.########...',
    '.###..###...',
    '##.....##...',
    '#...........',
  ],
  hook: [
    '.####..####.',
    '.####..####.',
    '..###..###..',
    '..###..###..',
    '..###..###..',
    '..###..###..',
    '..###..###..',
    '..###..###..',
    '..########..',
    '...######...',
    '....####....',
    '............',
  ],
  wave: [
    '..########..',
    '.##......##.',
    '##..####..##',
    '#..##..##..#',
    '#.##....##.#',
    '#.#..##..#.#',
    '#.#..##..#.#',
    '#.##....##.#',
    '#..##..##..#',
    '##..####..##',
    '.##......##.',
    '..########..',
  ],
  laser: [
    '.....#......',
    '.#...#...#..',
    '..#..#..#...',
    '...#.#.#....',
    '....###.....',
    '############',
    '############',
    '....###.....',
    '...#.#.#....',
    '..#..#..#...',
    '.#...#...#..',
    '.....#......',
  ],
  ball: [
    '##..........',
    '.##.........',
    '..##........',
    '...##.###...',
    '....#######.',
    '....########',
    '...#########',
    '...#########',
    '...#########',
    '....########',
    '....#######.',
    '......####..',
  ],
};

export const CARGO_LOOKS: Readonly<Record<Cargo, { face: number; rim: number; sign: number }>> = {
  rockets: { face: M.kerbRed, rim: M.white, sign: M.white },
  repair: { face: M.green, rim: M.white, sign: M.white },
  mines: { face: M.yellow, rim: M.black, sign: M.black },
  boost: { face: M.blue, rim: M.white, sign: M.petalYellow },
  // black with a rim of gold: there is more in these
  flame: { face: M.coal, rim: M.petalYellow, sign: M.orange },
  saw: { face: M.coal, rim: M.petalYellow, sign: M.white },
  strike: { face: M.coal, rim: M.petalYellow, sign: M.signalRed },
  twister: { face: M.coal, rim: M.petalYellow, sign: M.sky },
  salvo: { face: M.coal, rim: M.petalYellow, sign: M.coral },
  glove: { face: M.coal, rim: M.petalYellow, sign: M.pink },
  missile: { face: M.coal, rim: M.petalYellow, sign: M.orange },
  hook: { face: M.coal, rim: M.petalYellow, sign: M.red },
  wave: { face: M.coal, rim: M.petalYellow, sign: M.white },
  laser: { face: M.coal, rim: M.petalYellow, sign: M.go },
  ball: { face: M.coal, rim: M.petalYellow, sign: M.chrome },
};

const N = 20;

/** A box with thick rims, its sign let into every side so that it can be read from any. */
export function cargo(what: Cargo): Volume {
  const v = new Volume(N, N, N);
  const { face, rim, sign } = CARGO_LOOKS[what];
  v.shape((x, y, z) => {
    const e = [Math.min(x, N - x), Math.min(y, N - y), Math.min(z, N - z)] as const;
    const edges = e.filter((d) => d < 3).length;
    // the corners taken off
    if (e[0] + e[1] + e[2] < 3.6) return 0;
    if (edges >= 2) return rim;
    if (e.some((d) => d < 1)) return 0;
    if (!e.some((d) => d < 2)) return e.some((d) => d < 4) ? face : 0;
    // which way up the sign is on each side: on the top it is read from the front
    const [u, w] =
      e[2] < 2
        ? [x, N - y]
        : e[1] < 2
          ? [y < N / 2 ? x : N - x, N - z]
          : [x < N / 2 ? N - y : y, N - z];
    return SIGNS[what][Math.floor(w) - 4]?.[Math.floor(u) - 4] === '#' ? sign : face;
  });
  return v;
}

/** A mine: a flat round tin with horns, a lamp in the middle that the game lights. */
export function mine(): Volume {
  const v = new Volume(17, 17, 8);
  v.shape((x, y, z) => {
    const r = Math.hypot(x - 8.5, y - 8.5);
    const out = z < 1 ? 7 : z < 4 ? 8 : z < 5 ? 7 : z < 6 ? 5 : 0;
    if (z > 6) return r < 1.6 ? M.steelDark : 0;
    if (r > out) return 0;
    if (within(z, 1, 4) && r > 7) {
      const a = (Math.atan2(y - 8.5, x - 8.5) / Math.PI) * 6 + 12;
      return a % 2 < 1 ? M.yellow : M.black;
    }
    return r < 2.4 && z > 5 ? M.steelDark : r > 5.4 ? M.gun : M.steelDark;
  });
  for (const [x, y] of [
    [3, 8],
    [13, 8],
    [8, 3],
    [8, 13],
  ] as const)
    v.box(x, y, 5, x + 1, y + 1, 7, M.steel);
  return v;
}

/** How high the lamps of a starting tower hang, and how big they are. */
export const LAMPS = { x: 5, y: -1, z: [58, 46, 34], size: 8 } as const;

/** A tower beside the line with three lamps one under the other, facing whoever looks at the race. */
export function tower(): Volume {
  const v = new Volume(18, 14, 78);
  v.shape((x, y, z) => {
    if (z < 6) return dice(x, y, z) > 0.93 ? M.stoneDark : M.stone;
    // four legs with braces, a panel in front for the lamps
    const leg = (x < 3 || x > 15) && (y < 3 || y > 11);
    if (z < 28) {
      if (leg) return M.steelDark;
      const k = z % 11;
      const brace = Math.abs((y < 2 || y > 12 ? x : y * 1.3) - k * 1.6) < 1;
      return brace && (x < 1 || x > 17 || y < 1 || y > 13) ? M.steel : 0;
    }
    if (z > 70) return 0;
    if (y < 3) {
      if (x < 1 || x > 17 || z > 69 || z < 29) return M.yellow;
      const lamp = LAMPS.z.some((l) => within(z, l - 1, l + LAMPS.size + 1));
      return lamp && within(x, 4, 14) ? M.seam : M.navy;
    }
    return leg || (y > 11 && z % 9 < 2) ? M.steelDark : 0;
  });
  // a chequered band round its top
  v.shape(
    (x, y, z, was) => {
      if (z < 70) return was;
      return (Math.floor(x / 3) + Math.floor(y / 3) + Math.floor(z / 4)) % 2 ? M.white : M.black;
    },
    [0, 0, 70, 18, 14, 78],
  );
  return v;
}
