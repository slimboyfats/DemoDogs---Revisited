import type { Beyond } from '../engine/afar';
import type { Area } from '../engine/area';
import { ENDS } from '../engine/cheers';
import { M } from '../engine/materials';
import { dice, waves } from '../models/kit';
import { FRAME } from '../models/screens';
import { BOARD, BOARDS } from '../models/stadium';
import { Box } from './box';
import { Course, type Corner, type Stand } from './course';
import type { Row } from './rows';
import { HALF } from './track';
import { Yard, type Spot as Stood } from './yard';

/**
 * What every arena has, whatever it looks like: a wide open pitch as long as eighty-seven cars, shut
 * in by boards, a home at each end of it, places to set out from, plates that fill the tank and
 * crates before the noses of those who begin. What stands on it and lies round it is its own
 * (arena.ts, moon.ts).
 *
 * Neither half may be the better one: whatever stands in one stands in the other, turned half round
 * about the middle.
 */

/** Where a team brings what it has gathered: a dome on the ground, its middle and its size. */
export interface Home {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

/** Where something hangs that is good to have: a weapon, or a tank full of boost. */
export interface Spot {
  readonly x: number;
  readonly y: number;
}

/** The two ways to play in an arena: two teams that each fill a dome, or everyone for themselves,
 * where what counts is what is on one's own vehicle when the time is up. */
export type Rules = 'teams' | 'solo';

/** How an arena is looked at: how far the eye looks down on it and how much it takes in, both in
 * degrees, and how much of the way up it goes along with somebody who jumps. */
export interface Looks {
  readonly tilt: number;
  readonly lens: number;
  readonly climbs: number;
}

/** What a world has that is an arena. */
export interface Arena {
  /** All there is of it, a multiple of 64 each way. */
  readonly whole: Area;
  /** How far off anything of it is kept, where it is too big for all of it to be (engine/kept.ts). */
  readonly sees?: number;
  readonly homes: readonly Home[];
  /** Where one's own vehicle stands while it is picked, those who play together beside it, and from
   * how far round its nose it is looked at: with the best there is to see behind it. */
  readonly poses: Stand & { readonly round: number };
  /** How far round the first of the places lies from which everyone for themselves sets out, where
   * that is another one than elsewhere (`around`). */
  readonly first?: number;
  /** How far a place lies inside of what shuts it in, less than nothing for one that is outside. */
  readonly inside: (x: number, y: number) => number;
  /** The land round it. */
  readonly beyond: Beyond;
  /** Where it is not looked at as the stadium is. */
  readonly looks?: Looks;
  /** The crates, and the plates with something for the tank; and cans for that in rows. */
  readonly crates: readonly Spot[];
  readonly pads: readonly Spot[];
  readonly rows: readonly Row[];
  /** Where a train crosses it from edge to edge: at this `x`, from `-y` to `y`; and another one where
   * that is turned half round. */
  readonly rails?: { readonly x: number; readonly y: number };
  /** A cat comes here to steal, in a flying saucer (game/burglar.ts). */
  readonly burgled?: boolean;
}

/** Which way one looks at a vehicle that stands there to be picked: 0 is up the map. */
export const looksAt = (a: number, round: number): number => -Math.PI / 2 - a - round;

export const WHOLE: Area = { x0: -2944, y0: -2432, x1: 2944, y1: 2432 };

/** Its edge, where the boards are: half its length and breadth, and how round its corners are. */
export interface Edge {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

/** How far outside of an edge a place lies, less than nothing inside of it. */
export const outside =
  (e: Edge) =>
  (x: number, y: number): number => {
    const u = Math.abs(x) - e.x + e.r;
    const v = Math.abs(y) - e.y + e.r;
    if (u > 0 && v > 0) return Math.hypot(u, v) - e.r;
    return Math.max(u, v) - e.r;
  };

/** The way that goes round it, its middle so far inside of the edge. */
export function lap(e: Edge, off: number): Course {
  const [x, y, r] = [e.x - off, e.y - off, e.r - off];
  const corners: readonly Corner[] = [
    [x, -y, r],
    [x, y, r],
    [-x, y, r],
    [-x, -y, r],
  ];
  return new Course(corners, HALF, 640, 400);
}

/** Where one is on the way round it after so many blocks, and which way that goes there: of a line so
 * far outside of the edge, straight, round a corner and so on, from the middle of its first side. */
export function ring(e: Edge, off: number): (far: number) => Stand {
  const [x, y, r] = [e.x + off, e.y + off, e.r + off];
  const bend = (r * Math.PI) / 2;
  const sides = [y - r, x - r, y - r, x - r].map((h) => h * 2);
  const all = sides.reduce((n, l) => n + l + bend, 0);
  return (far) => {
    let s = ((far % all) + all) % all;
    for (let q = 0; q < 4; q++) {
      const way = (q * Math.PI) / 2;
      const [c, d] = [Math.round(Math.cos(way)), Math.round(Math.sin(way))];
      const reach = q % 2 ? y : x;
      const long = sides[q]!;
      if (s < long) {
        const on = s - long / 2;
        return { x: c * reach - d * on, y: d * reach + c * on, a: way + Math.PI / 2 };
      }
      s -= long;
      if (s < bend) {
        const a = way + (s / bend) * (Math.PI / 2);
        const [sx, sy] = [q === 0 || q === 3 ? 1 : -1, q < 2 ? 1 : -1];
        return {
          x: sx * (x - r) + Math.cos(a) * r,
          y: sy * (y - r) + Math.sin(a) * r,
          a: a + Math.PI / 2,
        };
      }
      s -= bend;
    }
    return { x, y: 0, a: Math.PI / 2 };
  };
}

export const HOME = { x: 2130, r: 176 } as const;
export const HOMES: readonly Home[] = [-1, 1].map((k) => ({ x: k * HOME.x, y: 0, r: HOME.r }));

/** Where they set out who are all for themselves: about the middle, so far off it, looking there. There
 * are so many places, each with something before it to begin with, and so far round lies the first. */
const AROUND = { x: 2300, y: 1750, places: 8, first: 0.3 } as const;
export function around(
  k: number,
  first: number = AROUND.first,
): { x: number; y: number; a: number } {
  const a = k * Math.PI * 2 + first;
  const [x, y] = [Math.cos(a) * AROUND.x, Math.sin(a) * AROUND.y];
  return { x, y, a: Math.atan2(-y, -x) };
}
/** Which of these places one of so many has: they are as far apart as that goes. */
export const seat = (i: number, all: number): number =>
  Math.floor((i * AROUND.places) / all) / AROUND.places;

/** How far apart they hang where there are several side by side. */
const BESIDE = 66;

/** The same places in both halves; where a third number says so, that many side by side, across the
 * way to the middle. */
export function spots(l: readonly (readonly [x: number, y: number, n?: number])[]): Spot[] {
  return l.flatMap(([x, y, n = 1]) => {
    const far = Math.hypot(x, y);
    return Array.from({ length: n }, (_, i) => {
      const off = (i - (n - 1) / 2) * BESIDE;
      return { x: x - (y / far) * off, y: y + (x / far) * off };
    }).flatMap((p) => [p, { x: -p.x, y: -p.y }]);
  });
}

/** Five of something side by side, as on a die: enough for one to set off the next. */
export const FIVE = [
  [0, 0],
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
] as const;

// ---- the ground

/** A floor of this, so light: 0 to 1 is dark to bright among its own kind. */
export const of = (m: number, light: number): number =>
  m + (Math.max(0, Math.min(15, Math.floor(light * 16))) << 8);

/** Slabs of stone, laid in a pattern. */
export function slabs(x: number, y: number, roll: number, big = 10): number {
  const [a, b] = [Math.floor(x / big), Math.floor(y / big)];
  return of((a + b) & 1 ? M.paving : M.pavingDark, 0.25 + dice(a, b, 3) * 0.3 + roll * 0.2);
}

/** A road: tar, its edges white; `off`: how far from its middle, `along` for the dashes there. */
export function road(
  x: number,
  y: number,
  off: number,
  half: number,
  along: number,
  roll: number,
): number {
  if (off > half - 7) return of(M.line, 0.45 + roll * 0.3);
  if (off < 3.5 && Math.floor(along / 44) & 1) return of(M.line, 0.4 + roll * 0.3);
  // a little darker where the wheels go
  const lane = Math.max(0, 1 - Math.abs(off / half - 0.52) * 5);
  const soft = waves(x / 50, y / 50, 7);
  return of(M.tar, 0.4 + soft * 0.16 - lane * 0.16 + roll * 0.2);
}

/** How far inside of an oblong of this half size a place is. */
export const oblong = (u: number, v: number, w: number, h: number): number =>
  Math.min(w - Math.abs(u), h - Math.abs(v));

/** What is laid into the floor of a home: rays that all run to its middle, a round plate there, and in
 * that a bone across the way out, as this is where the golden one belongs. */
const INLAY = { rays: 16, plate: 88, rim: 7, cell: 6.5, on: 26 } as const;
const BONE = [
  '.###.........###.',
  '#####.......#####',
  '#################',
  '.###############.',
  '#################',
  '#####.......#####',
  '.###.........###.',
] as const;

/** The homes: a bold ring in the team's colour, and all within it so pale that who comes home there
 * is seen on it. 0 for a place that is in none of them. */
export function homely(x: number, y: number, roll: number): number {
  const s = x < 0 ? 1 : -1;
  // from its middle towards the pitch, and to the left of that
  const [u, v] = [HOME.x + s * x, s * y];
  const far = Math.hypot(u, v);
  if (far >= HOME.r + 16) return 0;
  if (far > HOME.r + 5) return of(M.line, 0.45 + roll * 0.3);
  const blue = x < 0;
  if (far > HOME.r - 20) return of(blue ? M.blue : M.orange, 0.4 + roll * 0.25);
  const [pale, deep] = blue ? [M.homeBlue, M.homeBlueDeep] : [M.homeOrange, M.homeOrangeDeep];
  const white = blue ? M.homeWhite : M.petalWhite;
  if (far > INLAY.plate) {
    if (far < INLAY.plate + INLAY.rim) return of(white, 0.5 + roll * 0.2);
    const ray = (Math.atan2(v, u) / Math.PI / 2 + 1) * INLAY.rays;
    return of(Math.floor(ray * 2) & 1 ? pale : white, 0.42 + roll * 0.2);
  }
  const { cell, on } = INLAY;
  const bone = BONE[Math.floor(3.5 - (u - on) / cell)]?.[Math.floor(8.5 - v / cell)] === '#';
  return of(bone ? white : deep, 0.42 + roll * 0.2);
}

/** The lines of a pitch: across its middle, round that, and before each home. */
export function lined(x: number, y: number): boolean {
  const mid = Math.hypot(x, y);
  const home = Math.hypot(Math.abs(x) - HOME.x, y);
  return Math.abs(x) < 5 || Math.abs(mid - 420) < 5 || mid < 20 || Math.abs(home - 560) < 5;
}

/** How far it is from the middle of a plate to its rim. */
const PLATE = 42;

/** Things by the square of 64 they are in, for what is asked of every block there is. */
export class Near<T extends { readonly x: number; readonly y: number }> {
  /** Which squares they reach into: sorted once somebody asks, as every page and every builder reads the
   * script of all the arenas, wherever they are. */
  private squares: (T[] | undefined)[] | null = null;

