import type { Beyond } from '../engine/afar';
import { sq } from '../engine/exact';
import { NOON, type Light } from '../engine/light';
import { M } from '../engine/materials';
import { chain, normalize, rotation, scaling, translation, type Mat4 } from '../engine/math';
import type { Floor } from '../engine/plain';
import { BREAKER, TIMBER } from '../models/breaker';
import { DRIFT, DRIFTS, HUSKY, MUSHING, SLED, STRIDES, TUG } from '../models/huskies';
import { cloud, dice, rises, waves } from '../models/kit';
import { FIRS, FROZEN, GOAL, ICEHUTS, SNOWMEN, SPIKED } from '../models/lake';
import { BOARD } from '../models/stadium';
import { STAND } from '../models/trackside';
import type { Course } from './course';
import { LEVEL, type Ground, type Lies } from './ground';
import { Leans, toned } from './leans';
import {
  HOME,
  homely,
  HOMES,
  lap,
  of,
  outside,
  Pitch,
  plates,
  ring,
  spots,
  WHOLE,
  type Arena,
  type Rules,
} from './pitch';
import type { Laid, Lie } from './yard';

/**
 * The frozen lake: an arena of ice, marked out like a rink, with mountains round it. Those who fish
 * there have their huts on it, a ship froze in, there are igloos, snowmen who play hockey and a great
 * fir with presents under it. In the middle hangs a bait over a hole: something big swims down there
 * (game/catfish.ts). A sled with huskies goes round it all on a bank of snow.
 */

/** Its edge: a rink for giants. */
const EDGE = { x: 2800, y: 2280, r: 1300 } as const;
/** The grandstands in the middle of its long sides. */
const SEATS = { n: 5, each: 209 } as const;
export const lakeCourse = (): Course => lap(EDGE, 120);
const out = outside(EDGE);

// ---- where things are in one half of it; the other has the same, turned

/** The hole the bait hangs over, and the broken ice about it. */
export const HOLE = { r: 46, rim: 74 } as const;
/** The icebreaker, its bow to the middle: as far from the one dome as from the other, so that whoever is
 * the first aboard gets to the others' with it. */
const SHIP = { x: 0, y: 1400, a: -Math.PI / 2, sinks: BREAKER.under * TIMBER } as const;
/** The great fir: presents all round its foot, and the sleigh they came in. */
const TREE = { x: 1270, y: -1400, r: 205, n: 11, sleigh: 330 } as const;
/** Igloos round a fire, their doors to it. */
const CAMP = { x: 2090, y: 1290, r: 205, n: 3 } as const;
/** Huts round a hole that somebody fishes at. */
const HUTS = { x: 480, y: -1040, r: 190, n: 5 } as const;
/** How deep the water stands in the one hole and in the other, how big the other is, and how steeply
 * they go down at their edge. */
const WET = { mid: 9, hut: 6, r: 24, steep: 0.6 } as const;
/** Snowmen, ready for the others: one before the goal, two behind, two in front. */
const TEAM = [
  [1180, 0],
  [1010, -250],
  [1010, 250],
  [780, -480],
  [780, 480],
] as const;
/** Boxes of fireworks, side by side. */
const SHOW = { x: 420, y: 1330, gap: 52, half: 96 } as const;
/** Little islands with firs on them. */
const ISLES = [
  [2230, -1330, 124],
  [560, 1960, 112],
] as const;
/** Ice that was pushed up, three and three. */
const CROWNS = [
  [1700, 560],
  [1700, -620],
  [2440, 330],
  [2440, -330],
  [330, -1840],
  [1890, -1780],
  [820, 1030],
  [180, 760],
] as const;
/** Crates and barrels, side by side. */
const STACKS = [
  [560, -420],
  [1480, 890],
  [1660, -1010],
] as const;

const BIG_PADS = [
  [2370, 1640],
  [2370, -1640],
  [0, 2150],
] as const;
const SMALL_PADS = [
  [470, 0],
  [820, 0],
  [1430, 0],
  [840, 1560],
  [1550, 1460],
  [TREE.x - 380, TREE.y],
  [TREE.x + 380, TREE.y],
  [HUTS.x - 330, HUTS.y],
  [HUTS.x + 330, HUTS.y],
  [2360, 640],
  [2360, -640],
  [2690, 420],
  [2690, -420],
  [1180, 2140],
  [1180, -2140],
  [0, 800],
  [1330, 480],
] as const;

