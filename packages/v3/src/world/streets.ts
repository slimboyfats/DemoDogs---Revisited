import { M } from '../engine/materials';
import { dice, waves, within } from '../models/kit';
import { BUILT, HALL, HOUSES, plot } from '../models/town';
import { STAND } from '../models/trackside';
import type { Course, Place, Stand } from './course';
import { Meadow } from './grass';
import { LEVEL, type Patch } from './ground';
import { HALF, sharp, type Country } from './track';
import type { Seats } from './yard';

/**
 * How the town is laid out: its streets, its square, the short cut through the hall of glass and a
 * lot for every house, worked out from the road alone, so that the ground and what stands on it
 * are of one mind. And the ground itself: pavements, cobbles, lawns.
 */

/** How wide the pavement along the road is, and that along a street; half of what a street is. */
export const PAVED = { road: 46, street: 16 } as const;
const STREET = 30;

/** A stretch of the town's floor: its middle, the way its length goes, half its length and breadth. */
export class Box {
  private readonly c: number;
  private readonly s: number;

  constructor(
    readonly x: number,
    readonly y: number,
    readonly a: number,
    readonly long: number,
    readonly wide: number,
  ) {
    this.c = Math.cos(a);
    this.s = Math.sin(a);
  }

  /** From one place to another. */
  static between(
    [x0, y0]: readonly [number, number],
    [x1, y1]: readonly [number, number],
    wide: number,
  ): Box {
    const a = Math.atan2(y1 - y0, x1 - x0);
    return new Box((x0 + x1) / 2, (y0 + y1) / 2, a, Math.hypot(x1 - x0, y1 - y0) / 2, wide);
  }

  /** How far a place is from its middle, the way its length goes and across that. */
  along(x: number, y: number): number {
    return (x - this.x) * this.c + (y - this.y) * this.s;
  }

  across(x: number, y: number): number {
    return (y - this.y) * this.c - (x - this.x) * this.s;
  }

  /** The place so far along it and across it. */
  at(u: number, v: number): [number, number] {
    return [this.x + u * this.c - v * this.s, this.y + u * this.s + v * this.c];
  }

  /** How far a place is outside it, less than nothing where it is in it. */
  off(x: number, y: number): number {
    return Math.max(
      Math.abs(this.along(x, y)) - this.long,
      Math.abs(this.across(x, y)) - this.wide,
    );
  }

  /** The same with so much more of it on every side. */
  grown(by: number): Box {
    return new Box(this.x, this.y, this.a, this.long + by, this.wide + by);
  }

  /** Whether there is nothing of another in it. */
  apart(o: Box): boolean {
    const [dx, dy] = [o.x - this.x, o.y - this.y];
    const c = Math.abs(Math.cos(o.a - this.a));
    const s = Math.abs(Math.sin(o.a - this.a));
    return (
      Math.abs(dx * this.c + dy * this.s) > this.long + o.long * c + o.wide * s ||
      Math.abs(dy * this.c - dx * this.s) > this.wide + o.long * s + o.wide * c ||
      Math.abs(dx * o.c + dy * o.s) > o.long + this.long * c + this.wide * s ||
      Math.abs(dy * o.c - dx * o.s) > o.wide + this.long * s + this.wide * c
    );
  }
}

/** Where a house stands: which it is, and how far its front wall is from the pavement. */
export interface Lot extends Stand {
  readonly house: number;
  readonly box: Box;
  /** How long the path to its door is; 0 where the door opens on the pavement. */
  readonly path: number;
}

/** The streets that run off the road or from one part of it to another, from and to. */
const STREETS: readonly (readonly [readonly [number, number], readonly [number, number]])[] = [
  [
    [60, 0],
    [60, -2400],
  ],
  [
    [1000, -1000],
    [-940, -1000],
  ],
  [
    [-940, 0],
    [-940, -1860],
  ],
  [
    [-2600, -520],
    [-940, -520],
  ],
  [
    [-2140, 350],
    [-2140, -1350],
  ],
  // and out of the town
  [
    [1000, -1000],
    [1760, -1000],
  ],
  [
    [-2600, -520],
    [-3380, -520],
  ],
  [
    [60, -2400],
    [60, -3200],
  ],
  [
    [-2140, 350],
    [-2140, 1100],
  ],
];
/** How many of those stay inside the lap. */
const INSIDE = 5;

