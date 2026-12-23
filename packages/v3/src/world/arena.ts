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
 * The arena: a stadium as long as eighty-seven cars, with a home at each end and a small country
 * between them to be blown to bits: a town about its middle, two villages, halls of glass, fuel
 * yards, car parks, a building site and woods. What is knocked off things here is what everyone is
 * after (game/bout.ts). It is seen from behind one's own vehicle, so it is looked at from every
 * side, and from one end of it to the other.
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

/** Where the tank is filled up: all of it in the corners of the road that goes round and in the
 * middle of its long sides, some of it along the streets and over the lawns. */
const BIG_PADS = [
  [2443, 1920],
  [2443, -1920],
  [0, 2153],
] as const;
const SMALL_PADS = [
  [560, 0],
  [860, 0],
  [1440, 0],
  [0, 620],
  [0, 960],
  [1150, 640],
  [1150, -640],
  [2676, 700],
  [2676, -700],
  [1800, 2153],
  [1800, -2153],
  [760, 2153],
  [760, -2153],
  [600, 900],
  [600, -900],
  [1640, 980],
  [1640, -980],
  [2360, 760],
  [2360, -760],
  [560, 1560],
  [560, -1560],
] as const;
/** How far it is from the middle of a plate to its rim. */
const PLATES = { small: 23, big: 42 } as const;

export const ARENA: Arena = {
  whole: WHOLE,
  sees: 640,
  homes: HOMES,
  inside: (x, y) => -4 - out(x, y),
  beyond: beyond(),
  crates: [
    ...spots(true, [
      [128, 0],
      [0, 128],
      [1150, 210],
      [1150, -210],
      [1110, 1000],
      [1110, -1080],
      [2010, 1100],
      [1690, -1340],
      [170, 1340],
      [2443, 600],
      [1300, 2153],
    ]),
    ...spots(false, [
      [760, 560],
      [760, -560],
      [1800, 640],
      [1800, -640],
      [400, 1750],
      [2676, 0],
    ]),
  ],
  pads: [...spots(true, BIG_PADS), ...spots(false, SMALL_PADS)],
};

/** A bright morning, the sun high enough to leave no side of the arena in the shade. */
export const ARENA_DAY: Light = {
  ...NOON,
  from: normalize([-0.56, -0.5, 0.98]),
  sun: [1, 0.94, 0.82],
};

// ---- the ground

/** The middles of what lies in one half of it; the other has the same, turned. */
const VILLAGE = { x: 1150, y: 0 } as const;
const GLASS = { x: 1110, y: 1180 } as const;
const FUEL = { x: 1110, y: -1250 } as const;
const PARK = { x: 2010, y: 1340 } as const;
const GROVE = { x: 2020, y: -1340, r: 360 } as const;
const SITE = { x: 0, y: 1520 } as const;
/** Half the width of the streets, and of the walks beside them. */
const STREET = { half: 46, walk: 66 } as const;
const PLAZA = 300;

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

/** What the ground is at a place of the lawn and the quarters on it: where that is lawn, what is
 * told as 0. `x`, `y` are of the half that is described; `roll` is a number of the place's own. */