export const LAKE: Arena = {
  whole: WHOLE,
  sees: 640,
  homes: HOMES,
  // the bait behind it, the snowmen at their game and the great fir far off; all of it twice, in the ice
  poses: { x: -222, y: 205, a: 1.669, round: 0.6 },
  inside: (x, y) => -4 - out(x, y),
  beyond: beyond(),
  // the mountains and a strip of the sky stand over the rim
  looks: { tilt: 23, lens: 59.5, climbs: 0.6 },
  crates: spots(true, [
    [0, 420, 3],
    [1560, 0, 3],
    [HUTS.x, HUTS.y],
    [1180, 1500],
    [2443, 900, 2],
    [2443, -900, 2],
    [TREE.x - 300, TREE.y - 330],
  ]),
  pads: [...spots(true, BIG_PADS), ...spots(false, SMALL_PADS)],
};

/** A clear day in winter: the sun is low, and what is in the shade is as blue as the sky. */
export const LAKE_DAY: Light = {
  ...NOON,
  from: normalize([-0.56, -0.62, 0.66]),
  sun: [1, 0.93, 0.8],
  bright: 1.25,
  glitter: 1,
};

// ---- the ground

/** How broad a plate of the ice is, about, and how broad the cracks between them. */
const PLATE = { each: 340, crack: 3 } as const;
/** One of them: its middle, how deep its blue is, and a fine crack that goes through it. */
interface Plate {
  readonly x: number;
  readonly y: number;
  readonly tone: number;
  readonly c: number;
  readonly s: number;
  readonly half: number;
}
const COLS = Math.ceil(WHOLE.x1 / PLATE.each) + 2;
const ROWS = Math.ceil(WHOLE.y1 / PLATE.each) + 2;
/** All there are, worked out once: every block of the ground asks for nine of them. */
const PLATES: readonly Plate[] = Array.from({ length: COLS * 2 * ROWS * 2 }, (_, k) => {
  const [i, j] = [(k % (COLS * 2)) - COLS, Math.floor(k / (COLS * 2)) - ROWS];
  const a = dice(i, j, 75) * Math.PI;
  return {
    x: (i + 0.1 + dice(i, j, 71) * 0.8) * PLATE.each,
    y: (j + 0.1 + dice(i, j, 72) * 0.8) * PLATE.each,
    tone: dice(i, j, 73),
    c: Math.cos(a),
    s: Math.sin(a),
    half: 30 + dice(i, j, 74) * 110,
  };
});

/** Ice, as green as it is thick: big plates of it with pale cracks between, and here and there what the
 * skates of many a winter have left on it. As calm as the lawn of the stadium: it is there to be looked over. */
function frozen(x: number, y: number, roll: number): number {
  const bent = (waves(x / 46, y / 46, 61) - 0.5) * 46 + (waves(x / 10, y / 10, 62) - 0.5) * 8;
  const slip = (waves(x / 46, y / 46, 63) - 0.5) * 46 + (waves(x / 10, y / 10, 64) - 0.5) * 8;
  const u = x + bent;
  const v = y + slip;
  const i = Math.floor(u / PLATE.each);
  const j = Math.floor(v / PLATE.each);
  // how far it is to the middle of the plate it is on, and to that of the next one, squared
  let own = Infinity;
  let next = Infinity;
  let at = PLATES[0]!;
  for (let q = j - 1; q <= j + 1; q++)
    for (let p = i - 1; p <= i + 1; p++) {
      const o = PLATES[p + COLS + (q + ROWS) * COLS * 2];
      if (!o) continue;
      const far = sq(o.x - u) + sq(o.y - v);
      if (far < own) {
        next = own;
        own = far;
        at = o;
      } else if (far < next) next = far;
    }
  const edge = Math.sqrt(next) - Math.sqrt(own);
  if (edge < PLATE.crack) return of(M.iceLight, 0.5 + roll * 0.3);
  const du = u - at.x;
  const dv = v - at.y;
  const through = Math.abs(du * at.s - dv * at.c);
  const along = Math.abs(du * at.c + dv * at.s);
  if (through < 0.8 && along < at.half) return of(M.iceLight, 0.3 + roll * 0.3);
  // what skates have cut into it: long bows, here and there
  const cut = (x * 0.8 + y * 0.6 + waves(x / 170, y / 170, 65) * 260) % 74;
  if ((cut < 0 ? cut < -73 : cut < 1) && waves(x / 60, y / 60, 66) > 0.72)
    return of(M.iceLight, 0.3 + roll * 0.2);
  const deep =
    at.tone * 0.42 + waves(x / 430, y / 430, 68) * 0.6 + waves(x / 52, y / 52, 69) * 0.16;
  const soft = roll * 0.07;
  if (deep < 0.36) return of(M.iceDeep, 0.34 + deep + soft);
  return of(M.ice, 0.06 + deep * 0.72 + soft);
}