/** The square with the fountain, beside the road just before the first bend. */
export const SQUARE = new Box(470, -250, 0, 200, 135);
/** The short cut: across the inside of the second bend, through the hall of glass. */
export const CUT = Box.between([945, -1685], [222, -2345], 40);
const HALLED = new Box(
  CUT.x,
  CUT.y,
  CUT.a,
  (HALL.long * BUILT.hall) / 2,
  (HALL.wide * BUILT.hall) / 2,
);

/** How much of what is high the picture shows further up than where it stands. */
const RISES = 0.72;

export class Plan {
  readonly streets: readonly Box[] = STREETS.map(([a, b]) => Box.between(a, b, STREET));
  readonly lots: readonly Lot[];
  readonly seats: readonly Seats[];
  /** Where along the lap people walk over the road. */
  readonly zebras: readonly number[];
  /** Where along the lap the way into the short cut is, and on which side. */
  readonly entry: Place;
  /** All that no house may stand on. */
  private readonly taken: Box[];
  private readonly p: Place = { s: 0, d: 0 };

  constructor(private readonly course: Course) {
    const { bends } = course;
    this.seats = [
      ...[300, 530, 780].map((s) => ({ s, side: 1 as const })),
      { s: bends[3]!.to + 110, side: -1 },
    ];
    this.entry = { ...course.near(...CUT.at(-CUT.long, 0))! };
    this.zebras = [
      SQUARE.x + 440 - 330,
      ...STREETS.slice(1, INSIDE).map(([from]) => course.near(...from)!.s + 62),
    ];
    this.taken = [
      ...this.streets.map((b) => b.grown(PAVED.street + 4)),
      SQUARE.grown(8),
      CUT.grown(22),
      HALLED.grown(24),
      ...this.seats.map(({ s, side }) => {
        const { x, y, a } = course.stand(s + STAND.long / 2, side * (HALF + 92));
        return new Box(x, y, a, STAND.long / 2 + 16, 92);
      }),
    ];
    const lots: Lot[] = [];
    for (const side of [1, -1]) this.along(lots, side, 0);
    for (const b of this.streets) for (const side of [1, -1]) this.down(lots, b, side);
    for (const side of [1, -1]) this.along(lots, side, 1);
    this.lots = lots;
  }

  /** Whether a place, and so much about it, is no street, square, short cut or lot. */
  open(x: number, y: number, r: number): boolean {
    return this.taken.every((b) => b.off(x, y) > r);
  }

  /** How far a place is from the nearest street's edge. */
  street(x: number, y: number): number {
    let least = Math.min(CUT.off(x, y), SQUARE.off(x, y));
    for (const b of this.streets) least = Math.min(least, b.off(x, y));
    return least;
  }

  /** Houses in a row along the road, or in the one behind it. */
  private along(lots: Lot[], side: number, row: 0 | 1): void {
    const { course } = this;
    let last = -1;
    for (let s = 24, n = 0; s < course.length - 24; n++) {
      const which = this.pick(last, side * 3 + row * 7, n);
      const { wide, front, shop } = plot(which);
      const roll = dice(n, side, row + 40);
      const off = row ? 214 + roll * 34 : shop ? 50 : 66 + roll * 16;
      // where cars run wide of a bend there are walls, tyres and people first
      const more = this.wide(s + wide / 2, side);
      const d = side * (HALF + Math.max(off, more) + front);
      const long = Math.max(0.3, 1 - course.bend(s + wide / 2) * d);
      const p = course.stand(s + wide / 2 / long, d);
      const lot = this.lot(which, p, side > 0 ? p.a : p.a + Math.PI, row || more ? 0 : off, roll);
      if (!this.fits(lot.box, which)) {
        s += 22;
        continue;
      }
      last = this.take(lots, lot);
      s += (wide + 8 + roll * 26) / long;
    }
  }

