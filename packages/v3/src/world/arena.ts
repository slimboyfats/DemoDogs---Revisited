import type { Beyond } from '../engine/afar';
import type { Area } from '../engine/area';
import { NOON, type Light } from '../engine/light';
import { M } from '../engine/materials';
import { normalize } from '../engine/math';
import type { Floor } from '../engine/plain';
import { cloud, dice, waves } from '../models/kit';
import { BEHIND, BEND, BOARD, BOARDS, depthOf, ROUND, TIER, TIERS } from '../models/stadium';
import { BUILT, HALL, LENGTHS } from '../models/town';
import { STAND } from '../models/trackside';
import { Course, type Corner } from './course';
import { LEVEL, type Ground } from './ground';
import { HALF } from './track';
import { Yard, type Laid, type Lie } from './yard';

/**
 * The arena: a stadium as long as eighty-seven cars, with a home at each end and a wide open lawn
 * between them. There is little on it, in few places, and all of it is there to be driven through:
 * two villages, halls of glass, fuel yards, car parks, building sites, avenues and stacks of crates.
 * What is knocked off things here is what everyone is after (game/bout.ts). It is seen from behind
 * one's own vehicle, so it is looked at from every side, and from one end of it to the other.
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

/** Where something hangs that is good to have: `big` for a weapon, or a tank full of boost. */
export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly big: boolean;
}

/** The two ways to play in an arena: two teams that each fill a dome, or everyone for themselves,
 * where what counts is what is on one's own vehicle when the time is up. */
export type Rules = 'teams' | 'solo';

/** What a world has that is an arena. */
export interface Arena {
  /** All there is of it, a multiple of 64 each way. */
  readonly whole: Area;
  /** How far off anything of it is kept, where it is too big for all of it to be (engine/kept.ts). */
  readonly sees?: number;
  readonly homes: readonly Home[];
  /** How far a place lies inside of what shuts it in, less than nothing for one that is outside. */
  readonly inside: (x: number, y: number) => number;
  /** The land round it. */
  readonly beyond: Beyond;
  /** The crates, and the plates with something for the tank. */
  readonly crates: readonly Spot[];
  readonly pads: readonly Spot[];
}

/** Its edge, where the boards are: half its length and breadth, and how round its corners are. Each
 * side is as long as a number of grandstands. */
const EDGE = { x: 2790, y: 2267, r: 909 } as const;
const SIDES = { long: 18, short: 13, each: 209 } as const;
const WHOLE: Area = { x0: -2944, y0: -2432, x1: 2944, y1: 2432 };

/** The road that goes round it: how far its middle is from the edge, and half its width. */
const LAP = { off: 114, half: 84 } as const;
const [LONG, WIDE, TURN] = [EDGE.x - LAP.off, EDGE.y - LAP.off, EDGE.r - LAP.off];
const CORNERS: readonly Corner[] = [
  [LONG, -WIDE, TURN],
  [LONG, WIDE, TURN],
  [-LONG, WIDE, TURN],
  [-LONG, -WIDE, TURN],
];
export const arenaCourse = (): Course => new Course(CORNERS, HALF, 640, 400);

const HOME = { x: 2130, r: 176 } as const;
const HOMES: readonly Home[] = [-1, 1].map((k) => ({ x: k * HOME.x, y: 0, r: HOME.r }));

/** Where they set out who are all for themselves: about the middle, so far off it, looking there. */
const AROUND = { x: 2300, y: 1750 } as const;
export function around(k: number): { x: number; y: number; a: number } {
  const a = k * Math.PI * 2 + 0.3;
  const [x, y] = [Math.cos(a) * AROUND.x, Math.sin(a) * AROUND.y];
  return { x, y, a: Math.atan2(-y, -x) };
}

/** How far outside of the edge a place lies, less than nothing inside of it. */
function out(x: number, y: number): number {
  const u = Math.abs(x) - EDGE.x + EDGE.r;
  const v = Math.abs(y) - EDGE.y + EDGE.r;
  if (u > 0 && v > 0) return Math.hypot(u, v) - EDGE.r;
  return Math.max(u, v) - EDGE.r;
}

/** The same places in both halves. */
function spots(big: boolean, l: readonly (readonly [number, number])[]): Spot[] {
  return l.flatMap(([x, y]) => [
    { x, y, big },
    { x: -x, y: -y, big },
  ]);
}

// ---- where things are in one half of it; the other has the same, turned