/** How deep in a patch of snow a place is: less than nothing on bare ice. The wind has drawn them out
 * one way, they lie thicker towards the edge, and there is some about each dome to get a hold on. */
function snowed(x: number, y: number, edge: number): number {
  const home = Math.hypot(Math.abs(x) - HOME.x, y) - HOME.r;
  const near = Math.max(0, 1 + edge / 170) * 0.34 + Math.max(0, 1 - home / 150) * 0.52;
  // most of the lake is bare whatever the finer drifts are like, so nobody asks for those there
  let lies = waves(x / 360 + y / 900, y / 170, 51) * 0.62;
  if (lies + near + 0.38 < 0.655) return -1;
  lies += waves(x / 96, y / 60, 52) * 0.26;
  if (lies + near + 0.12 < 0.655) return -1;
  return (lies + waves(x / 24, y / 17, 53) * 0.12 + near - 0.655) * 110;
}

const SUN = new Leans(LAKE_DAY);
const SNOWS = toned([M.driftDeep, M.driftShade, M.drift], 2);

/** How much a patch of snow goes up away from the sun where it is so deep: it has an edge all round,
 * up to a blade of snow high. */
function drifted(x: number, y: number, deep: number): number {
  if (deep > 16) return 0;
  const [u, v] = [SUN.x, SUN.y];
  const more =
    rises(x / 360 + y / 900, y / 170, 51, u / 360 + v / 900, v / 170) * 0.62 +
    rises(x / 96, y / 60, 52, u / 96, v / 60) * 0.26 +
    rises(x / 24, y / 17, 53, u / 24, v / 17) * 0.12;
  return more * 110 * 0.9 * (1 - deep / 16);
}

/** Snow: soft heaves, and what the wind drew into it; bluer where it is thin. `up`: how much its edge
 * goes up there away from the sun. */
function snow(x: number, y: number, roll: number, deep: number, up = 0): number {
  if (deep < 2.4) return of(M.snowDeep, 0.5 + roll * 0.4);
  up += SUN.hills(x, y, 54, 50, 8) + SUN.hills(x, y, 17, 49, 1.8);
  up += rises((x + y * 0.3) / 40, y / 9, 54, (SUN.x + SUN.y * 0.3) / 40, SUN.y / 9) * 1.5;
  return SNOWS((0.8 - Math.max(0, 1 - deep / 9) * 0.12) * SUN.light(up, up * up, 0.42), roll);
}

/** How far apart paws tread, how many of those places have a print, and half its breadth and length. */
const PAWS = { apart: 9, many: 0.62, wide: 1.7, long: 2.5 } as const;

/** Snow that was walked on all day: soft, with prints in it. */
function trodden(x: number, y: number, roll: number): number {
  const { apart, many, wide, long } = PAWS;
  const [i, j] = [Math.floor(x / apart), Math.floor(y / apart)];
  const own = dice(i, j, 55);
  const u = (i + 0.3 + own * 0.4) * apart - x;
  const v = (j + 0.3 + dice(j, i, 55) * 0.4) * apart - y;
  if (dice(i, j, 70) < many && sq(u / wide) + sq(v / long) < 1)
    return of(M.snowDeep, 0.4 + roll * 0.3);
  // pressed down in one place and heaped up in the next
  const up = SUN.hills(x, y, 38, 56, 6) + SUN.hills(x, y, 9.5, 48, 1.5);
  return SNOWS(0.72 * SUN.light(up, up * up, 0.42), roll);
}

/** Where somebody has made themselves at home on the ice: a place, and how far that goes. */
const TREADS = [
  [TREE.x, TREE.y, TREE.r + 74],
  [CAMP.x, CAMP.y, CAMP.r + 128],
  [HUTS.x, HUTS.y, HUTS.r + 66],
  ...ISLES,
].map(([x, y, r]) => ({ x: x!, y: y!, r: r! }));
/** Their edges are uneven: by no more than this. */
const UNEVEN = 27;