  /** Houses on one side of a street. */
  private down(lots: Lot[], b: Box, side: number): void {
    let last = -1;
    for (let u = 24 - b.long, n = 0; u < b.long - 24; n++) {
      const which = this.pick(last, b.x + side, n);
      const { wide, front, shop } = plot(which);
      const roll = dice(n, b.y, side + 60);
      const off = shop ? 20 : 34 + roll * 14;
      const [x, y] = b.at(u + wide / 2, side * (STREET + off + front));
      // only as much of the town as can be seen from the road
      const near = this.course.near(x, y, this.p);
      const a = side > 0 ? b.a : b.a + Math.PI;
      const lot = this.lot(which, { x, y }, a, off, roll);
      if (!near || !this.fits(lot.box, which)) {
        u += 22;
        continue;
      }
      last = this.take(lots, lot);
      u += wide + 8 + roll * 30;
    }
  }

  /** One of the houses there are, never the same as its neighbour. */
  private pick(last: number, row: number, n: number): number {
    const i = Math.floor(dice(n, row, 77) * HOUSES);
    return i === last ? (i + 5) % HOUSES : i;
  }

  private take(lots: Lot[], lot: Lot): number {
    lots.push(lot);
    this.taken.push(lot.box);
    return lot.house;
  }

  /** A house at a place, its front to the street, or away from it where one would see its back. */
  private lot(
    house: number,
    { x, y }: { readonly x: number; readonly y: number },
    a: number,
    off: number,
    roll: number,
  ): Lot {
    const { wide, deep } = plot(house);
    // which way its front looks, the picture being taken from the south
    const south = Math.cos(a);
    const turned = south < -0.4 ? Math.PI : south < 0.4 && roll > 0.55 ? -a : 0;
    const path = turned || off <= 50 ? 0 : off;
    return {
      house,
      x,
      y,
      a: a + turned,
      box: new Box(x, y, a + turned, wide / 2, deep / 2),
      path,
    };
  }

  /** How far from the road's edge the first house may stand on the outer side of a bend, or on its
   * inner one; 0 where there is no bend. */
  private wide(s: number, side: number): number {
    for (const b of this.course.bends) {
      const u = this.course.gap(b.mid, s);
      const half = (b.to - b.from) / 2;
      if (side === -b.way && u > -half - 230 && u < half + 340) return sharp(b) ? 124 : 82;
      if (side === b.way && Math.abs(u) < half + 70) return sharp(b) ? 100 : 60;
    }
    return 0;
  }

  /** Whether a house may stand there: on nobody else's ground, and hiding none of the road. */
  private fits(box: Box, house: number): boolean {
    const roomy = box.grown(4);
    if (!this.taken.every((o) => roomy.apart(o))) return false;
    const { high } = plot(house);
    const { long, wide } = box;
    for (const [u, v] of [
      [-1, -1],
      [0, -1],
      [1, -1],
      [-1, 0],
      [1, 0],
      [-1, 1],
      [0, 1],
      [1, 1],
    ] as const) {
      const [x, y] = box.at(u * long, v * wide);
      for (const up of [0, 0.5, 1]) {
        const p = this.course.near(x, y + up * high * RISES, this.p);
        if (p && Math.abs(p.d) < HALF + (up ? 10 : 34)) return false;
      }
    }
    return true;
  }
}

const plans = new WeakMap<Course, Plan>();
/** The town round a course, planned once. */
export function planOf(course: Course): Plan {
  let p = plans.get(course);
  if (!p) plans.set(course, (p = new Plan(course)));
  return p;
}