  constructor(
    private readonly all: () => readonly T[],
    private readonly reach: (t: T) => number,
  ) {}

  private sorted(): (T[] | undefined)[] {
    const squares = new Array<T[] | undefined>(128 * 128).fill(undefined);
    for (const t of this.all()) {
      const r = this.reach(t);
      for (let b = Math.floor((t.y - r) / 64); b <= Math.floor((t.y + r) / 64); b++)
        for (let a = Math.floor((t.x - r) / 64); a <= Math.floor((t.x + r) / 64); a++) {
          (squares[(b + 64) * 128 + a + 64] ??= []).push(t);
        }
    }
    return squares;
  }

  at(x: number, y: number): readonly T[] | undefined {
    const squares = (this.squares ??= this.sorted());
    return squares[(Math.floor(y / 64) + 64) * 128 + Math.floor(x / 64) + 64];
  }
}

/** The plates under what fills the tank, let into the ground: plain yellow in a white rim, as what is to be
 * seen is what hangs over them. */
export function plates(pads: readonly Spot[]): (x: number, y: number, roll: number) => number {
  const near = new Near(
    () => pads,
    () => PLATE,
  );
  return (x, y, roll) => {
    const l = near.at(x, y);
    if (!l) return 0;
    for (const p of l) {
      const r = Math.hypot(x - p.x, y - p.y) / PLATE;
      if (r > 1) continue;
      if (r > 0.86) return of(M.line, 0.5 + roll * 0.3);
      return of(r > 0.5 ? M.butter : M.petalYellow, 0.4 + roll * 0.2);
    }
    return 0;
  };
}

// ---- what stands on it

/** Crates right before the noses of those who set out, so far off, two rows of them or one: nobody
 * has to look for what it is all about. */
const FIRST = { teams: 440, solo: 350, apart: 47, behind: 42 } as const;

/** A place along the edge: where it is, and which way what stands there looks. */
type Along = [x: number, y: number, a: number];

/** The big screens stand so far behind the boards, and within so many blocks of one there is nothing
 * else. */
const SCREENS = { behind: 3, clear: 40 } as const;

export class Pitch extends Yard {
  /** Where a big screen stands, or whatever else there is only one thing for. */
  private readonly screened: Box[] = [];

