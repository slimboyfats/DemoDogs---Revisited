import type { Beyond, Boxed } from '../engine/afar';
import { NOON, type Light } from '../engine/light';
import { M } from '../engine/materials';
import { chain, normalize, rotation, scaling, translation, type Mat4 } from '../engine/math';
import type { Floor } from '../engine/plain';
import { BEACH, COASTER, HUT, RAILS } from '../models/beach';
import { cloud, dice, waves } from '../models/kit';
import { BOARD } from '../models/stadium';
import { STAND } from '../models/trackside';
import { star } from '../models/wheel';
import type { Course } from './course';
import { LEVEL, type Ground } from './ground';
import { Leans, pawed, smooth, toned } from './leans';
import {
  HOME,
  homely,
  HOMES,
  lap,
  lined,
  Near,
  oblong,
  of,
  outside,
  Pitch,
  plates,
  spots,
  WHOLE,
  type Arena,
  type Rules,
} from './pitch';
import { Ways } from './ways';
import type { Laid, Lie } from './yard';

/**
 * The fair: an arena on a beach, the sea all round it. In the middle stands the giant wheel, and that
 * is a bowling ball (game/wheel.ts): a lane of planks leads from it to each of the homes, with ten
 * skittles as high as a house before it. The rides stand about on the sand with a lot of room between
 * them, huts in stripes along its edge, and a roller coaster goes by behind the grandstands.
 */

/** Its edge: straight for a good part of its long sides, and round at both ends. */
const EDGE = { x: 2790, y: 2267, r: 1400 } as const;
/** The grandstands in the middle of its long sides. */
const SEATS = { n: 5, each: 209 } as const;
/** The boardwalk along the edge: how far its middle is from that, and half its width. */
const WALK = { off: 108, half: 74 } as const;
export const fairCourse = (): Course => lap(EDGE, WALK.off);
const out = outside(EDGE);

// ---- where things are in one half of it; the other has the same, turned

/** The floor under the wheel, and how far the points of the star on it go. */
const PLAZA = { r: 236, star: 196 } as const;
/** The lane from there to the dome, half as wide as it is. */
const LANE = { half: 72, till: HOME.x - HOME.r } as const;
/** Ten skittles in a triangle, its point to the wheel: how far apart the rows are, and those in one;
 * and the floor they stand on, about the middle of them. */
export const PINS = { x: 1330, row: 50, gap: 58, rows: 4 } as const;
const DECK = { x: PINS.x + PINS.row * 1.5, long: 128, wide: 134 } as const;
const BIGTOP = { x: 1000, y: 800, r: 124 } as const;
/** Two rows of stalls. */
const STALLS = { x: 1080, y: -820, n: 5, gap: 92, row: 66 } as const;
const CAROUSEL = { x: 2040, y: 1330, r: 104 } as const;
/** A steel floor with bumper cars on it. */
const DODGEMS = { x: 2030, y: -1300, long: 232, wide: 138 } as const;
/** The tower with a slide round it, and presents about its foot. */
const SLIDE = { x: 950, y: 1700, r: 96, about: 142 } as const;
/** Boxes full of fireworks: one sets off the next. */
const SHOW = { x: 900, y: -1700, gap: 54, half: 98 } as const;
/** A castle of sand with parasols about it. */
const CASTLE = { x: 1590, y: 1790, about: 128 } as const;
const VANS = [
  [1500, -960, 2.5],
  [560, 980, 0.5],
] as const;
/** Presents, side by side. */
const STACKS = [
  [500, 360],
  [500, -360],
  [1610, 480],
  [1610, -480],
] as const;
/** Palms, three and three. */
const PALMS = [
  [430, 1310],
  [420, -1180],
  [1500, 1180],
  [1500, -1420],
  [2420, 330],
  [2420, -330],
] as const;