/** Two rows of houses with a lane between them. */
const VILLAGE = { x: 980, y: 760, row: 124, gap: 205 } as const;
/** A hall of glass, to be driven through from end to end. */
const GLASS = { x: 1080, y: -820 } as const;
/** Tanks and barrels: whoever drives into one sets them all off. */
const FUEL = { x: 2050, y: -1330 } as const;
const PARK = { x: 2040, y: 1370, row: 64, bay: 90 } as const;
/** A crane among crates. */
const SITE = { x: 950, y: 1720, r: 185 } as const;
/** Trees on both sides of a path. */
const AVENUE = { x: 900, y: -1720, row: 78, gap: 160, n: 5 } as const;
/** Crates and barrels, side by side; and trees, three and three. */
const STACKS = [
  [500, 340],
  [500, -340],
  [1610, 470],
  [1610, -470],
] as const;
const GROVES = [
  [420, 1180],
  [420, -1230],
  [1560, 1130],
  [1520, -1290],
] as const;

/** Crates right before the noses of those who set out, so far off, two rows of them or one: nobody
 * has to look for what it is all about. */
const FIRST = { teams: 440, solo: 350, apart: 47, behind: 42 } as const;

/** Where the tank is filled up: all of it in the corners of the road that goes round and in the
 * middle of its long sides, some of it on the way from one place to the next. */
const BIG_PADS = [
  [2443, 1920],
  [2443, -1920],
  [0, 2153],
] as const;
const SMALL_PADS = [
  [420, 0],
  [840, 0],
  [1260, 0],
  [VILLAGE.x - 400, VILLAGE.y],
  [VILLAGE.x + 400, VILLAGE.y],
  [GLASS.x - 320, GLASS.y],
  [GLASS.x + 320, GLASS.y],
  [AVENUE.x - 470, AVENUE.y],
  [AVENUE.x + 470, AVENUE.y],
  [PARK.x - 340, PARK.y],
  [2360, 420],
  [2360, -420],
  [2676, 700],
  [2676, -700],
  [1300, 2153],
  [1300, -2153],
  [0, 850],
  [0, 1500],
] as const;
/** How far it is from the middle of a plate to its rim. */
const PLATES = { small: 23, big: 42 } as const;

export const ARENA: Arena = {
  whole: WHOLE,
  sees: 640,
  homes: HOMES,
  inside: (x, y) => -4 - out(x, y),
  beyond: beyond(),
  crates: spots(true, [
    [0, 420],
    [1560, 0],
    [VILLAGE.x, VILLAGE.y],
    [GLASS.x, GLASS.y - 260],
    [2443, 850],
    [2443, -850],
    [PARK.x - 620, PARK.y + 200],
  ]),
  pads: [...spots(true, BIG_PADS), ...spots(false, SMALL_PADS)],
};

/** A bright morning, the sun high enough to leave no side of the arena in the shade. */
export const ARENA_DAY: Light = {
  ...NOON,
  from: normalize([-0.56, -0.5, 0.98]),
  sun: [1, 0.94, 0.82],
};

// ---- the ground

/** A floor of this, so light: 0 to 1 is dark to bright among its own kind. */
const of = (m: number, light: number): number =>
  m + (Math.max(0, Math.min(15, Math.floor(light * 16))) << 8);

/** Slabs of stone, laid in a pattern. */
function slabs(x: number, y: number, roll: number, big = 10): number {
  const [a, b] = [Math.floor(x / big), Math.floor(y / big)];
  return of((a + b) & 1 ? M.paving : M.pavingDark, 0.25 + dice(a, b, 3) * 0.3 + roll * 0.2);
}

/** A road: tar, its edges white; `off`: how far from its middle, `along` for the dashes there. */
function road(
  x: number,
  y: number,
  off: number,
  half: number,
  along: number,
  roll: number,
): number {
  if (off > half - 7) return of(M.line, 0.45 + roll * 0.3);
  if (off < 3.5 && Math.floor(along / 44) & 1) return of(M.line, 0.4 + roll * 0.3);
  const worn = waves(x / 34, y / 34, 7) * 0.6 + waves(x / 9, y / 9, 8) * 0.4;
  return of(worn + roll * 0.22 > 0.86 ? M.tarWorn : M.tar, 0.22 + worn * 0.24 + roll * 0.25);
}

/** How far inside of an oblong of this half size a place is. */
const within = (u: number, v: number, w: number, h: number): number =>
  Math.min(w - Math.abs(u), h - Math.abs(v));