  /** Nothing else is to stand there from now on. */
  protected keeps(b: Box): void {
    this.screened.push(b);
  }

  /** Whether that is in the way of a place. */
  protected behind(x: number, y: number, by: number = SCREENS.clear): boolean {
    return this.screened.some((b) => b.off(x, y) < by);
  }

  protected override put(name: string, x: number, y: number, a = 0, sink = 0, tag?: string): Stood {
    const s = super.put(name, x, y, a, sink, tag);
    if (this.behind(x, y)) this.laid.spots.pop();
    return s;
  }

  /** The flags on a stand are those of the home before it: along the sides there are none. */
  protected override terrace(k: number, x: number, y: number, a: number, r = 0): void {
    if (this.behind(x, y)) return;
    const { poles } = this.laid;
    const n = poles.length;
    super.terrace(k, x, y, a, r);
    if (Math.abs(x) < ENDS) poles.length = n;
    for (let i = n; i < poles.length; i++) poles[i] = { ...poles[i]!, home: true };
  }

  /** The big screens, before all else that stands along the edge: what is to stand where they are is
   * left out. One is over each home, `end` to the side of it, as a planet would hide it there; and one
   * is on each long side, `side` from the middle of that. */
  protected screens(e: Edge, name: string, end: number, side = 0): void {
    const { long, deep, foot, lamps } = FRAME;
    const off = BOARD.deep + SCREENS.behind + deep / 2;
    for (const [k, at, shows] of [
      [2, end, 0],
      [0, end, 1],
      [1, side, 2],
      [3, side, 2],
    ] as const) {
      const [x, y, a] = this.along(e, k, at, off);
      const box = new Box(x, y, a, long / 2, deep / 2);
      this.laid.scenery.push({ name: `screen-${name}`, x, y, z: 0, a });
      this.screened.push(box);
      const [u, v] = box.at(0, lamps - deep / 2);
      this.laid.screens.push({ x: u, y: v, z: foot, a, shows });
    }
  }
  /** The same in both halves. */
  protected both(name: string, x: number, y: number, a = 0, sink = 0): void {
    this.put(name, x, y, a, sink);
    this.put(name, -x, -y, a + Math.PI, sink);
  }