const BIG_PADS = [
  [2300, 1700],
  [2300, -1700],
  [0, 2153],
] as const;
const SMALL_PADS = [
  [470, 0],
  [930, 0],
  [1170, 0],
  [BIGTOP.x - 380, BIGTOP.y],
  [BIGTOP.x + 380, BIGTOP.y],
  [STALLS.x - 370, STALLS.y],
  [STALLS.x + 370, STALLS.y],
  [SHOW.x - 400, SHOW.y],
  [SHOW.x + 420, SHOW.y],
  [CAROUSEL.x - 330, CAROUSEL.y],
  [2360, 560],
  [2360, -560],
  [2676, 420],
  [2676, -420],
  [1180, 2150],
  [1180, -2150],
  [0, 850],
  [0, 1500],
] as const;

/** Islands: where they are, how far they reach, and how many blocks high they are. */
const ISLANDS = [
  { x: 7600, y: 1500, r: 900, high: 3, rock: true },
  { x: -7900, y: -2300, r: 2300, high: 17, rock: false },
  { x: -6400, y: 3300, r: 900, high: 3, rock: false },
  { x: 2600, y: 8200, r: 1500, high: 8, rock: false },
  { x: -2300, y: -8300, r: 1300, high: 7, rock: false },
  { x: 8200, y: -4600, r: 1200, high: 6, rock: false },
] as const;

export const FAIR: Arena = {
  whole: WHOLE,
  sees: 640,
  homes: HOMES,
  // the wheel stands behind it, the lighthouse beside that, and the sun is at one's back
  poses: { x: -564, y: 82, a: 2.475, round: 0.5 },
  inside: (x, y) => -4 - out(x, y),
  beyond: beyond(),
  // the wheel, the coaster and a strip of the sky stand over the rim
  looks: { tilt: 23, lens: 59.5, climbs: 0.6 },
  crates: spots(true, [
    [0, 420, 3],
    [1560, 0, 3],
    [BIGTOP.x, BIGTOP.y - 200],
    [STALLS.x, STALLS.y - 230],
    [2443, 850, 2],
    [2443, -850, 2],
    [CAROUSEL.x - 560, CAROUSEL.y + 260],
  ]),
  pads: [...spots(true, BIG_PADS), ...spots(false, SMALL_PADS)],
};

/** A summer's morning by the sea. */
export const FAIR_DAY: Light = {
  ...NOON,
  from: normalize([-0.64, -0.52, 0.8]),
  sun: [1, 0.91, 0.74],
  bright: 1.32,
  // (blue light alone would make the sand green in the shade)
  zenith: [0.3, 0.32, 0.8],
  horizon: [0.76, 0.66, 0.96],
};

// ---- the ground

/** Boards the sea has bleached, laid along `u`: each has a tone of its own, and a dark line round it. */
function planks(u: number, v: number, roll: number, light = 0): number {
  const row = Math.floor(v / 12);
  const on = u + dice(row, 3) * 130;
  if (((v % 12) + 12) % 12 < 1 || ((on % 130) + 130) % 130 < 1)
    return of(M.saltDark, 0.4 + roll * 0.3);
  const own = dice(row, Math.floor(on / 130), 4) + light;
  const vein = waves(u / 26, v / 3, 11) * 0.3;
  return of(own > 0.62 ? M.cream : M.saltShade, 0.16 + (own % 0.62) * 0.6 + vein + roll * 0.12);
}

/** A round floor in slices of two colours with a white rim, as a parasol is from above. */
function round(
  far: number,
  r: number,
  turn: number,
  [a, b]: readonly number[],
  roll: number,
): number {
  if (far > r - 6) return of(M.white, 0.35 + roll * 0.3);
  return of(Math.floor(turn * 16) % 2 ? a! : b!, 0.32 + roll * 0.36);
}

/** The floors that are round: where, how big, and in what colours. */
const ROUNDS = [
  { ...BIGTOP, m: [M.kerbRed, M.cream] },
  { ...CAROUSEL, m: [M.sky, M.cream] },
  { ...SLIDE, m: [M.butter, M.coral] },
] as const;

/** Whether a place is in an arrow on the lane that points away from the wheel, one after another. */
function arrow(x: number, y: number): boolean {
  const u = (x - 330) % 230;
  if (x < 330 || x > PINS.x - 90) return false;
  const back = 52 - u - Math.abs(y);
  return back > 0 && back < 24 && Math.abs(y) < 34;
}