function quarter(x: number, y: number, roll: number): number {
  // where cars are parked: tar with white bays
  let [u, v] = [Math.abs(x - PARK.x), Math.abs(y - PARK.y)];
  if (u < 300 && v < 236) {
    if (u > 292 || v > 228) return of(M.stoneLight, 0.4 + roll * 0.3);
    const row = (y - PARK.y + 236) % 118;
    const bay = (x - PARK.x + 300) % 62;
    if (row < 74 && bay < 3) return of(M.line, 0.4 + roll * 0.3);
    return of(M.tar, 0.25 + waves(x / 30, y / 30, 3) * 0.3 + roll * 0.25);
  }
  // about the halls of glass: broad slabs
  [u, v] = [Math.abs(x - GLASS.x), Math.abs(y - GLASS.y)];
  if (u < 330 && v < 210) return u > 320 || v > 200 ? of(M.stoneLight, 0.5) : slabs(x, y, roll, 16);
  // the fuel yard: concrete, a warning about its edge
  [u, v] = [Math.abs(x - FUEL.x), Math.abs(y - FUEL.y)];
  if (u < 330 && v < 220) {
    if (u > 316 || v > 206)
      return of((Math.floor((x + y) / 12) & 1) === 0 ? M.yellow : M.black, 0.4 + roll * 0.3);
    const slab = (x - FUEL.x + 400) % 48 < 1 || (y - FUEL.y + 400) % 48 < 1;
    return of(slab ? M.stoneDark : M.stone, 0.3 + waves(x / 22, y / 22, 9) * 0.3 + roll * 0.25);
  }
  // the building site: trodden earth
  const rough = waves(x / 26, y / 26, 13) * 60;
  if (Math.abs(x - SITE.x) < 270 + rough && Math.abs(Math.abs(y) - SITE.y) < 190 + rough) {
    const wet = waves(x / 18, y / 18, 14) + roll * 0.2;
    return of(wet > 0.72 ? M.dirtDark : wet > 0.34 ? M.dirt : M.sand, 0.25 + roll * 0.5);
  }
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

/** Whether a place is in the woods, where grass grows as it likes: how far in, less than nothing
 * outside. */
const wild = (x: number, y: number): number =>
  GROVE.r + waves(x / 60, y / 60, 21) * 90 - Math.hypot(x - GROVE.x, y - GROVE.y);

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
  const mid = Math.hypot(x, y);
  const [ax, ay] = [Math.abs(x), Math.abs(y)];
  // the square in the middle
  if (mid < PLAZA) {
    if (mid > PLAZA - 9) return of(M.stoneLight, 0.45 + roll * 0.3);
    if (Math.floor(mid / 36) & 1)
      return of(M.cobble, 0.2 + ((((x >> 2) + (y >> 2)) & 1) as number) * 0.25 + roll * 0.3);
    return slabs(x, y, roll);
  }
  // the streets: from home to home, across the middle, and through the villages
  if (ay < STREET.walk && ax < HOME.x)
    return ay < STREET.half ? road(x, y, ay, STREET.half, ax, roll) : slabs(x, y, roll);
  if (ax < STREET.walk && ay < SITE.y - 170)
    return ax < STREET.half ? road(x, y, ax, STREET.half, ay, roll) : slabs(x, y, roll);
  const [u, v] = x < 0 ? [-x, -y] : [x, y];
  const lane = Math.abs(u - VILLAGE.x);
  if (lane < 48 && v < GLASS.y - 200 && v > FUEL.y + 210)
    return lane < 34 ? road(x, y, lane, 34, ay, roll) : slabs(x, y, roll);
  const made = quarter(u, v, roll);
  if (made) return made;
  // the lines of a pitch
  if (Math.abs(mid - 640) < 4 || Math.abs(home - 540) < 4) return of(M.line, 0.4 + roll * 0.3);
  const soft = waves(x / 34, y / 34, 5);
  if (wild(u, v) > 0)
    return of(soft > 0.6 ? M.grassDark : M.grass, 0.15 + soft * 0.35 + roll * 0.3);
  // mown in broad bands
  const band = Math.floor((x + 4096) / 128) & 1;
  return of(band ? M.grassLight : M.grass, 0.22 + band * 0.12 + soft * 0.3 + roll * 0.2);
};

const SOFT: ReadonlySet<number> = new Set([M.grass, M.grassLight, M.grassDark, M.dirt, M.dirtDark]);
const FLOWERS = [M.white, M.yellow, M.pink, M.red] as const;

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
      if (m !== M.grass && m !== M.grassDark) continue;
      const deep = wild(...((x < 0 ? [-x, -y] : [x, y]) as [number, number]));
      if (deep < 6) continue;
      const roll = dice(x, y, 31);
      if (roll > 0.16) continue;
      tall[k] = 1 + Math.floor(dice(x, y, 32) * 3);
      if (roll < 0.012) top[k] = FLOWERS[Math.floor(dice(x >> 4, y >> 4, 33) * 4)]!;
    }
};

// ---- what stands on it

export const layArena = (course: Course, land: Lie): Laid => new Stadium(course, land).laid;

