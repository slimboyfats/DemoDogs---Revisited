import type { Beyond, Boxed } from '../engine/afar';
import { NOON, type Light } from '../engine/light';
import { M } from '../engine/materials';
import { normalize } from '../engine/math';
import type { Floor } from '../engine/plain';
import { cloud, dice, waves } from '../models/kit';
import { BEHIND, BEND, depthOf, ROUND, TIER, TIERS } from '../models/stadium';
import { BUILT, HALL, LENGTHS } from '../models/town';
import { TIFO, TIFO_AT } from '../models/tifo';
import { STAND } from '../models/trackside';
import type { Course } from './course';
import { LEVEL, type Ground } from './ground';
import { Leans } from './leans';
import {
  homely,
  HOMES,
  lap,
  lined,
  oblong,
  of,
  outside,
  Pitch,
  plates,
  road,
  slabs,
  spots,
  WHOLE,
  type Arena,
  type Rules,
} from './pitch';
import { ringOf, risen, rocky } from './ranges';
import type { Laid, Lie } from './yard';

/**
 * The arena: a stadium as long as eighty-seven cars, with a home at each end and a wide open lawn
 * between them. There is little on it, in few places, and all of it is there to be driven through:
 * two villages, halls of glass, fuel yards, car parks, building sites, avenues and stacks of crates.
 * What is knocked off things here is what everyone is after (game/bout.ts). It is seen from behind
 * one's own vehicle, so it is looked at from every side, and from one end of it to the other.
 */

/** Its edge, where the boards are: half its length and breadth, and how round its corners are. Each
 * side is as long as a number of grandstands. */
const EDGE = { x: 2790, y: 2267, r: 909 } as const;
const SIDES = { long: 18, short: 13, each: 209 } as const;

/** The road that goes round it: how far its middle is from the edge, and half its width. */
const LAP = { off: 114, half: 84 } as const;
export const arenaCourse = (): Course => lap(EDGE, LAP.off);
const out = outside(EDGE);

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
export const ARENA: Arena = {
  whole: WHOLE,
  sees: 640,
  homes: HOMES,
  poses: { x: 719, y: 355, a: Math.PI, round: 0.5 },
  inside: (x, y) => -4 - out(x, y),
  beyond: beyond(),
  // the upper tiers with their roofs, the masts and a strip of the sky stand over the boards
  looks: { tilt: 24.5, lens: 59, climbs: 0.6 },
  crates: spots(true, [
    [0, 420, 3],
    [1560, 0, 3],
    [VILLAGE.x, VILLAGE.y],
    [GLASS.x, GLASS.y - 260],
    [2443, 850, 2],
    [2443, -850, 2],
    [PARK.x - 620, PARK.y + 200],
  ]),
  pads: [...spots(true, BIG_PADS), ...spots(false, SMALL_PADS)],
};

/** A bright morning, the sun high enough to leave no side of the arena in the shade. */
export const ARENA_DAY: Light = {
  ...NOON,
  from: normalize([-0.62, -0.52, 0.86]),
  sun: [1, 0.91, 0.72],
  breeze: 0.09,
};

// ---- the ground

/** What the ground is where something stands on it: where that is lawn, what is told as 0. `x`, `y`
 * are of the half that is described; `roll` is a number of the place's own. */
function floors(x: number, y: number, roll: number): number {
  // the village: slabs, and a road through it
  let [u, v] = [x - VILLAGE.x, y - VILLAGE.y];
  let deep = oblong(u, v, 316, 196);
  if (deep > 0) {
    if (deep < 9) return of(M.stoneLight, 0.45 + roll * 0.25);
    return Math.abs(v) < 40 ? road(x, y, Math.abs(v), 40, Math.abs(u), roll) : slabs(x, y, roll);
  }
  // about the hall of glass: broad slabs
  [u, v] = [x - GLASS.x, y - GLASS.y];
  deep = oblong(u, v, 216, 124);
  if (deep > 0) return deep < 9 ? of(M.stoneLight, 0.5) : slabs(x, y, roll, 16);
  // where cars are parked: tar with white bays
  [u, v] = [x - PARK.x, y - PARK.y];
  deep = oblong(u, v, 214, 122);
  if (deep > 0) {
    if (deep < 7) return of(M.stoneLight, 0.4 + roll * 0.3);
    const bay = Math.abs(((u + PARK.bay * 8) % PARK.bay) - 0) < 3 && Math.abs(v) > 26;
    if (bay && Math.abs(v) < 104) return of(M.line, 0.4 + roll * 0.3);
    return of(M.tar, 0.25 + waves(x / 30, y / 30, 3) * 0.3 + roll * 0.2);
  }
  // the fuel yard: concrete, a warning about its edge
  [u, v] = [x - FUEL.x, y - FUEL.y];
  deep = oblong(u, v, 246, 142);
  if (deep > 0) {
    if (deep < 13)
      return of((Math.floor((x + y) / 12) & 1) === 0 ? M.yellow : M.black, 0.4 + roll * 0.25);
    const slab = (u + 480) % 48 < 1 || (v + 480) % 48 < 1;
    return of(slab ? M.stoneDark : M.stone, 0.32 + waves(x / 22, y / 22, 9) * 0.25 + roll * 0.2);
  }
  // the building site: trodden earth
  const site = Math.hypot(x - SITE.x, y - SITE.y) - SITE.r;
  if (site < 46 && site < waves(x / 40, y / 40, 13) * 46) {
    const wet = waves(x / 26, y / 26, 14) + roll * 0.15;
    return of(wet > 0.72 ? M.dirtDark : wet > 0.3 ? M.dirt : M.sand, 0.3 + roll * 0.35);
  }
  // the path between the trees
  [u, v] = [x - AVENUE.x, y - AVENUE.y];
  if (Math.abs(v) < 42) {
    deep = oblong(u, v, AVENUE.gap * 2.5, 34 + waves(x / 50, 0, 15) * 8);
    if (deep > 0) return of(deep < 4 ? M.dirt : M.sand, 0.4 + roll * 0.35);
  }
  return 0;
}