/** What was laid down where something stands: 0 where that is sand. */
function floors(x: number, y: number, roll: number): number {
  const off = Math.abs(y);
  // where the skittles stand: a white floor with a red edge
  let deep = oblong(x - DECK.x, y, DECK.long, DECK.wide);
  if (deep > 0) {
    if (deep < 10) return of(M.kerbRed, 0.35 + roll * 0.3);
    return deep < 14 ? of(M.white, 0.4) : planks(x, y, roll, 0.4);
  }
  if (off < LANE.half && x < LANE.till) {
    if (off > LANE.half - 7) return of(M.white, 0.35 + roll * 0.3);
    if (off > LANE.half - 15) return of(M.kerbRed, 0.35 + roll * 0.3);
    return arrow(x, y) ? of(M.kerbRed, 0.35 + roll * 0.3) : planks(x, y, roll, 0.3);
  }
  for (const { x: u, y: v, r, m } of ROUNDS) {
    const far = Math.hypot(x - u, y - v);
    if (far < r) return round(far, r, Math.atan2(y - v, x - u) / (Math.PI * 2) + 1, m, roll);
  }
  // under the stalls: boards, a white edge round them
  deep = oblong(x - STALLS.x, y - STALLS.y, (STALLS.n * STALLS.gap) / 2 + 14, STALLS.row + 46);
  if (deep > 0) return deep < 7 ? of(M.white, 0.35 + roll * 0.3) : planks(y, x, roll);
  // the bumper cars have a floor of steel, and black and yellow about it
  deep = oblong(x - DODGEMS.x, y - DODGEMS.y, DODGEMS.long, DODGEMS.wide);
  if (deep > 0) {
    if (deep < 14)
      return of((Math.floor((x + y) / 14) & 1) === 0 ? M.yellow : M.coal, 0.4 + roll * 0.25);
    const seam = ((x % 40) + 40) % 40 < 1 || ((y % 40) + 40) % 40 < 1;
    const own = dice(Math.floor(x / 40), Math.floor(y / 40), 5);
    return of(seam ? M.steelDark : M.steel, 0.3 + own * 0.4 + roll * 0.14);
  }
  // the fireworks: keep off
  deep = oblong(x - SHOW.x, y - SHOW.y, SHOW.half, SHOW.half);
  if (deep > 0) {
    if (deep < 13)
      return of((Math.floor((x + y) / 13) & 1) === 0 ? M.kerbRed : M.white, 0.35 + roll * 0.3);
    return planks(x, y, roll, -0.2);
  }
  return 0;
}

/** Under the wheel: a great yellow star on blue, rings in red and white about it. */
function plaza(x: number, y: number, mid: number, roll: number): number {
  const { r, star: points } = PLAZA;
  const tone = 0.32 + roll * 0.36;
  if (mid > r - 7) return of(M.white, tone);
  if (mid > r - 26) {
    const turn = (Math.atan2(y, x) / Math.PI + 1) * 20;
    return of(Math.floor(turn) % 2 ? M.white : M.kerbRed, tone);
  }
  if (mid > r - 32) return of(M.white, tone);
  // one of its points to each of the homes would need an even number of them: this one looks aside
  if (star(x, y, points)) return of(star(x, y, points - 15) ? M.butter : M.white, tone);
  const tile = ((x % 16) + 16) % 16 < 1 || ((y % 16) + 16) % 16 < 1;
  return of(M.sky, tile ? 0.16 : tone);
}

/** Ways of boards from the wheel to the rides, from one of those to the next and on to the walk along
 * the edge: seen from above the fair is a wheel as well. */
const ways = new Ways(
  (
    [
      [[0, 0], [BIGTOP.x, BIGTOP.y], 70],
      [[0, 0], [STALLS.x, STALLS.y], -70],
      [[BIGTOP.x, BIGTOP.y], [CAROUSEL.x, CAROUSEL.y], -90],
      [[STALLS.x, STALLS.y], [DODGEMS.x, DODGEMS.y], 90],
      [[BIGTOP.x, BIGTOP.y], [SLIDE.x, SLIDE.y], 80],
      [[STALLS.x, STALLS.y], [SHOW.x, SHOW.y], -80],
      [[CAROUSEL.x, CAROUSEL.y], [2442, 1616], 0],
      [[DODGEMS.x, DODGEMS.y], [2460, -1591], 0],
      [[SLIDE.x, SLIDE.y], [SLIDE.x, 2110], 0],
      [[SHOW.x, SHOW.y], [SHOW.x, -2110], 0],
    ] as const
  ).map(([from, to, bow]) => ({ from, to, bow, half: 42 })),
);