/** What is painted on the road: stripes to walk over it, and arrows into the short cut. */
export function painted(course: Course): (s: number, d: number) => number {
  const { zebras, entry } = planOf(course);
  const n8 = Math.ceil(course.length / 8) + 1;
  /** What there may be in every eighth block of the lap: 1 stripes, 2 arrows. */
  const what = new Uint8Array(n8);
  const mark = (from: number, to: number, m: number): void => {
    for (let s = from; s < to; s += 4) what[Math.floor(course.wrap(s) / 8)] = m;
  };
  for (const z of zebras) mark(z - 8, z + 48, 1);
  mark(entry.s - 260, entry.s - 20, 2);
  const side = Math.sign(entry.d);
  return (s, d) => {
    const m = what[Math.floor(s / 8)];
    if (!m) return 0;
    if (m === 1) {
      const on = zebras.some((z) => within(course.gap(z, s), 0, 36));
      return on && Math.floor((d + HALF) / 9) % 2 === 1 ? M.line : 0;
    }
    // they point to the side one turns off to, one after another
    const u = course.gap(entry.s, s) + 252;
    if (u < 0 || u > 220) return 0;
    const t = Math.abs((u % 44) - 22);
    const out = side * d - 40 + t * 0.9;
    return t < 19 && within(out, 0, 11) ? M.lineYellow : 0;
  };
}

/** The town's ground, a patch at a time. */
export class Floor implements Country {
  private readonly lawn: Meadow;
  private readonly plan: Plan;
  private p!: Patch;
  private s!: Float32Array;
  private d!: Float32Array;
  /** What of the plan is in this patch. */
  private streets: readonly Box[] = [];
  private lots: readonly Lot[] = [];
  private square = false;
  private cut = false;

  constructor(course: Course) {
    this.lawn = new Meadow(course);
    this.plan = planOf(course);
  }

  begin(p: Patch, x0: number, y0: number, s: Float32Array, d: Float32Array): void {
    [this.p, this.s, this.d] = [p, s, d];
    const here = new Box(x0 + p.n / 2, y0 + p.n / 2, 0, p.n / 2, p.n / 2);
    const about = here.grown(PAVED.street + 4);
    this.streets = this.plan.streets.filter((b) => !b.apart(about));
    this.square = !SQUARE.apart(here);
    this.cut = !CUT.apart(about) || !HALLED.apart(about);
    this.lots = this.plan.lots.filter((l) => !l.box.apart(here.grown(l.path + 24)));
    this.lawn.begin(p, x0, y0);
  }

  column(k: number, x: number, y: number, off: number, near: boolean): void {
    // the streets go over everything else, and where two cross there is nothing but road
    let edge = near ? off : Infinity;
    let paved = near && off < PAVED.road;
    for (const b of this.streets) {
      if (Math.abs(b.along(x, y)) > b.long) continue;
      const e = Math.abs(b.across(x, y)) - b.wide;
      if (e < 0) {
        this.cobbles(k, b.along(x, y), b.across(x, y));
        return;
      }
      edge = Math.min(edge, e);
      paved ||= e < PAVED.street;
    }
    if (this.cut && this.yellow(k, x, y)) return;
    if (this.square && SQUARE.off(x, y) < 0) {
      this.tiles(k, x, y);
      return;
    }
    if (paved) {
      this.pavement(k, x, y, edge);
      return;
    }
    if (this.apron(x, y)) {
      this.slabs(k, x, y);
      return;
    }
    this.lawn.column(k, x, y, off, near, true);
  }

  end(): void {
    this.lawn.end();
  }

  private lay(k: number, up: number, top: number, shade: number, under: number): void {
    const { p } = this;
    p.height[k] = LEVEL + up;
    p.top[k] = top;
    p.shade[k] = Math.max(0, Math.min(15, shade));
    p.under[k] = under;
    p.crust[k] = 3;
    p.deep[k] = M.dirtDark;
  }

  /** Small stones in rows, every other row moved on by half of one. */
  private cobbles(k: number, u: number, v: number): void {
    const row = Math.floor(v / 5);
    const along = u + (row & 1) * 3.5;
    const n = dice(along / 7, row, 3);
    const joint = ((v % 5) + 5) % 5 < 1 || ((along % 7) + 7) % 7 < 1;
    const worn = waves(u / 40, v / 9, 4);
    this.lay(
      k,
      0,
      n > 0.62 - worn * 0.3 ? M.cobbleDark : M.cobble,
      joint ? 1.5 : 6 + n * 7,
      M.cobbleDark,
    );
  }