class Stadium extends Yard {
  constructor(course: Course, land: Lie) {
    super(course, land);
    this.ring();
    this.town();
    this.villages();
    this.quarters();
    this.green();
    this.stacks();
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

  /** Eight houses about a square with a clock on it, and a market. */
  private town(): void {
    this.put('clock', 0, 0, 0, 1);
    for (let k = 0; k < 8; k++) {
      const a = ((k + 0.5) / 8) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      this.put(`house${[0, 7, 10, 5][k % 4]!}`, c * 408, s * 408, a - Math.PI / 2, 1);
      this.put(`tree${k % 6}`, c * 540 - s * 60, s * 540 + c * 60, k);
      this.put(`bush${k % 6}`, c * 520 + s * 74, s * 520 - c * 74);
      const b = (k / 8) * Math.PI * 2 + (k % 2 ? 0.22 : -0.22);
      this.put('street-lamp', Math.cos(b) * 276, Math.sin(b) * 276, b + Math.PI / 2);
    }
    for (let k = 0; k < 4; k++) {
      const a = ((k + 0.5) / 4) * Math.PI * 2;
      const at = (r: number, by = 0): [number, number, number] => [
        Math.cos(a) * r - Math.sin(a) * by,
        Math.sin(a) * r + Math.cos(a) * by,
        a - Math.PI / 2,
      ];
      this.put(`stall${k}`, ...at(196, -38));
      this.put(`stall${(k + 1) % 4}`, ...at(196, 38));
      this.put('bench', ...at(112));
      this.put('hydrant', ...at(258, 70));
      this.put('crate', ...at(150, 60));
    }
  }

  /** A village in each half, where the street from home to home meets one across it. */
  private villages(): void {
    const { x } = VILLAGE;
    const l = [2, 6, 11, 3, 8, 1, 13, 9, 4, 12, 0, 5] as const;
    let i = 0;
    for (const up of [1, -1])
      for (const u of [-318, -134, 134, 318]) {
        this.both(`house${l[i++ % l.length]!}`, x + u, up * 130, up > 0 ? 0 : Math.PI, 1);
        this.both('hedge1', x + u - 70 * Math.sign(u), up * 96, Math.PI / 2);
        this.both('street-lamp', x + u + 90, up * 58, up > 0 ? 0 : Math.PI);
        if (Math.abs(u) < 200) {
          this.both(`house${l[i++ % l.length]!}`, x + u, up * 340, u > 0 ? -1.571 : 1.571, 1);
          this.both(`tree${(i * 5) % 6}`, x + u * 1.9, up * 330, i);
          this.both(`tree${(i * 7) % 6}`, x + u * 1.5, up * 460, i);
          this.both(`parked${i % 6}`, x + Math.sign(u) * 62, up * 230, (up * Math.PI) / 2);
        }
        this.both(`parked${(i + 3) % 6}`, x + u + 40, up * 60, up > 0 ? 0 : Math.PI);
      }
  }

  /** The halls of glass, the fuel yard, the car park and the building site. */
  private quarters(): void {
    for (let i = 0; i + 1 < LENGTHS.length; i++) {
      const u = (LENGTHS[i]! + LENGTHS[i + 1]! - HALL.long) * (BUILT.hall / 2);
      this.both(`hall${i}`, GLASS.x + u, GLASS.y, 0);
    }
    for (const k of [-1, 1]) {
      this.both(`stall${k + 1}`, GLASS.x + k * 90, GLASS.y - 132, Math.PI);
      this.both(`stall${k + 2}`, GLASS.x + k * 90, GLASS.y + 132, 0);
      this.both('fountain', GLASS.x + k * 240, GLASS.y, 0, 1);
    }
    // fuel, in two rows
    for (let i = 0; i < 8; i++)
      this.both('fuel', FUEL.x - 120 + (i % 4) * 82, FUEL.y - 40 + Math.floor(i / 4) * 74, 1.571);
    this.both('water-tower', FUEL.x - 240, FUEL.y + 110, 0, 1);
    this.both('derrick', FUEL.x + 240, FUEL.y + 120, 0, 1);
    this.both('derrick', FUEL.x + 250, FUEL.y - 90, 0, 1);
    this.both('derrick', FUEL.x - 240, FUEL.y - 110, 0, 1);
    for (let i = 0; i < 14; i++)
      this.both(
        i % 5 === 4 ? 'tnt' : 'barrel-red',
        FUEL.x - 170 + (i % 7) * 22 + (i > 6 ? 190 : 0),
        FUEL.y + (i > 6 ? -160 : 150) + (i % 2) * 18,
      );
    for (let row = 0; row < 4; row++)
      for (let i = 0; i < 9; i++) {
        if (dice(row, i, 61) < 0.2) continue;
        this.both(
          `parked${Math.floor(dice(row, i, 62) * 6)}`,
          PARK.x - 266 + i * 62,
          PARK.y - 197 + row * 118,
          (row % 2 ? 1 : -1) * 1.571,
        );
      }
    const { x, y } = SITE;
    this.both('crane', x + 40, y - 10, 0.35, 1);
    for (const [u, v, a] of [
      [-190, 70, 0],
      [-140, 74, 0.1],
      [190, -96, 1.571],
    ] as const)
      this.both('logs', x + u, y + v, a);
    for (let i = 0; i < 18; i++)
      this.both(
        ['crate', 'crate', 'tnt', 'crate', 'barrel-green', 'crate'][i % 6]!,
        x - 200 + (i % 6) * 26 + (i % 3) * 2,
        y - 130 + Math.floor(i / 6) * 27,
        (dice(i, 1, 63) - 0.5) * 0.4,
      );
    for (let i = 0; i < 6; i++) this.both(`fence${i % 3}`, x - 240 + i * 44, y + 176, 0);
    for (let i = 0; i < 5; i++) this.both('tnt', x + 100 + (i % 3) * 24, y + 40 + (i >> 1) * 24);
  }

  /** The woods, trees along the streets, and a few by themselves on the lawn. */
  private green(): void {
    // arches of rock out on the lawns, where nobody has to go through them
    this.both('arch0', 640, 1240, 0.5, 1);
    this.both('arch1', 640, -1270, -0.4, 1);
    for (let i = 0, n = 0; i < 90 && n < 30; i++) {
      const [r, a] = [Math.sqrt(dice(i, 1, 71)) * GROVE.r, dice(i, 2, 71) * Math.PI * 2];
      const [x, y] = [GROVE.x + Math.cos(a) * r, GROVE.y + Math.sin(a) * r];
      if (!this.space(x, y, 34)) continue;
      const kind = dice(i, 3, 71);
      n++;
      this.both(kind > 0.55 ? `pine${i % 4}` : `tree${i % 6}`, x, y, (i % 4) * 1.571);
      if (n % 2) this.both(`bush${i % 6}`, x + 30, y - 24);
    }
    for (const [u, v] of [
      [700, 40],
      [700, -40],
      [1500, 40],
      [1500, -40],
      [1880, 40],
      [1880, -40],
    ] as const)
      for (const by of [-60, 60]) this.both(`tree${(u + by) % 6}`, u + by, v * 2.6, by);
    for (const [k, [x, y]] of (
      [
        [420, 760],
        [420, -760],
        [760, 1420],
        [760, -1560],
        [1560, 640],
        [1560, -640],
        [1600, 1480],
        [1620, -1560],
        [2340, 640],
        [2340, -640],
        [330, 1900],
        [-420, 1880],
        [1180, 1800],
        [1180, -1830],
      ] as const
    ).entries()) {
      const n = 3 + (k % 3);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + dice(k, i, 72);
        const r = 34 + dice(k, i, 73) * 34;
        const [u, v] = [x + Math.cos(a) * r, y + Math.sin(a) * r];
        this.both(dice(k, i, 74) > 0.6 ? `pine${i % 4}` : `tree${(i + k) % 6}`, u, v, i);
        this.both(`bush${(i + k) % 6}`, x + Math.cos(a + 1) * 84, y + Math.sin(a + 1) * 84);
      }
    }
  }