const SUN = new Leans(FAIR_DAY);
const SANDS = toned([M.beachDeep, M.beachDark, M.beach, M.beachLight], 2);
/** What the sand is raked round, in rings: where that is, how big, and how far out they go. */
const RAKED = { each: 23, out: 330 } as const;
const raked = new Near(
  () =>
    [
      ...[{ x: 0, y: 0, r: PLAZA.r }, BIGTOP, CAROUSEL, SLIDE, { ...SHOW, r: 120 }],
      ...[
        { ...STALLS, r: 226 },
        { ...DODGEMS, r: 226 },
        { ...CASTLE, r: 40 },
      ],
    ].flatMap(({ x, y, r }) =>
      (x || y ? [x, -x] : [x]).map((u) => ({ x: u, y: u < 0 ? -y : y, r })),
    ),
  ({ r }) => r + RAKED.out,
);

/** Sand: it lies in broad heaves, bright where they look to the sun and golden where they do not. It is
 * raked in rings round whatever stands there, as in a garden of stones; where it is not, the wind has
 * drawn waves into it here and there, and dogs went over it. */
function sand(x: number, y: number, roll: number): number {
  // a shell here and there
  if (dice(x >> 2, y >> 2, 36) > 0.9994) return of(M.white, 0.5);
  const broad = waves(x / 620, y / 540, 12) - 0.5;
  const soft = waves(x / 150, y / 150, 7) - 0.5;
  let up = SUN.hills(x, y, 210, 13, 46) + SUN.hills(x, y, 64, 6, 9) + SUN.hills(x, y, 17, 5, 1);
  let wind = smooth((waves(x / 190, y / 130, 10) - 0.42) / 0.26);
  const l = raked.at(x, y);
  if (l)
    for (const { x: u, y: v, r } of l) {
      const [a, b] = [x - u, y - v];
      const far = Math.hypot(a, b);
      const off = (far - r) / RAKED.out;
      if (off > 1 || off < 0) continue;
      const much = smooth((1 - off) * 3);
      up += SUN.waves(far / RAKED.each, a / far, b / far) * 0.17 * much;
      wind *= 1 - much;
    }
  if (wind > 0) {
    const bent = waves(x / 74, y / 74, 8) * 4.4 + waves(x / 21, y / 21, 9) * 0.45;
    up += SUN.waves(x / 13.5 + y / 54 + bent, 0.97, 0.24) * 0.08 * wind;
  }
  const light = (0.71 + broad * 0.16 + soft * 0.08) * SUN.light(up);
  return SANDS(pawed(x, y) ? light * 0.74 : light, roll);
}

/** What such a way is made of: boards across it, a frame along its edges, and sand blown over those. */
function boards(x: number, y: number, roll: number): number {
  const { along, off, half } = ways;
  const edge = half - Math.abs(off);
  if (edge < 3 + waves(x / 19, y / 19, 15) * 11 - 4) return 0;
  if (edge < 7) return of(M.white, 0.3 + roll * 0.3);
  return planks(off, along, roll, 0.12);
}

const plate = plates(FAIR.pads);

/** What the ground is made of at a place: one sum for what is near and for what is far off. */
export const fairFloor: Floor = (px, py) => {
  const [x, y] = [Math.floor(px) + 0.5, Math.floor(py) + 0.5];
  const roll = dice(x, y);
  const pad = plate(x, y, roll);
  if (pad) return pad;
  const edge = out(x, y);
  // the boardwalk: its boards lie across the way that goes round
  const walk = Math.abs(edge + WALK.off);
  if (walk < WALK.half) {
    if (walk > WALK.half - 7) return of(M.white, 0.35 + roll * 0.3);
    return planks(edge, along(x, y), roll);
  }
  const home = homely(x, y, roll);
  if (home) return home;
  const mid = Math.hypot(x, y);
  if (mid < PLAZA.r) return plaza(x, y, mid, roll);
  // what is the same in both halves, turned
  const made = x < 0 ? floors(-x, -y, roll) : floors(x, y, roll);
  if (made) return made;
  if (x < 0 ? ways.on(-x, -y) : ways.on(x, y)) {
    const board = boards(x, y, roll);
    if (board) return board;
  }
  if (lined(x, y)) return of(M.white, 0.35 + roll * 0.25);
  return sand(x, y, roll);
};