/** What the ground is where something stands on it: where that is lawn, what is told as 0. `x`, `y`
 * are of the half that is described; `roll` is a number of the place's own. */
function floors(x: number, y: number, roll: number): number {
  // the village: slabs, and a road through it
  let [u, v] = [x - VILLAGE.x, y - VILLAGE.y];
  let deep = within(u, v, 316, 196);
  if (deep > 0) {
    if (deep < 9) return of(M.stoneLight, 0.45 + roll * 0.25);
    return Math.abs(v) < 40 ? road(x, y, Math.abs(v), 40, Math.abs(u), roll) : slabs(x, y, roll);
  }
  // about the hall of glass: broad slabs
  [u, v] = [x - GLASS.x, y - GLASS.y];
  deep = within(u, v, 216, 124);
  if (deep > 0) return deep < 9 ? of(M.stoneLight, 0.5) : slabs(x, y, roll, 16);
  // where cars are parked: tar with white bays
  [u, v] = [x - PARK.x, y - PARK.y];
  deep = within(u, v, 214, 122);
  if (deep > 0) {
    if (deep < 7) return of(M.stoneLight, 0.4 + roll * 0.3);
    const bay = Math.abs(((u + PARK.bay * 8) % PARK.bay) - 0) < 3 && Math.abs(v) > 26;
    if (bay && Math.abs(v) < 104) return of(M.line, 0.4 + roll * 0.3);
    return of(M.tar, 0.25 + waves(x / 30, y / 30, 3) * 0.3 + roll * 0.2);
  }
  // the fuel yard: concrete, a warning about its edge
  [u, v] = [x - FUEL.x, y - FUEL.y];
  deep = within(u, v, 246, 142);
  if (deep > 0) {
    if (deep < 13)
      return of((Math.floor((x + y) / 12) & 1) === 0 ? M.yellow : M.black, 0.4 + roll * 0.25);
    const slab = (u + 480) % 48 < 1 || (v + 480) % 48 < 1;
    return of(slab ? M.stoneDark : M.stone, 0.32 + waves(x / 22, y / 22, 9) * 0.25 + roll * 0.2);
  }
  // the building site: trodden earth
  const rough = waves(x / 40, y / 40, 13) * 46;
  if (Math.hypot(x - SITE.x, y - SITE.y) < SITE.r + rough) {
    const wet = waves(x / 26, y / 26, 14) + roll * 0.15;
    return of(wet > 0.72 ? M.dirtDark : wet > 0.3 ? M.dirt : M.sand, 0.3 + roll * 0.35);
  }
  // the path between the trees
  [u, v] = [x - AVENUE.x, y - AVENUE.y];
  deep = within(u, v, AVENUE.gap * 2.5, 34 + waves(x / 50, 0, 15) * 8);
  if (deep > 0) return of(deep < 4 ? M.dirt : M.sand, 0.4 + roll * 0.35);
  return 0;
}

/** The plates under what fills the tank, let into the ground: steel in a rim of black and yellow.
 * They are looked up by the square of 64 a place is in, as this is asked of every block there is. */
const plates = new Map<number, Spot[]>();
const squareOf = (x: number, y: number): number =>
  (Math.floor(y / 64) + 64) * 128 + Math.floor(x / 64) + 64;
for (const p of ARENA.pads) {
  const r = p.big ? PLATES.big : PLATES.small;
  const seen = new Set<number>();
  for (const dx of [-r, 0, r]) for (const dy of [-r, 0, r]) seen.add(squareOf(p.x + dx, p.y + dy));
  for (const k of seen) plates.set(k, [...(plates.get(k) ?? []), p]);
}
function plate(x: number, y: number, roll: number): number {
  for (const p of plates.get(squareOf(x, y)) ?? []) {
    const r = Math.hypot(x - p.x, y - p.y) / (p.big ? PLATES.big : PLATES.small);
    if (r > 1) continue;
    if (r > 0.94) return of(M.steelDark, 0.4 + roll * 0.3);
    if (r > 0.72) {
      const turn = (Math.atan2(y - p.y, x - p.x) / Math.PI + 1) * (p.big ? 14 : 8);
      return of((turn + r * 2) % 2 < 1 ? M.petalYellow : M.coal, 0.4 + roll * 0.3);
    }
    if (r > 0.66) return of(M.chrome, 0.5 + roll * 0.2);
    return of(((x >> 2) + (y >> 2)) & 1 ? M.steel : M.steelDark, 0.4 + roll * 0.3);
  }
  return 0;
}

