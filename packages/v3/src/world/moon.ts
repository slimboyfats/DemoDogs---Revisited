import type { Beyond } from '../engine/afar';
import { sq } from '../engine/exact';
import { NOON, type Light } from '../engine/light';
import { M } from '../engine/materials';
import { normalize } from '../engine/math';
import type { Floor } from '../engine/plain';
import { cloud, dice, waves } from '../models/kit';
import { CRAG, DOMES, LUNAR } from '../models/moon';
import { BOARD } from '../models/stadium';
import { BUILT, HALL, LENGTHS } from '../models/town';
import { STAND } from '../models/trackside';
import type { Course } from './course';
import { LEVEL, type Ground, type Lies } from './ground';
import {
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
import type { Laid, Lie } from './yard';

/**
 * The moon base: an arena in a great crater, grey rock all round it, a black sky with the earth in
 * it, and hardly anything that pulls (air.ts). The dogs live there in domes with tunnels between
 * them, grow what they eat under glass, and have their rocket in the middle of it all. Whatever is
 * knocked off things flies high and takes its time to come down.
 */

/** Its edge: straight along its long sides, where the grandstands are, and round at both ends. */
const EDGE = { x: 2790, y: 2267, r: 2267 } as const;
const SEATS = { n: 5, each: 209 } as const;
const OFF = 114;
export const moonCourse = (): Course => lap(EDGE, OFF);
const out = outside(EDGE);

// ---- where things are in one half of it; the other has the same, turned

/** The rocket stands in the middle, on a round floor. */
export const PAD = { r: 168 } as const;
/** Three domes in a row and one before them, tunnels from each to the next. */
const BASE = { x: 1000, y: 760, apart: 168 } as const;
/** What they eat grows under glass. */
const GLASS = { x: 1080, y: -820 } as const;
/** Panels that catch the sun. */
const SOLAR = { x: 1900, y: -1230, gap: 112, row: 92 } as const;
/** Tanks and barrels: whoever drives into one sets them all off. */
const FUEL = { x: 1900, y: 1250 } as const;
const ROVERS = { x: 620, y: 1730, gap: 84, row: 46 } as const;
/** What they came in, and the crates that came along. */
const LANDER = { x: 985, y: 1690, r: 112 } as const;
/** The dish they listen with. */
const DISH = { x: 900, y: -1720, r: 96 } as const;
const STACKS = [
  [500, 340],
  [500, -340],
  [1610, 470],
  [1610, -470],
] as const;
/** Boulders, a few together. */
const ROCKS = [
  [420, 1120],
  [430, -1250],
  [1360, 1290],
  [1500, -1330],
  [2260, 640],
  [2260, -640],
] as const;

const BIG_PADS = [
  [1990, 1475],
  [1990, -1475],
  [0, 2153],
] as const;
const SMALL_PADS = [
  [420, 0],
  [840, 0],
  [1260, 0],
  [BASE.x - 380, BASE.y],
  [BASE.x + 380, BASE.y],
  [GLASS.x - 320, GLASS.y],
  [GLASS.x + 320, GLASS.y],
  [DISH.x - 420, DISH.y],
  [DISH.x + 420, DISH.y + 60],
  [FUEL.x - 330, FUEL.y + 140],
  [2360, 420],
  [2360, -420],
  [2590, 620],
  [2590, -620],
  [1180, 2000],
  [1180, -2000],
  [0, 850],
  [0, 1500],
] as const;

export const MOON_BASE: Arena = {
  whole: WHOLE,
  sees: 640,
  homes: HOMES,
  poses: { x: -492, y: 206, a: 2.03, round: 0.6 },
  inside: (x, y) => -4 - out(x, y),
  beyond: beyond(),
  // a strip of the black sky stands over the rim, and whoever jumps goes up into it
  looks: { tilt: 23, lens: 59.5, climbs: 0.6 },
  crates: spots(true, [
    [0, 420, 3],
    [1560, 0, 3],
    [BASE.x, BASE.y - 130],
    [GLASS.x, GLASS.y - 260],
    [2443, 850, 2],
    [2443, -850, 2],
    [FUEL.x - 560, FUEL.y + 330],
  ]),
  pads: [...spots(true, BIG_PADS), ...spots(false, SMALL_PADS)],
};

/** The sun as it is where there is no air: white, and shadows with the blue of the earth in them. */
export const MOON_DAY: Light = {
  ...NOON,
  from: normalize([-0.72, -0.58, 0.7]),
  sun: [1, 0.97, 0.92],
  zenith: [0.2, 0.22, 0.35],
  horizon: [0.33, 0.35, 0.51],
  bright: 2.2,
  glint: 3.6,
  // there is no sky to see a thing by on the side that is in the shade, but bright ground all about
  back: 1.3,
};

// ---- the ground

/** What was laid down where something stands: 0 where that is the moon's own ground. */
function floors(x: number, y: number, roll: number): number {
  const mid = Math.hypot(x, y);
  if (mid < PAD.r) return pad(x, y, mid, roll);
  // about the domes: plates of steel, an edge in orange
  for (const { x: u, y: v, r } of UNDER) {
    const far = Math.hypot(x - u, y - v);
    if (far < r) return far > r - 7 ? of(M.orange, 0.35 + roll * 0.3) : plated(x, y, roll);
  }
  // about what grows under glass
  let deep = oblong(x - GLASS.x, y - GLASS.y, 216, 124);
  if (deep > 0) return deep < 7 ? of(M.teal, 0.35 + roll * 0.3) : plated(x, y, roll);
  // the fuel yard: concrete, a warning about its edge
  deep = oblong(x - FUEL.x, y - FUEL.y, 246, 142);
  if (deep > 0) return deep < 13 ? striped(x, y, roll) : poured(x, y, roll);
  // where the rovers stand: a bay for each
  let [u, v] = [x - ROVERS.x, y - ROVERS.y];
  deep = oblong(u, v, 136, 92);
  if (deep > 0) {
    if (deep < 6) return of(M.line, 0.4 + roll * 0.3);
    const bay = Math.abs(((u + ROVERS.gap * 8.5) % ROVERS.gap) - 0) < 3 && Math.abs(v) > 14;
    return bay ? of(M.line, 0.4 + roll * 0.3) : poured(x, y, roll);
  }
  // the panels: each row on a strip of its own
  [u, v] = [x - SOLAR.x, y - SOLAR.y];
  if (Math.abs(u) < 214 && Math.abs(v) < 122 && Math.abs(((v + 460) % SOLAR.row) - 46) > 26)
    return 0;
  if (oblong(u, v, 214, 122) > 0) return plated(x, y, roll);
  return 0;
}

/** Plates of steel, bolted down. */
function plated(x: number, y: number, roll: number): number {
  const [i, j] = [((x % 24) + 24) % 24, ((y % 24) + 24) % 24];
  const e = Math.min(i, 24 - i, j, 24 - j);
  if (e < 1) return of(M.gun, 0.4 + roll * 0.3);
  if (
    Math.max(Math.abs(i - 12), Math.abs(j - 12)) > 8 &&
    Math.abs(i - 12) > 8 &&
    Math.abs(j - 12) > 8
  )
    return of(M.steel, 0.45 + roll * 0.2);
  const own = dice(Math.floor(x / 24), Math.floor(y / 24), 5);
  return of(M.steelDark, 0.3 + own * 0.3 + roll * 0.16);
}

const striped = (x: number, y: number, roll: number): number =>
  of((Math.floor((x + y) / 12) & 1) === 0 ? M.yellow : M.black, 0.4 + roll * 0.25);

function poured(x: number, y: number, roll: number): number {
  const slab = (x + 4800) % 48 < 1 || (y + 4800) % 48 < 1;
  return of(slab ? M.stoneDark : M.stone, 0.32 + waves(x / 22, y / 22, 9) * 0.25 + roll * 0.2);
}

/** The floor the rocket stands on: a warning round it, a cross on it, black where it takes off. */
function pad(x: number, y: number, mid: number, roll: number): number {
  if (mid > PAD.r - 5) return of(M.stoneLight, 0.5 + roll * 0.2);
  if (mid > PAD.r - 22) {
    const turn = (Math.atan2(y, x) / Math.PI + 1) * 24;
    return of(turn % 2 < 1 ? M.yellow : M.black, 0.4 + roll * 0.25);
  }
  const soot = 1 - (mid - 24) / 74 + (waves(x / 8, y / 8, 21) - 0.5) * 1.1;
  if (soot > roll) return of(soot > roll + 0.5 ? M.char : M.ash, 0.3 + roll * 0.4);
  if (Math.abs(mid - 112) < 4) return of(M.white, 0.35 + roll * 0.3);
  if (Math.min(Math.abs(x), Math.abs(y)) < 4 && mid > 96) return of(M.white, 0.35 + roll * 0.3);
  return poured(x, y, roll);
}

/** The floors under the domes, one for each. */
const DOMES_AT = [
  { i: 0, x: BASE.x, y: BASE.y },
  { i: 1, x: BASE.x - BASE.apart, y: BASE.y },
  { i: 2, x: BASE.x + BASE.apart, y: BASE.y },
  { i: 1, x: BASE.x, y: BASE.y + BASE.apart },
] as const;
const UNDER = DOMES_AT.map(({ i, x, y }) => ({ x, y, r: DOMES[i].r * LUNAR.dome + 20 }));

/** From dark to bright: what the moon is made of, one for each step. */
const GREYS = [M.moonDeep, M.moonDark, M.moonSea, M.moon, M.moonLight, M.moonPale] as const;
/** So light, 0 to 1. */
function grey(v: number): number {
  const k = Math.max(0, Math.min(GREYS.length - 0.01, v * GREYS.length));
  return of(GREYS[Math.floor(k)]!, 0.12 + (k % 1) * 0.76);
}

/** A hollow something struck into the ground: how deep it is, and how new, as an old one is worn. */
interface Crater {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly deep: number;
  readonly fresh: number;
  /** Bright streaks go out from it. */
  readonly rays?: boolean;
}

/** The big ones of one half: one drives down into them and out again. */
const STRUCK = [
  [360, -760, 130, 1],
  [1480, 960, 105, 0.8],
  [1560, -900, 118, 0.9],
  [300, 1500, 134, 0.8],
  [1490, 1610, 88, 1],
  [1420, -1640, 108, 1],
  [960, 270, 84, 0.9],
  [1230, -330, 88, 0.8],
  [2040, 560, 74, 0.7],
  [1990, -640, 84, 0.8],
] as const;
/** The small ones: a try for each square of this size. */
const SMALL = { each: 176, least: 9, more: 40 } as const;

/** All of them: neither half has others than the other. */
const CRATERS: readonly Crater[] = (() => {
  const half: Crater[] = STRUCK.map(([x, y, r, fresh], i) => ({
    ...{ x, y, r, fresh, deep: Math.round(r / 21) },
    ...((i === 0 || i === 5) && { rays: true }),
  }));
  /** Whether nothing was laid down there, nor so far about it. */
  const bare = (x: number, y: number, r: number): boolean => {
    for (let k = 0; k < 13; k++) {
      const a = (k / 12) * Math.PI * 2;
      const [u, v] = k === 12 ? [x, y] : [x + Math.cos(a) * r, y + Math.sin(a) * r];
      if (out(u, v) > -8 || floors(u, v, 0) || homely(u, v, 0)) return false;
    }
    return true;
  };
  const { each, least, more } = SMALL;
  for (let j = Math.floor(WHOLE.y0 / each); j < WHOLE.y1 / each; j++)
    for (let i = 0; i < WHOLE.x1 / each; i++) {
      const n = (q: number): number => dice(i, j, q + 70);
      const own = n(0);
      const r = least + own * own * own * more;
      const [x, y] = [(i + 0.1 + n(1) * 0.8) * each, (j + 0.1 + n(2) * 0.8) * each];
      if (x < r + 10 || !bare(x, y, r + 14)) continue;
      if (half.some((c) => Math.hypot(c.x - x, c.y - y) < c.r * 1.2 + r)) continue;
      half.push({ x, y, r, deep: r > 15 ? 1 : 0, fresh: 0.45 + n(3) * 0.55 });
    }
  return half.flatMap((c) => [c, { ...c, x: -c.x, y: -c.y }]);
})();
const FAR = { rim: 1.9, rays: 3.4 } as const;
const about = new Near(CRATERS, (c) => c.r * (c.rays ? FAR.rays : FAR.rim));
const hollow = new Near(
  CRATERS.filter((c) => c.deep > 0),
  (c) => c.r,
);

/** How high the ground stands: in a crater it goes down along a slope to a floor. */
export const moonLies: Lies = (x, y) => {
  let low = 0;
  const by = hollow.at(x, y);
  for (let k = 0; by && k < by.length; k++) {
    const c = by[k]!;
    const [dx, dy] = [x + 0.5 - c.x, y + 0.5 - c.y];
    const t = (dx * dx + dy * dy) / (c.r * c.r);
    if (t < 1) low = Math.max(low, Math.min(c.deep, (1 - t) * 1.6 * c.deep));
  }
  return LEVEL - Math.round(low);
};

/** Away from the sun, flat on the ground. */
const AWAY = { x: 0.778, y: 0.628 } as const;
const smooth = (t: number): number => {
  const v = Math.max(0, Math.min(1, t));
  return v * v * (3 - 2 * v);
};

/** How far the shade of its wall reaches into it, and how broad the wall is that the sun is on. */
const WALLS = { shade: 0.44, lit: 0.2, lip: 0.13 } as const;

/** How much lighter or darker the ground is at a place for one of them: the wall under the sun is in
 * the dark and that across from it is bright, a lip goes round it, and what flew out of it is pale. */
function struck(c: Crater, x: number, y: number, rough: number): number {
  const wob = 1 + (rough - 0.5) * 0.13;
  const [u, v] = [((x - c.x) / c.r) * wob, ((y - c.y) / c.r) * wob];
  const t = Math.hypot(u, v) || 0.01;
  if (t < 1) {
    const { shade, lit } = WALLS;
    if (sq(u - AWAY.x * shade) + sq(v - AWAY.y * shade) > 1) return -0.3 * c.fresh;
    if (sq(u + AWAY.x * lit) + sq(v + AWAY.y * lit) > 1) return 0.18 * c.fresh;
    return -0.055 * c.fresh;
  }
  const to = (u * AWAY.x + v * AWAY.y) / t;
  if (t < 1 + WALLS.lip) return c.fresh * (0.1 - to * 0.07);
  let more = c.fresh * 0.045 * Math.max(0, 1 - (t - 1) / (FAR.rim - 1));
  if (c.rays) {
    const ray = waves((u / t) * 3.1 + c.x, (v / t) * 3.1 + c.y, 17);
    more += Math.max(0, ray - 0.5) * 0.9 * Math.max(0, 1 - (t - 1) / (FAR.rays - 1));
  }
  return more;
}

/** The moon's own ground: dust and stones, darker where the old seas were. */
function dust(x: number, y: number, roll: number, edge: number): number {
  const rough = waves(x / 11, y / 11, 31);
  const sea = smooth(
    (cloud(x / 640, y / 640, 33) + (waves(x / 90, y / 90, 34) - 0.5) * 0.16 - 0.5) / 0.12,
  );
  let v = 0.56 - sea * 0.13 + (waves(x / 210, y / 210, 35) - 0.5) * 0.09;
  v += (rough - 0.5) * 0.07 + (roll - 0.5) * 0.06;
  // the rovers go round along the edge: two ruts
  const rut = Math.abs(Math.abs(edge + OFF) - 26);
  if (rut < 11)
    v -= (Math.floor((Math.abs(x) + Math.abs(y)) / 7) & 1 ? 0.09 : 0.04) * smooth((11 - rut) / 4);
  const by = about.at(x, y);
  for (let k = 0; by && k < by.length; k++) v += struck(by[k]!, x, y, rough);
  // a stone here and there, and its shade
  const stone = dice(x >> 1, y >> 1, 36);
  if (stone > 0.9965) v += 0.14;
  else if (dice((x - 2) >> 1, (y - 1) >> 1, 36) > 0.9965) v -= 0.16;
  return grey(v);
}

const plate = plates(MOON_BASE.pads);

/** What the ground is made of at a place: one sum for what is near and for what is far off. */
export const moonFloor: Floor = (px, py) => {
  const [x, y] = [Math.floor(px) + 0.5, Math.floor(py) + 0.5];
  const roll = dice(x, y);
  const pad = plate(x, y, roll);
  if (pad) return pad;
  const edge = out(x, y);
  if (edge < -8) {
    const home = homely(x, y, roll);
    if (home) return home;
    // what is the same in both halves, turned
    const made = x < 0 ? floors(-x, -y, roll) : floors(x, y, roll);
    if (made) return made;
    if (lined(x, y)) return of(M.line, 0.3 + roll * 0.3);
  }
  return dust(x, y, roll, edge);
};

export const moonGround = (): Ground => (x0, y0, p) => {
  const { n, top, shade, height } = p;
  p.crust.fill(3);
  p.under.fill(M.moonDark);
  p.deep.fill(M.moonDeep);
  p.tall.fill(0);
  p.stem = p.root = M.moon;
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < n; i++, k++) {
      const [x, y] = [x0 + i, y0 + j];
      const f = moonFloor(x, y);
      height[k] = moonLies(x, y);
      top[k] = f & 255;
      shade[k] = f >> 8;
    }
};