/** How far along the edge a place is: so much round a corner, or on along a side. */
function along(x: number, y: number): number {
  const [u, v] = [Math.abs(x) - EDGE.x + EDGE.r, Math.abs(y) - EDGE.y + EDGE.r];
  if (u > 0 && v > 0) return Math.atan2(v, u) * (EDGE.r - WALK.off);
  return u > v ? y : x;
}

export const fairGround = (): Ground => (x0, y0, p) => {
  const { n, top, shade } = p;
  p.height.fill(LEVEL);
  p.crust.fill(3);
  p.under.fill(M.beachDark);
  p.deep.fill(M.beachDeep);
  p.tall.fill(0);
  p.stem = p.root = M.beach;
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < n; i++, k++) {
      const f = fairFloor(x0 + i, y0 + j);
      top[k] = f & 255;
      shade[k] = f >> 8;
    }
};

// ---- what stands on it

export const layFair =
  (rules: Rules) =>
  (course: Course, land: Lie): Laid =>
    new Fair(course, land, rules).laid;

/** Behind the boards: so many places in a row of them, huts on the first of those and palms on the
 * rest, and how far apart they are. */
const HUTS = { of: 6, n: 4, apart: HUT.wide * BEACH.hut + 9 } as const;
/** How far behind the edge the middle of the roller coaster is. */
const RIDE = BOARD.deep + STAND.deep + 60 + (COASTER.deep * BEACH.coaster) / 2;

class Fair extends Pitch {
  constructor(course: Course, land: Lie, rules: Rules) {
    super(course, land);
    this.screens(EDGE, 'fair', 522, 742);
    this.rim(rules);
    this.rides();
    this.pins();
    this.beach();
    this.first(rules, ['present0', 'present1', 'present2', 'present3'], 'fireworks');
    this.flags(rules);
    for (const k of [-1, 1])
      this.laid.flocks.push(
        { kind: 'gull', x: k * 1500, y: k * 1650, r: 190, n: 6, does: 'soars' },
        { kind: 'gull', x: k * 1560, y: -k * 700, r: 46, n: 6 },
        { kind: 'gull', x: k * 300, y: k * 700, r: 40, n: 5 },
      );
    this.put('wheel-stand', 0, 0);
  }

  /** Boards along the edge; behind them grandstands and the coaster, huts and palms. */
  private rim(rules: Rules): void {
    this.boarded(EDGE, rules);
    const { scenery } = this.laid;
    const { n, each } = SEATS;
    const { pieces, long } = COASTER;
    let k = 0;
    for (const side of [1, 3]) {
      for (let i = 0; i < n; i++)
        this.terrace(k++, ...this.side(EDGE, side, (i + 0.5 - n / 2) * each, STAND.deep / 2 + 1));
      for (let i = 0; i < pieces; i++) {
        const [x, y, a] = this.side(
          EDGE,
          side,
          (pieces / 2 - i - 0.5) * long * BEACH.coaster,
          RIDE,
        );
        scenery.push({ name: `coaster${i}`, x, y, z: 0, a });
      }
    }
    const { apart } = HUTS;
    const behind = BOARD.deep + 14 + (HUT.long * BEACH.hut) / 2;
    /** One of them, `i` places along; `a`: which way outwards is, less a quarter turn. */
    const stands = (i: number, [x, y, a]: readonly [number, number, number]): void => {
      if (i % HUTS.of < HUTS.n) {
        // blue ones and green ones at one end of it, yellow and pink ones at the other
        const own = (Math.floor(i / HUTS.of) + (i % 2)) % 2;
        this.put(`hut${x < 0 ? own * 3 : 1 + own}`, x, y, a - Math.PI / 2);
      } else if (i % HUTS.of === HUTS.n) {
        const [c, s] = [-Math.sin(a), Math.cos(a)];
        const far = 26 + dice(i, 7) * 30;
        const z = 0;
        scenery.push({ name: `palm${i % 3}`, x: x + c * far, y: y + s * far, z, a: i * 2 });
      }
    };
    for (let q = 0; q < 4; q++) {
      const half = (q % 2 ? EDGE.x : EDGE.y) - EDGE.r;
      const from = q % 2 ? (n * each) / 2 + 40 : 0;
      for (const way of from ? [-1, 1] : [1]) {
        const all = Math.floor((from ? half - from : half * 2) / apart);
        for (let i = 0; i < all; i++)
          stands(
            i,
            this.side(
              EDGE,
              q,
              from ? way * (from + (i + 0.5) * apart) : (i + 0.5) * apart - half,
              behind,
            ),
          );
      }
      const all = Math.floor(((EDGE.r + behind) * Math.PI) / 2 / apart);
      for (let i = 0; i < all; i++) stands(i, this.corner(EDGE, q, (i + 0.5) / all, behind));
    }
  }