  /** Something `off` outside of the edge, `at` along its side `k`, 0 being the middle of that. */
  protected side({ x, y }: Edge, k: number, at: number, off: number): Along {
    const way = (k * Math.PI) / 2;
    const [c, s] = [Math.round(Math.cos(way)), Math.round(Math.sin(way))];
    const far = (k % 2 ? y : x) + off;
    return [c * far - s * at, s * far + c * at, way - Math.PI / 2];
  }

  /** The same round the corner after that side, by so much of it. */
  protected corner(e: Edge, k: number, t: number, off: number): Along {
    const way = (k + t) * (Math.PI / 2);
    const [sx, sy] = [k === 0 || k === 3 ? 1 : -1, k < 2 ? 1 : -1];
    const r = e.r + off;
    return [
      sx * (e.x - e.r) + Math.cos(way) * r,
      sy * (e.y - e.r) + Math.sin(way) * r,
      way - Math.PI / 2,
    ];
  }

  /** The same, `at` along a side, or on round the corner where it ends before that. */
  protected along(e: Edge, k: number, at: number, off: number): Along {
    const over = Math.abs(at) - (k % 2 ? e.x : e.y) + e.r;
    if (over <= 0) return this.side(e, k, at, off);
    const t = over / ((e.r * Math.PI) / 2);
    return at > 0 ? this.corner(e, k, t, off) : this.corner(e, (k + 3) % 4, 1 - t, off);
  }