const plate = plates(ARENA.pads);

/** What the cannon in the middle comes up out of: blades of steel that lie one beside another, in a
 * broad striped rim. */
const PIT = { r: 80, rim: 63, blades: 10 } as const;
function pit(x: number, y: number, roll: number): number {
  const far = Math.hypot(x, y);
  if (far > PIT.r) return 0;
  if (far > PIT.r - 5) return of(M.steelDark, 0.4 + roll * 0.3);
  const round = Math.atan2(y, x) / Math.PI + 1;
  if (far > PIT.rim)
    return of((round * 12 + far * 0.05) % 2 < 1 ? M.petalYellow : M.coal, 0.4 + roll * 0.3);
  if (far > PIT.rim - 4) return of(M.chrome, 0.5 + roll * 0.2);
  // each blade is a little lighter towards the next one, and turned out of the middle
  const on = ((round + far * 0.0035) * PIT.blades) / 2;
  const part = on - Math.floor(on);
  if (part * far < 3.4) return of(M.seam, 0.4);
  return of(M.steel, 0.2 + part * 0.45 + roll * 0.12);
}

/** What the ground is made of at a place: one sum for what is near and for what is far off. */
export const arenaFloor: Floor = (px, py) => {
  const [x, y] = [Math.floor(px) + 0.5, Math.floor(py) + 0.5];
  const roll = dice(x, y);
  const pad = plate(x, y, roll);
  if (pad) return pad;
  const middle = pit(x, y, roll);
  if (middle) return middle;
  const edge = out(x, y);
  if (edge > -LAP.off + LAP.half + 6) return slabs(x, y, roll);
  const lap = Math.abs(edge + LAP.off);
  if (lap < LAP.half) return road(x, y, lap, LAP.half, Math.abs(x) + Math.abs(y), roll);
  const home = homely(x, y, roll);
  if (home) return home;
  // what is the same in both halves, turned
  const made = x < 0 ? floors(-x, -y, roll) : floors(x, y, roll);
  if (made) return made;
  if (lined(x, y)) return of(M.line, 0.45 + roll * 0.25);
  return lawn(x, y, roll);
};

/** How the lawn is mown: in bands so broad, first one way and then across, each of them in so many
 * passes, with a seam between two where the wheels of the mower went. */
const MOWN = { band: 160, across: 0.42, passes: 4, seam: 2.2 } as const;
const SUN = new Leans(ARENA_DAY);

/** Which pass of the mower a place lies in, going one way, and how near it is to the seam. */
const mown = { band: 0, own: 0, seam: 0 };
function passed(at: number, salt: number): typeof mown {
  const along = at + MOWN.band * 40;
  const each = MOWN.band / MOWN.passes;
  const on = along % each;
  mown.band = Math.floor(along / MOWN.band) & 1;
  mown.own = dice(Math.floor(along / each), salt) - 0.5;
  mown.seam = Math.max(0, 1 - Math.min(on, each - on) / MOWN.seam);
  return mown;
}

/** The lawn: light and dark by the way it was mown, and lit as it heaves a little, for it is wide and
 * would look like a cloth else; thicker in one place than in the next. */
function lawn(x: number, y: number, roll: number): number {
  const { band, own, seam } = passed(x, 7);
  let light = 0.36 + band * 0.12 + own * 0.08 - seam * 0.08;
  const cross = passed(y, 8);
  light += ((cross.band - 0.5) * 0.3 + cross.own * 0.08 - cross.seam * 0.06) * MOWN.across * 2;
  const up = SUN.hills(x, y, 170, 5, 13) + SUN.hills(x, y, 58, 6, 2.6);
  light += (SUN.light(up, up * up, 0.4) - 1) * 1.1;
  light += (waves(x / 5, y / 7, 8) - 0.5) * 0.36 + (waves(x / 19, y / 23, 9) - 0.5) * 0.2;
  return of(band ? M.grassLight : M.grass, light + roll * 0.14);
}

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

class Stadium extends Pitch {
  constructor(course: Course, land: Lie, rules: Rules) {
    super(course, land);
    this.screens(EDGE, 'steel', SIDES.each * 2.5);
    this.put('cannon-base', 0, 0);
    this.ring(rules);
    this.village();
    this.yards();
    this.green();
    this.stacks();
    this.first(rules);
    this.flags(rules);
  }

