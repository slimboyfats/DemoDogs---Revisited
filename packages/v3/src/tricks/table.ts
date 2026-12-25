import type { Make } from '../game/garage';

/** What there is to be done with a trick: each make has one, and no two the same. */
export type Kind =
  'rush' | 'darts' | 'spring' | 'kick' | 'trail' | 'plough' | 'gun' | 'throw' | 'roll' | 'bubble';

/** When there is somebody it would strike if it was let go now. The button lights up for that, and
 * those that nobody drives wait for it. */
export interface Use {
  /** How near they have to be, and how far off at the least. */
  readonly far: number;
  readonly least?: number;
  /** How far to the side of its nose at the most, in radians; or of its tail, if it goes off `back` there. */
  readonly off: number;
  readonly back?: boolean;
  /** How many cubes they should have on for one that nobody drives to think it worth it. */
  readonly has: number;
  /** From how near it is as good for what the others have at home, if it is. */
  readonly planet?: number;
  /** Seconds until it strikes: whoever is there by then as well. */
  readonly in?: number;
  /** How fast it gets to somebody, and for how many seconds it goes on: nobody who is off faster than
   * that, or too far off by then. */
  readonly fast?: number;
  readonly lasts?: number;
  /** It is as good for what is made of so many cubes and stands so near before it. */
  readonly things?: { readonly cubes: number; readonly far: number };
}

/** The trick of a make. */
export interface Row {
  readonly kind: Kind;
  /** What it is called, on its button and on the card of whoever has it. */
  readonly called: string;
  /** What it does, in one line that begins with that name. */
  readonly says: string;
  /** And whom to let it go at, told once as it could be for the first time. */
  readonly tip: string;
  /** What is drawn on the button, twelve blocks square, a row a string from the top. */
  readonly sign: readonly string[];
  /** Seconds until it is there again. This is what makes one make as good as another: a trick that wins
   * too many rounds takes longer. */
  readonly fills: number;
  readonly use: Use;
}