/** What was laid down where something stands: 0 where that is the lake's own. */
function floors(x: number, y: number, roll: number): number {
  for (let i = 0; i < TREADS.length; i++) {
    const { x: u, y: v, r } = TREADS[i]!;
    if (sq(x - u) + sq(y - v) > sq(r + UNEVEN)) continue;
    const rough = (waves(x / 30, y / 30, 57) - 0.5) * 44 + (waves(x / 9, y / 9, 58) - 0.5) * 10;
    const deep = r + rough - Math.hypot(x - u, y - v);
    if (deep < 0) continue;
    if (i === 2) {
      // what the huts are there for
      const hole = Math.hypot(x - u, y - v);
      if (hole < WET.r) return of(M.iceDark, 0.1 + roll * 0.2);
      if (hole < WET.r + 6) return of(M.iceWhite, 0.5);
    }
    if (i === 1 && Math.hypot(x - u, y - v) + rough * 0.3 < 30) return of(M.ash, 0.3 + roll * 0.4);
    return i > 2 ? snow(x, y, roll, deep) : deep < 4 ? of(M.snowDeep, 0.6) : trodden(x, y, roll);
  }
  // the fireworks: keep off
  const deep = SHOW.half - Math.max(Math.abs(x - SHOW.x), Math.abs(y - SHOW.y));
  if (deep > 0) {
    if (deep < 13)
      return of((Math.floor((x + y) / 13) & 1) === 0 ? M.rinkRed : M.white, 0.35 + roll * 0.3);
    return trodden(x, y, roll);
  }
  return 0;
}

/** Where the two circles are they begin from, in one half. */
const FACE = { x: 1560, y: 1000, r: 236 } as const;

/** The lines of a rink: 0 where there is none. */
function rink(x: number, y: number, mid: number, roll: number): number {
  const [a, b] = [Math.abs(x), Math.abs(y)];
  const tone = 0.32 + roll * 0.3;
  if (a < 9) return of(M.rinkRed, tone);
  if (Math.abs(mid - 420) < 7 || Math.abs(a - 930) < 12) return of(M.rinkBlue, tone);
  if (a > HOME.x + 330) return 0;
  const face = Math.hypot(a - FACE.x, b - FACE.y);
  if (face < 17 || Math.abs(face - FACE.r) < 6) return of(M.rinkRed, tone);
  // the crease before each dome
  return Math.abs(Math.hypot(a - HOME.x, y) - 540) < 6 ? of(M.rinkRed, tone) : 0;
}

/** Under the bait: open water, and the ice broken all round it. */
function open(x: number, y: number, mid: number, roll: number): number {
  const jag = mid + (waves(x / 13, y / 13, 59) - 0.5) * 20;
  if (jag < HOLE.r) return of(M.iceDark, 0.04 + (jag / HOLE.r) * 0.3 + roll * 0.08);
  return jag < HOLE.r + 7
    ? of(M.iceWhite, 0.6 + roll * 0.3)
    : of(roll > 0.5 ? M.snowShade : M.iceLight, 0.4 + roll * 0.3);
}

/** How far down it goes at a place where there is a hole in the ice from the start. */
function pit(x: number, y: number): number {
  if (sq(x) + sq(y) < sq(HOLE.rim)) {
    const jag = Math.hypot(x, y) + (waves(x / 13, y / 13, 59) - 0.5) * 20;
    return Math.min(WET.mid, Math.ceil((HOLE.r - jag) * WET.steep));
  }
  const s = x < 0 ? -1 : 1;
  const u = x * s - HUTS.x;
  const v = y * s - HUTS.y;
  if (Math.abs(u) > WET.r || Math.abs(v) > WET.r) return 0;
  return Math.min(WET.hut, Math.ceil((WET.r - Math.hypot(u, v)) * WET.steep));
}

/** How high it is there. */
export const lakeLies: Lies = (px, py) => LEVEL - Math.max(0, pit(px + 0.5, py + 0.5));

const plate = plates(LAKE.pads);