  /** The big top, the carousel, the slide, bumper cars, and stalls. */
  private rides(): void {
    this.both('bigtop', BIGTOP.x, BIGTOP.y);
    this.both('carousel', CAROUSEL.x, CAROUSEL.y);
    this.both('slide', SLIDE.x, SLIDE.y, 0.6);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const [c, s] = [Math.cos(a) * SLIDE.about, Math.sin(a) * SLIDE.about];
      this.both(`present${i % 4}`, SLIDE.x + c, SLIDE.y + s, a + dice(i, 8));
    }
    const { x, y } = DODGEMS;
    for (let i = 0; i < 10; i++) {
      const [u, v] = [(i % 5) - 2, i < 5 ? 1 : -1];
      const [on, off] = [(dice(i, 1) - 0.5) * 24, (dice(i, 2) - 0.5) * 30];
      this.both(`dodgem${(i * 3) % 5}`, x + u * 84 + on, y + v * 58 + off, dice(i, 3) * 6.3);
    }
    for (let i = 0; i < STALLS.n * 2; i++) {
      const [u, up] = [(i % STALLS.n) - (STALLS.n - 1) / 2, i < STALLS.n ? 1 : -1];
      this.both(
        `booth${(i * 3 + (i < STALLS.n ? 0 : 2)) % 4}`,
        STALLS.x + u * STALLS.gap,
        STALLS.y + up * STALLS.row,
      );
    }
    for (const [u, v, a] of VANS) this.both('icevan', u, v, a);
    for (let i = 0; i < 9; i++) {
      const [u, v] = [(i % 3) - 1, Math.floor(i / 3) - 1];
      this.both(
        'fireworks',
        SHOW.x + u * SHOW.gap,
        SHOW.y + v * SHOW.gap,
        (dice(i, 6) - 0.5) * 0.5,
      );
    }
  }

  /** The skittles before each of the homes. */
  private pins(): void {
    for (let row = 0; row < PINS.rows; row++)
      for (let i = 0; i <= row; i++)
        this.both('skittle', PINS.x + row * PINS.row, (i - row / 2) * PINS.gap);
  }

  /** Presents in rows with what sets them off in the middle; palms, and the castle of sand. */
  private beach(): void {
    for (const [k, [x, y]] of STACKS.entries())
      for (let i = 0; i < 8; i++) {
        const name = i === 5 ? 'fireworks' : `present${(i + k) % 4}`;
        this.both(name, x - 60 + (i % 4) * 40, y - 20 + (i >> 2) * 40, (dice(k, i) - 0.5) * 0.6);
      }
    for (const [k, [u, v]] of PALMS.entries())
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + k;
        this.both(`palm${(i + k) % 3}`, u + Math.cos(a) * 44, v + Math.sin(a) * 44, i * 2 + k);
      }
    const { x, y, about } = CASTLE;
    this.both('sandcastle', x, y, 0.4);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.5;
      this.both(`parasol${i % 4}`, x + Math.cos(a) * about, y + Math.sin(a) * about, a + 1);
    }
  }
}