// ---- what stands on it

export const layMoon =
  (rules: Rules) =>
  (course: Course, land: Lie): Laid =>
    new MoonBase(course, land, rules).laid;

class MoonBase extends Pitch {
  constructor(course: Course, land: Lie, rules: Rules) {
    super(course, land);
    this.screens(EDGE, 'moon', 593, 742);
    this.rim();
    this.base();
    this.yards();
    this.stacks();
    this.first(rules);
    this.flags();
    // the tower that holds the rocket
    this.put('gantry', 0, 104, -Math.PI / 2);
    this.put('ship', 0, 0);
  }

  /** Boards along the edge, grandstands where it is straight, and the wall of the crater behind
   * them: a low piece before a high one. */
  private rim(): void {
    this.boarded(EDGE);
    const { scenery } = this.laid;
    const { n, each } = SEATS;
    const [low, high] = [CRAG.deep[0] * LUNAR.crag, CRAG.deep[1] * LUNAR.crag];
    let k = 0;
    for (const side of [1, 3]) {
      for (let i = 0; i < n; i++) {
        const along = (i + 0.5 - n / 2) * each;
        this.terrace(k++, ...this.side(EDGE, side, along, STAND.deep / 2 + 1));
        const [x, y, a] = this.side(EDGE, side, along, STAND.deep + 8 + high / 2);
        scenery.push({ name: `crag${3 + (i % 3)}`, x, y, z: 0, a });
      }
    }
    const long = CRAG.long * LUNAR.crag - 8;
    for (let q = 0; q < 4; q++) {
      const front = BOARD.deep + 6 + low / 2;
      const rows = Math.ceil(((EDGE.r + front) * Math.PI) / 2 / long);
      for (let i = 0; i < rows; i++) {
        const [x, y, a] = this.corner(EDGE, q, (i + 0.5) / rows, front);
        this.put(`crag${(i + q) % 3}`, x, y, a, 1);
      }
      const back = front + low / 2 + high / 2 - 34;
      const more = Math.ceil(((EDGE.r + back) * Math.PI) / 2 / long);
      for (let i = 0; i < more; i++) {
        const [x, y, a] = this.corner(EDGE, q, (i + 0.5) / more, back);
        scenery.push({ name: `crag${3 + ((i * 2 + q) % 3)}`, x, y, z: 0, a });
      }
    }
  }