/** What the ground is made of at a place: one sum for what is near and for what is far off. */
export const lakeFloor: Floor = (px, py) => {
  const [x, y] = [Math.floor(px) + 0.5, Math.floor(py) + 0.5];
  const roll = dice(x, y);
  const pad = plate(x, y, roll);
  if (pad) return pad;
  const home = homely(x, y, roll);
  if (home) return home;
  const mid = Math.hypot(x, y);
  if (mid < HOLE.rim + 10 && mid < HOLE.rim - 10 + waves(x / 9, y / 9, 60) * 20)
    return open(x, y, mid, roll);
  const edge = out(x, y);
  if (edge > -6) return snow(x, y, roll, 40);
  // what is the same in both halves, turned
  const made = x < 0 ? floors(-x, -y, roll) : floors(x, y, roll);
  if (made) return made;
  const deep = snowed(x, y, edge);
  if (deep > 0) return snow(x, y, roll, deep, drifted(x, y, deep));
  return rink(x, y, mid, roll) || frozen(x, y, roll);
};

export const lakeGround = (): Ground => (x0, y0, p) => {
  const { n, top, shade } = p;
  p.crust.fill(4);
  p.under.fill(M.iceDeep);
  p.deep.fill(M.iceDark);
  p.tall.fill(0);
  p.stem = p.root = M.ice;
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < n; i++, k++) {
      const f = lakeFloor(x0 + i, y0 + j);
      top[k] = f & 255;
      shade[k] = f >> 8;
      p.height[k] = lakeLies(x0 + i, y0 + j);
    }
};

// ---- what stands on it

export const layLake =
  (rules: Rules) =>
  (course: Course, land: Lie): Laid =>
    new Lake(course, land, rules).laid;

/** How far behind the edge the bank of snow begins that the sled goes along, and how high it is. */
const BANK = BOARD.deep + STAND.deep + 2;
const HIGH = DRIFT.high * MUSHING.drift;
/** What stands on the land behind that, one after another. */
const WOOD = { each: 58, of: 11 } as const;

class Lake extends Pitch {
  constructor(course: Course, land: Lie, rules: Rules) {
    super(course, land);
    this.screens(EDGE, 'snow', 522, 742);
    this.rim(rules);
    // the poles are what the bait hangs from
    this.laid.spots.push({ name: 'bait-poles', x: 0, y: 0, z: 0, a: 0 });
    this.camps();
    this.sights();
    this.first(rules, ['present0', 'crate', 'present1', 'crate', 'present2'], 'fireworks');
    this.flags(rules);
  }

  /** Something in a row all round, so far behind the edge, each so long. */
  private round(
    long: number,
    off: number,
    put: (i: number, x: number, y: number, a: number) => void,
  ): void {
    let k = 0;
    for (let q = 0; q < 4; q++) {
      const half = (q % 2 ? EDGE.x : EDGE.y) - EDGE.r;
      const n = Math.max(1, Math.ceil((half * 2) / long));
      for (let i = 0; i < n; i++)
        put(k++, ...this.side(EDGE, q, ((i + 0.5) / n - 0.5) * half * 2, off));
      const m = Math.ceil(((EDGE.r + off) * Math.PI) / 2 / long);
      for (let i = 0; i < m; i++) put(k++, ...this.corner(EDGE, q, (i + 0.5) / m, off));
    }
  }

  /** Boards along the edge, grandstands and firs behind them, the bank with the trail, and a wood
   * with cabins in it. */
  private rim(rules: Rules): void {
    this.boarded(EDGE, rules);
    const { scenery } = this.laid;
    const { n, each } = SEATS;
    let k = 0;
    for (const side of [1, 3])
      for (let i = 0; i < n; i++)
        this.terrace(k++, ...this.side(EDGE, side, (i + 0.5 - n / 2) * each, STAND.deep / 2 + 1));
    const bank = BANK + (DRIFT.deep * MUSHING.drift) / 2;
    this.round(DRIFT.long * MUSHING.drift - 6, bank, (i, x, y, a) => {
      scenery.push({ name: `drift${i % DRIFTS}`, x, y, z: 0, a });
    });
    const seats = (n * each) / 2 + 40;
    this.round(74, BOARD.deep + 46, (i, x, y, a) => {
      if (Math.abs(x) < seats && Math.abs(y) > EDGE.y - 10) return;
      const own = i % 9;
      if (own === 4) this.put(`snowman${i % SNOWMEN}`, x, y, a - Math.PI / 2);
      else if (own < 7) this.put(`fir${(i * 3) % FIRS}`, x, y, i);
    });
    const far = BANK + DRIFT.deep * MUSHING.drift;
    this.round(WOOD.each, far + 34, (i, x, y, a) => {
      const own = i % WOOD.of;
      if (own === 5) scenery.push({ name: `cabin${(i >> 3) % 2}`, x, y, z: HIGH, a });
      else if (own < 4 || own > 6)
        scenery.push({ name: `fir${(i * 7) % FIRS}`, x, y, z: HIGH, a: i });
    });
    this.round(WOOD.each + 9, far + 120, (i, x, y) => {
      if (dice(i, 8) > 0.2)
        scenery.push({ name: `fir${(i * 5) % FIRS}`, x, y, z: HIGH + 56, a: i * 2 });
    });
  }