// ---- the train on the roller coaster

/** How many cars it has, how far apart they are on its line, how big they are drawn; how fast it is
 * pulled up the first hill, how hard it is pulled down the others, in blocks of the coaster's, and
 * how many seconds it stands in the tent. */
const TRAIN = { cars: 6, apart: 25, big: 2, least: 34, pull: 95, waits: 3 } as const;
/** When its first car is at each point of the line. */
const WHEN: readonly number[] = (() => {
  const top = Math.max(...RAILS.map((p) => p.z));
  let t = 0;
  let over = false;
  return RAILS.map(({ z }) => {
    const was = t;
    over ||= z > top - 1;
    const fast = over ? Math.sqrt(2 * TRAIN.pull * (top - z)) : 0;
    t += 1 / Math.max(TRAIN.least, fast * 0.86);
    return was;
  });
})();
const LASTS = WHEN.at(-1)! + TRAIN.waits;

/** Which point of its line it has got to, `t` seconds after it set out. */
function reached(t: number): number {
  let [a, b] = [0, WHEN.length - 1];
  while (a < b) {
    const mid = (a + b + 1) >> 1;
    if (WHEN[mid]! <= t) a = mid;
    else b = mid - 1;
  }
  return a;
}

/** What moves about out there where nobody gets to: a train on each of the coasters, by the clock. */
export function fairRuns(time: number, put: (name: string, m: Mat4) => void): void {
  const size = BEACH.coaster;
  const half = (COASTER.pieces * COASTER.long) / 2;
  for (const side of [0, 1]) {
    // one is half way round when the other sets out
    const at = reached((time + (side * LASTS) / 2) % LASTS);
    for (let i = 0; i < TRAIN.cars; i++) {
      const p = RAILS[at - i * TRAIN.apart];
      if (!p || at >= RAILS.length - 1) continue;
      const m = chain(
        rotation(2, side * Math.PI),
        translation((p.x - half) * size, EDGE.y + RIDE + p.y * size, p.z * size),
        rotation(1, -p.a),
        scaling(TRAIN.big),
        translation(-17, -12, 0),
      );
      put('train-car', m);
    }
  }
}

// ---- the sea

/** Sand out to the sea, islands in that with a lighthouse on the nearest of them, boats with white
 * sails, and balloons over the water. */