/** What the ground is made of at a place: one sum for what is near and for what is far off. */
export const arenaFloor: Floor = (px, py) => {
  const [x, y] = [Math.floor(px) + 0.5, Math.floor(py) + 0.5];
  const roll = dice(x, y);
  const pad = plate(x, y, roll);
  if (pad) return pad;
  const edge = out(x, y);
  if (edge > -LAP.off + LAP.half + 6) return slabs(x, y, roll);
  const lap = Math.abs(edge + LAP.off);
  if (lap < LAP.half) return road(x, y, lap, LAP.half, Math.abs(x) + Math.abs(y), roll);
  // the homes: rings in the team's colour
  const home = Math.hypot(Math.abs(x) - HOME.x, y);
  if (home < HOME.r + 16) {
    const team = x < 0 ? M.blue : M.orange;
    if (home > HOME.r + 5) return of(M.line, 0.45 + roll * 0.3);
    if (home > HOME.r - 6) return of(team, 0.35 + roll * 0.35);
    const ring = Math.floor(home / 21) & 1;
    return of(ring ? M.paving : x < 0 ? M.sky : M.coral, 0.32 + roll * 0.36);
  }
  // what is the same in both halves, turned
  const made = x < 0 ? floors(-x, -y, roll) : floors(x, y, roll);
  if (made) return made;
  // the lines of a pitch: across its middle, round that, and before each home
  const mid = Math.hypot(x, y);
  if (Math.abs(x) < 5 || Math.abs(mid - 420) < 5 || mid < 20 || Math.abs(home - 560) < 5)
    return of(M.line, 0.45 + roll * 0.25);
  // mown in broad bands
  const soft = waves(x / 60, y / 60, 5);
  const band = Math.floor((x + 4096) / 160) & 1;
  return of(band ? M.grassLight : M.grass, 0.26 + band * 0.12 + soft * 0.18 + roll * 0.14);
};

const SOFT: ReadonlySet<number> = new Set([M.grass, M.grassLight, M.grassDark, M.dirt, M.dirtDark]);

export const arenaGround = (): Ground => (x0, y0, p) => {
  const { n, top, shade, tall, under } = p;
  p.height.fill(LEVEL);
  p.crust.fill(3);
  p.deep.fill(M.dirtDark);
  p.stem = p.root = M.grass;
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < n; i++, k++) {
      const [x, y] = [x0 + i, y0 + j];
      const f = arenaFloor(x, y);
      const m = f & 255;
      top[k] = m;
      shade[k] = f >> 8;
      under[k] = SOFT.has(m) ? M.dirt : M.sand;
      tall[k] = 0;
    }
};

// ---- what stands on it

export const layArena =
  (rules: Rules) =>
  (course: Course, land: Lie): Laid =>
    new Stadium(course, land, rules).laid;

class Stadium extends Yard {
  constructor(course: Course, land: Lie, rules: Rules) {
    super(course, land);
    this.ring();
    this.village();
    this.yards();
    this.green();
    this.stacks();
    this.first(rules);
    for (const [k, h] of HOMES.entries())
      for (let i = 0; i < 8; i++) {
        const a = ((i + 0.5) / 8) * Math.PI * 2;
        const [x, y] = [h.x + Math.cos(a) * (h.r + 26), h.y + Math.sin(a) * (h.r + 26)];
        this.laid.poles.push({ look: (i + k) % 3, x, y, z: 0, own: dice(i, k, 4) });
      }
  }

  /** The same in both halves. */
  private both(name: string, x: number, y: number, a = 0, sink = 0): void {
    this.put(name, x, y, a, sink);
    this.put(name, -x, -y, a + Math.PI, sink);
  }