  /** The domes with their tunnels, and what grows under glass. */
  private base(): void {
    for (const { i, x, y } of DOMES_AT) this.both(`dome${i}`, x, y);
    const { x, y, apart } = BASE;
    /** Between the wall of the big one and that of a small one. */
    const mid = (apart + (DOMES[0].r - DOMES[1].r) * LUNAR.dome) / 2;
    this.both('tunnel', x - mid, y);
    this.both('tunnel', x + mid, y);
    this.both('tunnel', x, y + mid, Math.PI / 2);
    for (let i = 0; i + 1 < LENGTHS.length; i++) {
      const u = (LENGTHS[i]! + LENGTHS[i + 1]! - HALL.long) * (BUILT.hall / 2);
      this.both(`hall${i}`, GLASS.x + u, GLASS.y);
    }
  }

  /** The panels, the fuel, the rovers, the lander and the dish. */
  private yards(): void {
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 4; i++)
        this.both('solar', SOLAR.x + (i - 1.5) * SOLAR.gap, SOLAR.y + (j - 1) * SOLAR.row);
    for (let i = 0; i < 4; i++) this.both('fuel', FUEL.x - 123 + i * 82, FUEL.y, 1.571);
    for (let i = 0; i < 10; i++)
      this.both('barrel-red', FUEL.x - 164 + (i % 5) * 82, FUEL.y + (i < 5 ? 84 : -84), i);
    for (const k of [-1, 1]) this.both('tnt', FUEL.x + k * 205, FUEL.y, 0.2 * k);
    for (let i = 0; i < 6; i++) {
      const up = i < 3 ? 1 : -1;
      const u = ROVERS.x + ((i % 3) - 1) * ROVERS.gap;
      this.both(`rover${(i * 2) % 3}`, u, ROVERS.y + up * ROVERS.row, up * 1.571);
    }
    this.both('lander', LANDER.x, LANDER.y, 0.4);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const name = i === 2 ? 'barrel-green' : 'crate-moon';
      const [c, s] = [Math.cos(a) * LANDER.r, Math.sin(a) * LANDER.r];
      this.both(name, LANDER.x + c, LANDER.y + s, a + dice(i, 8));
    }
    this.both('radar', DISH.x, DISH.y, 0.6);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.7;
      const [c, s] = [Math.cos(a) * DISH.r, Math.sin(a) * DISH.r];
      this.both(`moonrock${i % 4}`, DISH.x + c, DISH.y + s, i);
    }
  }

  /** Crates in rows, what sets them off in the middle, and boulders. */
  private stacks(): void {
    const l = ['crate-moon', 'barrel-red', 'crate-moon', 'crate-moon', 'tnt', 'crate-moon'];
    for (const [k, [x, y]] of STACKS.entries())
      for (const [i, name] of l.entries())
        this.both(
          name,
          x - 46 + (i % 3) * 46,
          y - 23 + Math.floor(i / 3) * 46,
          (dice(k, i) - 0.5) * 0.5,
        );
    for (const [k, [u, v]] of ROCKS.entries())
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + k + dice(k, i, 2);
        const far = 40 + dice(k, i, 3) * 26;
        this.both(
          `moonrock${(i + k) % 4}`,
          u + Math.cos(a) * far,
          v + Math.sin(a) * far,
          i * 2 + k,
        );
      }
  }
}