  /** What lies about to be blown up: crates, barrels, and what sets them off. */
  private stacks(): void {
    const l = ['crate', 'crate', 'barrel-red', 'crate', 'tnt', 'crate', 'barrel-green'] as const;
    for (const [k, [x, y]] of (
      [
        [620, 330],
        [620, -330],
        [330, 1130],
        [330, -1130],
        [820, 760],
        [820, -760],
        [1820, 330],
        [1820, -330],
        [1620, 1050],
        [1620, -1050],
        [2400, 420],
        [2400, -420],
        [760, 1700],
        [760, -1900],
      ] as const
    ).entries())
      for (let i = 0; i < 8; i++) {
        const [u, v] = [(i % 3) - 1, Math.floor(i / 3) - 1];
        this.both(
          l[(i * 3 + k) % l.length]!,
          x + u * 27 + (dice(k, i) - 0.5) * 5,
          y + v * 28 + (dice(k, i, 1) - 0.5) * 5,
          (dice(k, i, 2) - 0.5) * 0.4,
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
    out: 9000,
    size,
    haze: { from: 900, over: 9500 },
    land: (x, y) => {
      const h = high(x, y);
      const tone = cloud(x / 500, y / 500, 6) * 0.7 + dice(x / size, y / size, 7) * 0.3;
      const rock = 11 + tone * 7;
      if (h > 20 + tone * 8) return [h, M.white];
      if (h > rock) return [h, tone > 0.5 ? M.stone : M.stoneDark];
      return [h, tone > 0.6 ? M.grassLight : tone < 0.36 ? M.grassDark : M.grass];
    },
    boxes,
  };
}