  /** Boards along the edge, stands behind them, and the tiers over those: `n` of them follow one
   * another along each side and round each corner. */
  private ring(): void {
    const [lx, ly] = [EDGE.x - EDGE.r, EDGE.y - EDGE.r];
    /** Something `off` outside of the edge, `at` along a side, 0 being its middle, or round a corner
     * by so much of it. */
    const side = (k: number, at: number, off: number): [number, number, number] => {
      const way = (k * Math.PI) / 2;
      const [c, s] = [Math.round(Math.cos(way)), Math.round(Math.sin(way))];
      const far = (k % 2 ? EDGE.y : EDGE.x) + off;
      return [c * far - s * at, s * far + c * at, way - Math.PI / 2];
    };
    const corner = (k: number, t: number, off: number): [number, number, number] => {
      const way = (k + t) * (Math.PI / 2);
      const [sx, sy] = [k === 0 || k === 3 ? 1 : -1, k < 2 ? 1 : -1];
      const r = EDGE.r + off;
      return [sx * lx + Math.cos(way) * r, sy * ly + Math.sin(way) * r, way - Math.PI / 2];
    };
    const { scenery } = this.laid;
    /** How far the front of the stands is from the edge: in a corner, where they are straight. */
    const front = BEND - EDGE.r;
    let seats = 0;
    for (let k = 0; k < 4; k++) {
      const n = k % 2 ? SIDES.long : SIDES.short;
      const long = n * SIDES.each;
      const boards = Math.round(long / (BOARD.long + 1));
      for (let i = 0; i < boards; i++) {
        const [x, y, a] = side(k, ((i + 0.5) / boards - 0.5) * long, BOARD.deep / 2);
        this.put(`board${(i + k) % BOARDS}`, x, y, a);
      }
      const round = 9;
      for (let i = 0; i < round; i++) {
        const [x, y, a] = corner(k, (i + 0.5) / round, BOARD.deep / 2 + 1);
        this.put(`board${(i + k + 1) % BOARDS}`, x, y, a);
      }
      for (let i = 0; i < n + ROUND; i++) {
        const bend = i >= n;
        const at = (off: number): [number, number, number] =>
          bend
            ? corner(k, (i - n + 0.5) / ROUND, front + off)
            : side(k, ((i + 0.5) / n - 0.5) * long, front + off);
        this.terrace(seats++, ...at(STAND.deep / 2), bend ? BEND : 0);
        const team = at(0)[0] < 0 ? 'blue' : 'orange';
        for (const [name, t] of Object.entries(TIERS)) {
          // the ends are open: one sees the mountains over them
          if (name === 'top' && (bend || k % 2 === 0)) continue;
          const [x, y, a] = at(t.at + (depthOf(t) * TIER) / 2);
          scenery.push({
            name: `tier-${name}-${team}${bend ? '-bend' : ''}`,
            x,
            y,
            z: t.from * TIER,
            a,
          });
        }
      }
      const [x, y, a] = corner(k, 0.5, BEHIND + depthOf(TIERS.low) * TIER + 60);
      scenery.push({ name: 'mast', x, y, z: 0, a });
    }
  }

  /** Six houses along a lane, and the hall of glass. */
  private village(): void {
    const { x, y, row, gap } = VILLAGE;
    for (const [i, house] of [2, 6, 11, 3, 8, 1].entries()) {
      const up = i < 3 ? 1 : -1;
      this.both(`house${house}`, x + ((i % 3) - 1) * gap, y + up * row, up > 0 ? 0 : Math.PI, 1);
    }
    for (let i = 0; i + 1 < LENGTHS.length; i++) {
      const u = (LENGTHS[i]! + LENGTHS[i + 1]! - HALL.long) * (BUILT.hall / 2);
      this.both(`hall${i}`, GLASS.x + u, GLASS.y);
    }
  }

  /** The fuel yard, the car park and the building site. */
  private yards(): void {
    for (let i = 0; i < 4; i++) this.both('fuel', FUEL.x - 123 + i * 82, FUEL.y, 1.571);
    for (let i = 0; i < 10; i++)
      this.both('barrel-red', FUEL.x - 164 + (i % 5) * 82, FUEL.y + (i < 5 ? 84 : -84), i);
    for (const k of [-1, 1]) this.both('tnt', FUEL.x + k * 205, FUEL.y, 0.2 * k);
    for (let i = 0; i < 8; i++) {
      const up = i < 4 ? 1 : -1;
      const u = PARK.x + ((i % 4) - 1.5) * PARK.bay;
      this.both(`parked${(i * 5) % 6}`, u, PARK.y + up * PARK.row, up * 1.571);
    }
    const { x, y } = SITE;
    this.both('crane', x, y - 40, 0.35, 1);
    for (let i = 0; i < 8; i++)
      this.both(i % 4 === 2 ? 'tnt' : 'crate', x - 105 + (i % 4) * 62, y + 50 + (i >> 2) * 44, i);
  }