  /** The huts about their hole, the igloos about their fire, the ship, the great fir. */
  private camps(): void {
    for (let i = 0; i < HUTS.n; i++) {
      const a = (i / HUTS.n) * Math.PI * 2 + 0.5;
      const [x, y] = [HUTS.x + Math.cos(a) * HUTS.r, HUTS.y + Math.sin(a) * HUTS.r];
      this.both(`icehut${i % ICEHUTS}`, x, y, a + Math.PI);
      const [u, v] = [HUTS.x + Math.cos(a + 0.6) * 118, HUTS.y + Math.sin(a + 0.6) * 118];
      this.both(i % 2 ? 'barrel-green' : 'crate', u, v, a);
    }
    for (let i = 0; i < CAMP.n; i++) {
      const a = (i / CAMP.n) * Math.PI * 2 + 0.9;
      const [x, y] = [CAMP.x + Math.cos(a) * CAMP.r, CAMP.y + Math.sin(a) * CAMP.r];
      this.both('igloo', x, y, a + Math.PI);
    }
    this.both('logs', CAMP.x, CAMP.y, 0.4);
    this.both('icebreaker', SHIP.x, SHIP.y, SHIP.a, SHIP.sinks);
    this.both('breaker-ice', SHIP.x, SHIP.y, SHIP.a);
    this.both('xmas-tree', TREE.x, TREE.y);
    for (let i = 0; i < TREE.n; i++) {
      const a = ((i + 0.5) / TREE.n) * Math.PI * 2;
      const [x, y] = [TREE.x + Math.cos(a) * TREE.r, TREE.y + Math.sin(a) * TREE.r];
      this.both(`present${i % 4}`, x, y, a + 0.4);
    }
    this.both('sleigh', TREE.x + 60, TREE.y + TREE.sleigh, 0.3);
    // a goal behind each dome, for snowmen; and behind the eye of whoever sets out from there with
    // the phone held upright
    const goal = (GOAL.deep * FROZEN['ice-goal']) / 2;
    this.both('ice-goal', HOME.x + HOME.r + 200 + goal, 0, Math.PI);
    for (const [i, [x, y]] of TEAM.entries()) this.both(`snowman${i % SNOWMEN}`, x, y, Math.PI);
  }

  /** Fireworks, ice that was pushed up, islands with firs, crates and barrels in rows. */
  private sights(): void {
    for (let i = 0; i < 9; i++) {
      const [u, v] = [(i % 3) - 1, Math.floor(i / 3) - 1];
      const a = (dice(i, 6) - 0.5) * 0.5;
      this.both('fireworks', SHOW.x + u * SHOW.gap, SHOW.y + v * SHOW.gap, a);
    }
    for (const [k, [x, y]] of CROWNS.entries())
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + k;
        this.both(`spikes${(i + k) % SPIKED}`, x + Math.cos(a) * 50, y + Math.sin(a) * 50, i + k);
      }
    for (const [k, [x, y, r]] of ISLES.entries())
      for (let i = 0; i < 6; i++) {
        const a = (i / 5) * Math.PI * 2 + k;
        const far = i === 5 ? 0 : r - 46;
        this.both(`fir${(i + k) % FIRS}`, x + Math.cos(a) * far, y + Math.sin(a) * far, i);
      }
    const l = ['crate', 'barrel-red', 'crate', 'present3', 'crate', 'barrel-green'];
    for (const [k, [x, y]] of STACKS.entries())
      for (const [i, name] of l.entries()) {
        const [u, v] = [x - 46 + (i % 3) * 46, y - 22 + Math.floor(i / 3) * 44];
        this.both(name, u, v, (dice(k, i) - 0.5) * 0.5);
      }
  }
}

// ---- the sleds on the bank