  /** The way through the hall, in yellow bricks between two rows of stone, and the hall's floor. */
  private yellow(k: number, x: number, y: number): boolean {
    const [u, v] = [CUT.along(x, y), CUT.across(x, y)];
    const e = Math.abs(v) - CUT.wide;
    if (Math.abs(u) > CUT.long) return false;
    if (e >= 0) {
      if (HALLED.off(x, y) < 6) {
        this.lay(k, 1, M.paving, 7 + dice(x / 10, y / 10, 5) * 4, M.pavingDark);
        return true;
      }
      if (e >= 6) return false;
      this.lay(k, 1, M.stoneLight, ((u % 12) + 12) % 12 < 1 ? 1 : 8 + dice(x, y) * 4, M.stone);
      return true;
    }
    const row = Math.floor(u / 5);
    const along = v + (row & 1) * 5;
    const n = dice(along / 10, row, 9);
    const joint = ((u % 5) + 5) % 5 < 1 || ((along % 10) + 10) % 10 < 1;
    this.lay(k, 0, n > 0.7 ? M.sand : M.butter, joint ? 1 : 6 + n * 7, M.sandDark);
    return true;
  }

  /** The square: rings of stone about the fountain in tiles of two tones. */
  private tiles(k: number, x: number, y: number): void {
    const r = Math.hypot(x - FOUNTAIN.x, y - FOUNTAIN.y);
    const ring = r > 52 && r % 34 < 5;
    const [a, b] = [Math.floor(x / 12), Math.floor(y / 12)];
    const joint = ((x % 12) + 12) % 12 < 1 || ((y % 12) + 12) % 12 < 1;
    const top = ring ? M.brick : (a + b) & 1 ? M.paving : M.stoneLight;
    this.lay(k, 1, top, (joint && !ring ? 2 : 7) + dice(a, b, 8) * 4, M.pavingDark);
  }

  /** `off` blocks from the edge of the road or a street: a kerb of long stones, then slabs. */
  private pavement(k: number, x: number, y: number, off: number): void {
    const { s, d } = this;
    if (off < 3) {
      const along = Math.abs(d[k]!) < HALF + PAVED.road ? s[k]! : x + y;
      this.lay(k, 1, M.stoneLight, along % 18 < 1 ? 2 : 9 + dice(x, y) * 4, M.stone);
      return;
    }
    // laid along the road, or by the points of the compass where that is far off
    const road = Math.abs(d[k]!) < HALF + PAVED.road;
    const [u, v] = road ? [s[k]!, Math.abs(d[k]!) - HALF - 3] : [x, y];
    const [a, b] = [Math.floor(u / 9), Math.floor(v / 9)];
    const joint = ((u % 9) + 9) % 9 < 1 || ((v % 9) + 9) % 9 < 1;
    const n = dice(a, b, 6);
    this.lay(
      k,
      1,
      n > 0.8 ? M.pavingDark : M.paving,
      (joint ? 2 : 7) + n * 5 + dice(x, y) * 1.5,
      M.pavingDark,
    );
  }

  /** Whether a place is right round a house, or on the way to its door. */
  private apron(x: number, y: number): boolean {
    for (const { box, path, house } of this.lots) {
      const [u, v] = [box.along(x, y), box.across(x, y)];
      if (Math.abs(u) < box.long + 5 && Math.abs(v) < box.wide + 5) return true;
      if (path && v < 0 && v > -box.wide - path && Math.abs(u - plot(house).door) < 9) return true;
    }
    return false;
  }

  /** Flat stones of all sizes. */
  private slabs(k: number, x: number, y: number): void {
    const row = Math.floor(y / 8);
    const along = x + dice(row, 4) * 13;
    const n = dice(along / 13, row, 12);
    const joint = ((y % 8) + 8) % 8 < 1 || ((along % 13) + 13) % 13 < 1;
    this.lay(k, 1, n > 0.7 ? M.stoneLight : M.pavingDark, joint ? 2 : 6 + n * 6, M.stone);
  }
}

/** Where the fountain stands on the square. */
export const FOUNTAIN = { x: 480, y: -206 } as const;