/** Grey hills out to low mountains, so that the black sky begins right over the rim. */
function beyond(): Beyond {
  const size = 56;
  /** How far off the arena a place is. */
  const off = (x: number, y: number): number =>
    Math.hypot(Math.max(Math.abs(x) - WHOLE.x1, 0), Math.max(Math.abs(y) - WHOLE.y1, 0));
  const high = (x: number, y: number): number => {
    const f = Math.min(1, Math.max(0, off(x, y) - 700) / 3400);
    const hill = cloud(x / 1700, y / 1700, 3) * 0.72 + cloud(x / 560, y / 560, 4) * 0.28;
    return Math.max(0, Math.floor((f * (40 + Math.max(0, hill - 0.3) * 1150)) / size));
  };
  const tones = [M.moonSea, M.moon, M.moonLight] as const;
  return {
    inner: WHOLE,
    // one flies high here, and the eye is over that
    eyes: 760,
    out: 9000,
    size,
    sky: 'space',
    // there is no air, but what is far off had better look it
    haze: { from: 1100, over: 6500, air: [0.34, 0.36, 0.49] },
    land: (x, y) => [high(x, y), tones[Math.min(2, Math.floor(cloud(x / 900, y / 900, 6) * 3))]!],
    boxes: () => [],
  };
}