  /** Boards all along the edge; those behind a home are its own. */
  protected boarded(e: Edge, rules: Rules): void {
    const each = BOARD.long + 1;
    const round = Math.floor((e.r * Math.PI) / 2 / each);
    const board = (i: number, [x, y, a]: Along): void => {
      const home = x < 0 ? 'board-blue' : 'board-orange';
      const own = rules === 'teams' && Math.abs(x) >= ENDS;
      this.put(own ? home : `board${i % BOARDS}`, x, y, a);
    };
    for (let k = 0; k < 4; k++) {
      const long = ((k % 2 ? e.x : e.y) - e.r) * 2;
      const n = Math.round(long / each);
      for (let i = 0; i < n; i++)
        board(i + k, this.side(e, k, ((i + 0.5) / n - 0.5) * long, BOARD.deep / 2));
      for (let i = 0; i < round; i++)
        board(i + k + 1, this.corner(e, k, (i + 0.5) / round, BOARD.deep / 2 + 1));
    }
  }

  /** Flags about the homes, where there are any. */
  protected flags(rules: Rules): void {
    if (rules === 'solo') this.laid.poles.length = 0;
    else
      for (const [k, h] of HOMES.entries())
        for (let i = 0; i < 8; i++) {
          const a = ((i + 0.5) / 8) * Math.PI * 2;
          const [x, y] = [h.x + Math.cos(a) * (h.r + 26), h.y + Math.sin(a) * (h.r + 26)];
          this.laid.poles.push({ look: (i + k) % 3, x, y, z: 0, own: dice(i, k, 4), home: true });
        }
  }

  /** The crates before those who set out, or what there is instead of them, and what bursts among
   * them; `from` is the arena's own `first`. */
  protected first(
    rules: Rules,
    small: readonly string[] = ['crate'],
    bursts = 'barrel-green',
    from?: number,
  ): void {
    const { teams, solo, apart, behind } = FIRST;
    const turned = (i: number, k: number): number => (dice(i, k, 6) - 0.5) * 0.5;
    const any = (i: number): string => small[i % small.length]!;
    if (rules === 'teams') {
      for (let i = 0; i < 9; i++) {
        const [row, y] = i < 5 ? [0, (i - 2) * apart] : [1, (i - 6.5) * apart];
        const name = i === 2 ? bursts : any(i);
        this.both(name, HOME.x - teams - row * behind, y, turned(i, 0));
      }
      return;
    }
    for (let k = 0; k < AROUND.places; k++) {
      const { x, y, a } = around(k / AROUND.places, from);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      // the same before those who begin face to face
      for (const i of [-1, 0, 1])
        this.put(
          any(i + (k % 4) + 1),
          x + c * solo - s * i * apart,
          y + s * solo + c * i * apart,
          a + turned(i, k),
        );
    }
  }
}