function beyond(): Beyond {
  const size = 56;
  /** How far off the arena a place is. */
  const off = (x: number, y: number): number =>
    Math.hypot(Math.max(Math.abs(x) - WHOLE.x1, 0), Math.max(Math.abs(y) - WHOLE.y1, 0));
  /** How far out on the water, less than nothing on the beach. */
  const sea = (x: number, y: number): number =>
    off(x, y) - 520 + (cloud(x / 700, y / 700, 3) - 0.5) * 460;
  const land = (x: number, y: number): readonly [number, number] => {
    const far = sea(x, y);
    if (far < -56) return [0, cloud(x / 300, y / 300, 5) > 0.5 ? M.beachLight : M.beach];
    if (far < 0) return [0, M.beachDark];
    for (const { x: u, y: v, r, high, rock } of ISLANDS) {
      const k = 1 - Math.hypot(x - u, y - v) / r + (cloud(x / 420, y / 420, 8) - 0.5) * 0.4;
      if (k <= -0.05) continue;
      // (white would only twinkle there: it is less than a point high)
      if (k <= 0) return [0, M.water];
      const h = Math.floor(k * 1.35 * high);
      if (h < 1) return [0, rock ? M.stone : M.beachLight];
      if (rock) return [h, h > 2 ? M.grassLight : M.stone];
      const tone = cloud(x / 360, y / 360, 6);
      return [h, tone > 0.58 ? M.grassLight : tone < 0.4 ? M.leaf : M.grass];
    }
    if (far < 70) return [0, M.foam];
    // the waves lie along the shore, and it is darker further out
    const wave = Math.sin(far / 95 + cloud(x / 500, y / 500, 9) * 7);
    if (far < 1500 && wave > 0.93) return [0, far < 500 ? M.foam : M.water];
    return [0, far + cloud(x / 800, y / 800, 4) * 900 < 1150 ? M.water : M.waterDark];
  };
  const at = (v: number): number => Math.floor(v / size) * size;
  /** What is out there: a lighthouse, boats, balloons over the sea. */
  const afloat = (): Boxed[] => {
    const boxes: Boxed[] = [];
    const adds = (x: number, y: number, ...l: readonly (readonly number[])[]): void => {
      for (const [a, b, z, long, wide, high, m] of l)
        boxes.push([at(x) + a! * size, at(y) + b! * size, z!, long!, wide!, high!, m!]);
    };
    // the lighthouse, in red and white
    const [light] = ISLANDS;
    adds(
      light.x,
      light.y,
      ...[0, 1, 2, 3].map((i) => [0, 0, i * 2, 2, 2, 2, i % 2 ? M.kerbRed : M.white]),
      [-1, -1, 8, 4, 4, 1, M.stoneDark],
      [0, 0, 9, 2, 2, 1, M.lamp],
      [0, 0, 10, 2, 2, 1, M.kerbRed],
    );
    // boats, all of them on the same wind: a sail in steps, and a small one before it
    const step = 1500;
    for (let j = -6; j < 6; j++)
      for (let i = -7; i < 7; i++) {
        const [x, y] = [(i + 0.15 + dice(i, j, 1) * 0.7) * step, (j + dice(i, j, 2) * 0.7) * step];
        const far = sea(x, y);
        if (dice(i, j, 3) > 0.62 || far < 700 || far > 5600) continue;
        if (land(x + 224, y)[0] || land(x, y)[0]) continue;
        const m = [M.kerbRed, M.blue, M.wood, M.teal][Math.floor(dice(i, j, 4) * 4)]!;
        const sail = [M.white, M.white, M.white, M.coral, M.butter][Math.floor(dice(i, j, 5) * 5)]!;
        const along = dice(i, j, 6) > 0.5;
        const way = dice(i, j, 7) > 0.5 ? 1 : -1;
        const at = (k: number, z: number, long: number, high: number, of: number): number[] =>
          along
            ? [way > 0 ? k : -k - long + 1, 0, z, long, 1, high, of]
            : [0, way > 0 ? k : -k - long + 1, z, 1, long, high, of];
        adds(
          x,
          y,
          at(0, 0, 5, 1, m),
          at(0, 1, 1, 1, sail),
          at(1, 1, 1, 4, sail),
          at(2, 1, 1, 3, sail),
          at(3, 1, 1, 2, sail),
        );
      }
    // balloons in stripes, no higher over the sea than a driver's picture goes
    const colours = [
      [M.kerbRed, M.white],
      [M.yellow, M.orange],
      [M.blue, M.white],
      [M.kerbRed, M.yellow],
      [M.pink, M.white],
      [M.purple, M.yellow],
    ] as const;
    for (const [i, [x, y, z]] of (
      [
        [5900, -1500, 3],
        [6300, 3300, 4],
        [-6000, 700, 3],
        [-5600, -3400, 4],
        [900, 5900, 4],
        [-900, -6000, 3],
      ] as const
    ).entries()) {
      const [a, b] = colours[i]!;
      const east = Math.abs(x) > Math.abs(y);
      adds(x, y, [0, 0, z, 1, 1, 1, M.wood], [0, 0, z + 2, 1, 1, 1, b]);
      for (let k = -2; k <= 2; k++) {
        const m = k % 2 ? b : a;
        const half = k === -2 || k === 2 ? 1 : 2;
        const slab = (r: number, up: number, high: number): number[] =>
          east ? [-r, k, up, r * 2 + 1, 1, high, m] : [k, -r, up, 1, r * 2 + 1, high, m];
        adds(x, y, slab(half, z + 4, 3));
        if (half === 2) adds(x, y, slab(1, z + 3, 5));
      }
    }
    return boxes;
  };
  return {
    inner: WHOLE,
    // as high as one flies, and the eye over that
    eyes: 520,
    out: 9000,
    size,
    haze: { from: 700, over: 5200 },
    land,
    boxes: afloat,
  };
}