  /** The avenue, and trees by themselves on the lawn. */
  private green(): void {
    const { x, y, row, gap, n } = AVENUE;
    for (let i = 0; i < n * 2; i++) {
      const up = i < n ? 1 : -1;
      this.both(`tree${(i * 5) % 6}`, x + ((i % n) - (n - 1) / 2) * gap, y + up * row, i);
    }
    for (const [k, [u, v]] of GROVES.entries())
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + k;
        const name = k & 1 ? `pine${(i + k) % 4}` : `tree${(i + k) % 6}`;
        this.both(name, u + Math.cos(a) * 46, v + Math.sin(a) * 46, i);
      }
  }

  /** Crates in rows, and what sets them off in the middle. */
  private stacks(): void {
    const l = ['crate', 'barrel-red', 'crate', 'crate', 'tnt', 'crate', 'crate', 'barrel-green'];
    for (const [k, [x, y]] of STACKS.entries())
      for (const [i, name] of l.entries())
        this.both(name, x - 60 + (i % 4) * 40, y - 20 + (i >> 2) * 40, (dice(k, i) - 0.5) * 0.5);
  }

  /** The crates before those who set out. */
  private first(rules: Rules): void {
    const { teams, solo, apart, behind } = FIRST;
    const turned = (i: number, k: number): number => (dice(i, k, 6) - 0.5) * 0.5;
    if (rules === 'teams')
      for (let i = 0; i < 9; i++) {
        const [row, y] = i < 5 ? [0, (i - 2) * apart] : [1, (i - 6.5) * apart];
        const name = i === 2 ? 'barrel-green' : 'crate';
        this.both(name, HOME.x - teams - row * behind, y, turned(i, 0));
      }
    else
      for (let k = 0; k < 8; k++) {
        const { x, y, a } = around(k / 8);
        const [c, s] = [Math.cos(a), Math.sin(a)];
        for (const i of [-1, 0, 1])
          this.put(
            'crate',
            x + c * solo - s * i * apart,
            y + s * solo + c * i * apart,
            a + turned(i, k),
          );
      }
  }
}

/** Woods out to mountains with snow on them. */
function beyond(): Beyond {
  const size = 56;
  /** How far off the arena a place is. */
  const off = (x: number, y: number): number =>
    Math.hypot(Math.max(Math.abs(x) - WHOLE.x1, 0), Math.max(Math.abs(y) - WHOLE.y1, 0));
  const high = (x: number, y: number): number => {
    const f = Math.max(0, off(x, y) - 900) / 5200;
    const hill = cloud(x / 2300, y / 2300, 3) * 0.7 + cloud(x / 820, y / 820, 4) * 0.3;
    return Math.floor((Math.min(1, f * f * 1.4) * (500 + Math.max(0, hill - 0.3) * 4200)) / size);
  };
  const boxes: (readonly [number, number, number, number, number, number, number])[] = [];
  const step = size * 3;
  const reach = 4200;
  for (let y = WHOLE.y0 - reach; y < WHOLE.y1 + reach; y += step)
    for (let x = WHOLE.x0 - reach; x < WHOLE.x1 + reach; x += step) {
      const [a, b] = [Math.floor(x / step), Math.floor(y / step)];
      if (off(x, y) < 500 || high(x, y) > 9) continue;
      if (cloud(x / 1100, y / 1100, 9) + dice(a, b, 3) * 0.35 < 0.72) continue;
      const m = [M.leaf, M.pine, M.pine, M.leafDark][Math.floor(dice(a, b, 4) * 4)]!;
      const [i, j] = [
        Math.floor((x + dice(a, b, 1) * step) / size) * size,
        Math.floor((y + dice(a, b, 2) * step) / size) * size,
      ];
      boxes.push([i, j, 0, 1, 1, 2 + Math.floor(dice(a, b, 5) * 2), m]);
    }
  return {
    inner: WHOLE,
    // as high as one flies, and the eye over that
    eyes: 520,
    out: 9000,
    size,
    haze: { from: 900, over: 9500 },
    land: (x, y) => {
      const h = high(x, y);
      const tone = 0.15 + cloud(x / 500, y / 500, 6) * 0.7;
      const rock = 11 + tone * 7;
      if (h > 20 + tone * 8) return [h, M.white];
      if (h > rock) return [h, tone > 0.5 ? M.stone : M.stoneDark];
      return [h, tone > 0.6 ? M.grassLight : tone < 0.36 ? M.grassDark : M.grass];
    },
    boxes,
  };
}