/** Everybody's own trick. */
export const TRICKS: Readonly<Record<Make, Row>> = {
  bruiser: {
    kind: 'rush',
    called: 'BULL RUSH',
    says: 'takes whoever is ahead on its horns, and throws them.',
    tip: 'whoever is ahead of you',
    sign: [
      '#..........#',
      '##........##',
      '##........##',
      '###......###',
      '.##########.',
      '..########..',
      '..#.####.#..',
      '..########..',
      '...######...',
      '...######...',
      '...#.##.#...',
      '....####....',
    ],
    fills: 13,
    use: { far: 760, least: 60, off: 0.9, has: 40, fast: 500, lasts: 1.9 },
  },
  skitter: {
    kind: 'spring',
    called: 'BIG BOUNCE',
    says: 'up it goes, and comes down on somebody.',
    tip: 'right onto someone',
    sign: [
      '.....##.....',
      '....####....',
      '...######...',
      '.....##.....',
      '..########..',
      '........##..',
      '..########..',
      '..##........',
      '..########..',
      '........##..',
      '..########..',
      '............',
    ],
    fills: 13,
    use: { far: 640, least: 70, off: 0.9, has: 40, planet: 560, fast: 700, lasts: 0.95 },
  },
  mule: {
    kind: 'kick',
    called: 'MULE KICK',
    says: 'swings round, and whoever is near gets two hooves.',
    tip: 'whoever is near you',
    sign: [
      '...######...',
      '.##########.',
      '.###....###.',
      '###......###',
      '###......###',
      '###......###',
      '###......###',
      '.###....###.',
      '.###....###.',
      '.###....###.',
      '####....####',
      '####....####',
    ],
    fills: 10,
    use: { far: 140, off: 3.2, has: 0, planet: 130, in: 0.16 },
  },
  tank: {
    kind: 'gun',
    called: 'BIG GUN',
    says: 'one great shell. Whoever it hits is somewhere else.',
    tip: 'at whoever is in the red corners',
    sign: [
      '.....##.....',
      '....####....',
      '...######...',
      '...######...',
      '..########..',
      '..########..',
      '............',
      '..########..',
      '..########..',
      '..########..',
      '............',
      '.##########.',
    ],
    fills: 13,
    use: { far: 1050, least: 70, off: 0.3, has: 40, planet: 560 },
  },
  puffer: {
    kind: 'bubble',
    called: 'BIG BUBBLE',
    says: 'everybody bounces off it, and nothing gets in.',
    tip: 'keeps them all off you',
    sign: [
      '....####....',
      '..##....##..',
      '.#........#.',
      '.#..##....#.',
      '#..##......#',
      '#..#.......#',
      '#..........#',
      '#..........#',
      '.#......#.#.',
      '.#.....##.#.',
      '..##....##..',
      '....####....',
    ],
    fills: 14,
    use: { far: 130, off: 3.2, has: 0, in: 0.3 },
  },
  wasp: {
    kind: 'darts',
    called: 'STING',
    says: 'darts off three times, right through whoever is there.',
    tip: 'three darts: point at someone',
    sign: [
      '............',
      '.#...#...#..',
      '.##..##..##.',
      '.###.###.###',
      '..###.###.##',
      '...###.###.#',
      '...###.###.#',
      '..###.###.##',
      '.###.###.###',
      '.##..##..##.',
      '.#...#...#..',
      '............',
    ],
    fills: 12,
    use: { far: 480, off: 0.75, has: 25, fast: 490, lasts: 1.2 },
  },
  streak: {
    kind: 'trail',
    called: 'FIRE TRAIL',
    says: 'off it goes, and the ground burns behind it.',
    tip: 'whoever is behind you',
    sign: [
      '......#.....',
      '.....##.....',
      '.....###....',
      '...#.####...',
      '..##.####.#.',
      '..#######.#.',
      '.###########',
      '.####..#####',
      '.###....####',
      '.###....###.',
      '..###..###..',
      '...######...',
    ],
    fills: 14,
    use: { far: 480, off: 0.8, back: true, has: 0 },
  },
  hauler: {
    kind: 'plough',
    called: 'BULLDOZER',
    says: 'nothing stops it, and all that is in the way flies.',
    tip: 'straight at them all',
    sign: [
      '............',
      '#...........',
      '##...#####..',
      '.##..#...#..',
      '.##..#...##.',
      '.##.########',
      '.##.########',
      '.##.########',
      '.###########',
      '##...######.',
      '#...#.#.#.##',
      '#....######.',
    ],
    fills: 15,
    use: {
      far: 620,
      off: 0.6,
      has: 25,
      planet: 560,
      fast: 420,
      lasts: 2.5,
      things: { cubes: 420, far: 380 },
    },
  },
  mech: {
    kind: 'throw',
    called: 'BIG THROW',
    says: 'leaps at somebody, lifts them up and throws them.',
    tip: 'whoever is near: point where they go',
    sign: [
      '....#####...',
      '..###...##..',
      '.##......##.',
      '.#........#.',
      '........####',
      '.........##.',
      '............',
      '#####.......',
      '#####.......',
      '#####.......',
      '#####.......',
      '#####.......',
    ],
    fills: 13,
    use: { far: 400, off: 1, has: 25, fast: 660, lasts: 0.55 },
  },
  bigpaw: {
    kind: 'roll',
    called: 'SQUASH',
    says: 'gets up high, and rolls over everybody.',
    tip: 'over whoever is there',
    sign: [
      '....####....',
      '..########..',
      '.###....###.',
      '.##..##..##.',
      '##..####..##',
      '##..####..##',
      '.##..##..##.',
      '.###....###.',
      '..########..',
      '....####....',
      '............',
      '############',
    ],
    fills: 15,
    use: {
      far: 620,
      off: 0.6,
      has: 0,
      fast: 400,
      lasts: 2.5,
      things: { cubes: 420, far: 380 },
    },
  },
};

/** The same by what they do. */
export const ROWS: ReadonlyMap<string, Row> = new Map(
  Object.values(TRICKS).map((r) => [r.kind, r]),
);