/** How fast they go, how many of them there are, how many pairs draw one, and how far one pair is
 * before the next; how many pictures a second their legs take, and how high they leap. */
const SLEDS = { fast: 190, n: 2, pairs: 4, gap: 62, first: 74, legs: 11, leaps: 5 } as const;
/** The line they run on, and how long all of it is. */
const trail = ring(EDGE, BANK + DRIFT.line * MUSHING.drift);
const LONG = 4 * (EDGE.x + EDGE.y - 2 * EDGE.r) + 2 * Math.PI * (EDGE.r + BANK);

/** What moves about out there where nobody gets to: huskies and their sleds, by the clock. */
export function lakeRuns(time: number, put: (name: string, m: Mat4) => void): void {
  const size = MUSHING.husky;
  const stands = (
    name: string,
    far: number,
    aside: number,
    up: number,
    long: number,
    wide: number,
  ): void => {
    const p = trail(far);
    put(
      name,
      chain(
        translation(p.x - Math.sin(p.a) * aside, p.y + Math.cos(p.a) * aside, HIGH + up),
        rotation(2, p.a),
        scaling(size),
        translation(-long / 2, -wide / 2, 0),
      ),
    );
  };
  for (let k = 0; k < SLEDS.n; k++) {
    const far = time * SLEDS.fast + (k / SLEDS.n) * LONG;
    stands('dogsled', far, 0, 0, SLED.long, SLED.wide);
    const rope = (SLED.long * size) / 2 - 10 + (TUG.long * size) / 2;
    stands('sled-line', far + rope, 0, 22, TUG.long, TUG.wide);
    for (let i = 0; i < SLEDS.pairs * 2; i++) {
      const pair = i >> 1;
      const beat = time * SLEDS.legs + i * 1.7 + k;
      const on = Math.floor(beat) % STRIDES;
      const up =
        Math.max(0, Math.sin(((beat % STRIDES) / STRIDES) * Math.PI * 2 - 1)) * SLEDS.leaps;
      const at = far + SLEDS.first + pair * SLEDS.gap;
      stands(`husky${on}`, at, i % 2 ? 15 : -15, up, HUSKY.long, HUSKY.wide);
    }
  }
}

// ---- the land about it

/** Low hills of snow with woods on them, and a ring of mountains behind those: as high as one sees up
 * there, and no higher, so that their white tops stand before the sky. */
function beyond(): Beyond {
  const size = 56;
  const off = (x: number, y: number): number =>
    Math.hypot(Math.max(Math.abs(x) - WHOLE.x1, 0), Math.max(Math.abs(y) - WHOLE.y1, 0));
  /** Sharp crests with valleys between them, 0 to 1. */
  const crest = (x: number, y: number, big: number, n: number): number =>
    1 - Math.abs(2 * cloud(x / big, y / big, n) - 1);
  const land = (x: number, y: number): readonly [number, number] => {
    const far = off(x, y);
    const own = dice(x / size, y / size);
    // it begins as high as the bank
    const hill = 1 + cloud(x / 620, y / 620, 3) * 3.4 * Math.min(1, far / 900);
    const rise = Math.min(1, Math.max(0, far - 1900) / 2100);
    const ridge = crest(x, y, 1500, 8);
    const rock = rise * (ridge * ridge * 9.5 + ridge * crest(x, y, 480, 9) * 5);
    const high = Math.floor(hill + rock);
    if (rock > 2.2) {
      const white = high > 5.4 + (cloud(x / 260, y / 260, 10) - 0.5) * 6;
      return [high, white ? (own > 0.8 ? M.snowShade : M.snow) : own > 0.5 ? M.slate : M.slateDark];
    }
    const wood = cloud(x / 470, y / 470, 5) + (dice(x / size, y / size, 6) - 0.5) * 0.08;
    if (far > 260 && wood > 0.5)
      // (no snow on single ones: as white specks in a dark wood they were the busiest thing on the lake)
      return [high + 1, own > 0.8 ? M.pineLight : own > 0.2 ? M.pine : M.pineDark];
    return [high, cloud(x / 300, y / 300, 7) > 0.62 ? M.snowShade : M.snow];
  };
  return {
    inner: WHOLE,
    // as high as one flies, and the eye over that
    eyes: 520,
    out: 9000,
    size,
    haze: { from: 500, over: 4200, air: [0.84, 0.92, 0.99] },
    land,
    boxes: () => [],
  };
}