  /** Boards along the edge, stands behind them, and the tiers over those: `n` of them follow one
   * another along each side and round each corner. */
  private ring(rules: Rules): void {
    this.boarded(EDGE, rules);
    const { scenery } = this.laid;
    /** How far the front of the stands is from the edge: in a corner, where they are straight. */
    const front = BEND - EDGE.r;
    let seats = 0;
    for (let k = 0; k < 4; k++) {
      const n = k % 2 ? SIDES.long : SIDES.short;
      const long = n * SIDES.each;
      for (let i = 0; i < n + ROUND; i++) {
        const bend = i >= n;
        const at = (off: number): [number, number, number] =>
          bend
            ? this.corner(EDGE, k, (i - n + 0.5) / ROUND, front + off)
            : this.side(EDGE, k, ((i + 0.5) / n - 0.5) * long, front + off);
        this.terrace(seats++, ...at(STAND.deep / 2), bend ? BEND : 0);
        // the ends are those of the homes there, the long sides nobody's
        const mine = at(0)[0] < 0 ? 'blue' : 'orange';
        const team = rules === 'solo' || (!bend && k % 2) ? 'plain' : mine;
        for (const [name, t] of Object.entries(TIERS)) {
          // the ends are open: one sees the mountains over them
          if (name === 'top' && (bend || k % 2 === 0)) continue;
          const [x, y, a] = at(t.at + (depthOf(t) * TIER) / 2);
          // the fans in the middle of each half have a cloth over their heads
          const half = k % 2 ? n / 2 : n;
          const from = Math.abs((i % half) - (half - 1) / 2);
          const bare = name === 'low' && !bend && from < TIFO.spans / 2;
          const z = t.from * TIER;
          scenery.push({
            name: `tier-${name}-${team}${bend ? '-bend' : ''}`,
            ...{ x, y, z, a, bare },
          });
          if (bare && from < 0.5) {
            const [x, y, a] = at(TIFO_AT);
            scenery.push({ name: `tifo-${team === 'plain' ? `plain-${mine}` : mine}`, x, y, z, a });
          }
        }
      }
      const [x, y, a] = this.corner(EDGE, k, 0.5, BEHIND + depthOf(TIERS.low) * TIER + 60);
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
}

/** Meadows and woods out to mountains with snow on them, and the sky between those. */
function beyond(): Beyond {
  const size = 56;
  const peaks = risen([
    ...ringOf(15, [WHOLE.x1 + 5600, WHOLE.y1 + 5600], [620, 1750], 31),
    ...ringOf(20, [WHOLE.x1 + 3000, WHOLE.y1 + 3000], [180, 420], 32),
  ]);
  /** How far off the arena a place is. */
  const off = (x: number, y: number): number =>
    Math.hypot(Math.max(Math.abs(x) - WHOLE.x1, 0), Math.max(Math.abs(y) - WHOLE.y1, 0));
  const high = (x: number, y: number): number => {
    const f = Math.min(1, Math.max(0, off(x, y) - 700) / 2600);
    const hill = cloud(x / 1500, y / 1500, 3) * 0.7 + cloud(x / 560, y / 560, 4) * 0.3;
    return Math.floor((f * Math.max(0, hill - 0.34) * 420 + peaks(x, y)) / size);
  };
  /** Where there are woods. */
  const wooded = (x: number, y: number): boolean => cloud(x / 900, y / 900, 9) > 0.52;
  /** Woods, a box to a tree. */
  const woods = (): Boxed[] => {
    const boxes: Boxed[] = [];
    const step = size * 3;
    const reach = 3600;
    for (let y = WHOLE.y0 - reach; y < WHOLE.y1 + reach; y += step)
      for (let x = WHOLE.x0 - reach; x < WHOLE.x1 + reach; x += step) {
        const [a, b] = [Math.floor(x / step), Math.floor(y / step)];
        if (off(x, y) < 500 || high(x, y) > 7) continue;
        if (!wooded(x, y) && dice(a, b, 3) > 0.12) continue;
        const m = [M.leaf, M.pine, M.pineLight, M.leafLight, M.leafDark][
          Math.floor(dice(a, b, 4) * 5)
        ]!;
        const [i, j] = [
          Math.floor((x + dice(a, b, 1) * step) / size) * size,
          Math.floor((y + dice(a, b, 2) * step) / size) * size,
        ];
        boxes.push([i, j, 0, 1, 1, 2 + Math.floor(dice(a, b, 5) * 2), m]);
      }
    return boxes;
  };
  return {
    inner: WHOLE,
    // as high as one flies, and the eye over that
    eyes: 520,
    out: 8200,
    size,
    haze: { from: 1800, over: 9500 },
    land: (x, y) => {
      const h = high(x, y);
      const m = rocky(x, y, h, 18);
      if (m) return [h, m];
      const tone = cloud(x / 500, y / 500, 6);
      return [h, tone > 0.62 ? M.leafPale : tone < 0.4 ? M.grass : M.grassLight];
    },
    boxes: woods,
  };
}
