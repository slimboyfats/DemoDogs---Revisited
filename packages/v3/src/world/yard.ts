import type { Area } from '../engine/area';
import { sq } from '../engine/exact';
import type { Screen } from '../engine/lamps';
import { M } from '../engine/materials';
import type { Giant, Small } from '../game/cats';
import type { Bird } from '../models/birds';
import { cloud, dice } from '../models/kit';
import { along, LOOKS, SEATS } from '../models/crowd';
import { FLAGS } from '../models/things';
import { KERB, STAND } from '../models/trackside';
import type { Box } from './box';
import type { Bend, Course, Place } from './course';
import type { Roost } from './flocks';
import { HALF, kerbRuns, sharp } from './track';
import { SURFACE, type Waters } from './water';

/**
 * What stands round a track, laid out along the road: what every world has, kerbs and walls at the
 * bends, grandstands with their crowd, and the tools each world lays out its own with. Only what
 * stands where; nothing is built or drawn here.
 */

/** Something that stands in the world: what it is, where its middle is, and which way it is turned. */
export interface Spot {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly a: number;
  /** What it is to a mission: all that is called the same is one thing to do. */
  readonly tag?: string;
  /** Nobody is seen on it, where it is a stand with a crowd: something lies over them. */
  readonly bare?: boolean;
}

/** One of the cats' machines, where it waits for whoever comes. */
export interface Posted extends Omit<Spot, 'name' | 'z'> {
  readonly cat: Giant | Small;
  /** It is not there before its turn has come: the task it is all about. */
  readonly later?: boolean;
  /** It lurks in a house until somebody is right in front of it. */
  readonly lurks?: boolean;
}

/** What there may be to say about one of them. */
type More = Pick<Posted, 'tag' | 'later' | 'lurks'>;

/** Someone in the crowd: which of the looks there are, and a number of their own, 0 to 1. */
export interface Watcher extends Omit<Spot, 'name'> {
  readonly look: number;
  readonly own: number;
  /** They hold with the home at their end, where there is one. */
  readonly home?: boolean;
  /** Locked up, and waiting for somebody to let them out. */
  readonly held?: boolean;
}

/** The foot of a flag's pole. */
export interface Pole extends Omit<Spot, 'name' | 'a'> {
  readonly look: number;
  readonly own: number;
  readonly home?: boolean;
}

export interface Laid {
  readonly spots: readonly Spot[];
  readonly crowd: readonly Watcher[];
  readonly poles: readonly Pole[];
  /** Where nobody races: who holds the land. */
  readonly cats: readonly Posted[];
  /** Birds, and where each flock of them is at home. */
  readonly flocks: readonly Roost[];
  /** What is only there to be looked at from afar: nobody gets to it, and no shot either. */
  readonly scenery?: readonly Spot[];
  /** Big screens of lamps (engine/screens.ts). */
  readonly screens?: readonly Screen[];
}

/** What the ground is like where something is to stand. */
export interface Lie {
  height(x: number, y: number): number;
  top(x: number, y: number): number;
}

/** Where a grandstand's left end is along the road, and on which side of it it stands. */
export interface Seats {
  readonly s: number;
  readonly side: 1 | -1;
}

/** The squares what stands beside the road is sorted into, and how much room each of it takes. */
const CELL = 64;
const WIDE = 20;

export class Yard {
  readonly laid: {
    spots: Spot[];
    crowd: Watcher[];
    poles: Pole[];
    cats: Posted[];
    flocks: Roost[];
    scenery: Spot[];
    screens: Screen[];
  } = { spots: [], crowd: [], poles: [], cats: [], flocks: [], scenery: [], screens: [] };
  /** What stands beside the road and is not to be hidden or stood on. */
  private readonly loose = new Map<number, Spot[]>();

  constructor(
    protected readonly course: Course,
    protected readonly land: Lie,
    /** The stretch of country things are scattered over. */
    private readonly wild: Area = round(course),
    /** Where there is water. */
    private readonly waters: Waters | null = null,
  ) {}

  /** Whether a place is on dry land, and so far from the water or more. */
  protected dry(x: number, y: number, far: number): boolean {
    return !this.waters || this.waters.inside(x, y) < -far;
  }

  protected put(name: string, x: number, y: number, a = 0, sink = 0, tag?: string): Spot {
    const s = { name, x, y, z: this.land.height(x, y) - sink, a, ...(tag && { tag }) };
    this.laid.spots.push(s);
    return s;
  }

  /** The big things that stand about, each with the room it takes. */
  private readonly big: { x: number; y: number; r: number }[] = [];
  /** Floors nothing that grows or lies about may be on. */
  protected floors: readonly Box[] = [];

  /** Whether there is room for something so big, clear of all that is as big; `take`: it has it now. */
  protected space(x: number, y: number, r: number, take = true): boolean {
    for (const b of this.floors) if (b.off(x, y) < r) return false;
    if (!this.dry(x, y, r * 0.4)) return false;
    for (const o of this.big) if (sq(o.x - x) + sq(o.y - y) < sq(o.r + r)) return false;
    if (take) this.big.push({ x, y, r });
    return true;
  }

  /** How far a side of the road at `s` is below it on the picture, 0 to 1: what is tall there hides
   * the road. */
  protected below(s: number, side: number): number {
    const down = -Math.cos(this.course.stand(s).a) * side;
    return Math.min(1, Math.max(0, (down - 0.25) / 0.75));
  }

  /** How far a place is from the middle of whichever piece of road is nearest. */
  protected away(x: number, y: number): number {
    const p = this.course.near(x, y, this.p);
    return p ? Math.abs(p.d) : Infinity;
  }

  /** Something beside the road: `s` along it, `d` to its left. */
  protected beside(s: number, d: number, name: string, a = 0): void {
    const p = this.course.stand(s, d);
    if (!this.dry(p.x, p.y, 8)) return;
    const spot = this.put(name, p.x, p.y, p.a + a);
    const k = cell(p.x, p.y);
    const l = this.loose.get(k);
    if (l) l.push(spot);
    else this.loose.set(k, [spot]);
  }

  /** One of the cats, at a place, looking the way `a`; nothing that grows or lies about comes near. */
  protected cat(cat: Giant | Small, x: number, y: number, a: number, more: More = {}): void {
    this.laid.cats.push({ cat, x, y, a, ...more });
    this.space(x, y, 46);
  }

  /** One of them by the road, looking at whoever comes along it. */
  protected guard(cat: Giant | Small, s: number, d: number, more: More = {}): void {
    const p = this.course.stand(s, d);
    this.cat(cat, p.x, p.y, p.a + Math.PI, more);
  }

  /** Whether nothing beside the road is within `r` of a place. */
  protected free(x: number, y: number, r: number): boolean {
    const far = r + WIDE;
    for (let v = y - CELL; v <= y + CELL; v += CELL)
      for (let u = x - CELL; u <= x + CELL; u += CELL)
        for (const o of this.loose.get(cell(u, v)) ?? [])
          if (sq(o.x - x) + sq(o.y - y) < far * far) return false;
    return true;
  }

  /** A flock of birds beside the road, by the one that is nearest to `s` where they have room. */
  protected roost(kind: Bird, s: number, d: number, r: number, n: number): void {
    for (let by = 0; by < 400; by = by > 0 ? -by : 40 - by) {
      const { x, y } = this.course.stand(s + by, d);
      if (this.away(x, y) < HALF + r || !this.dry(x, y, r) || !this.free(x, y, r)) continue;
      if (!this.space(x, y, r + 8)) continue;
      this.laid.flocks.push({ kind, x, y, r, n });
      return;
    }
  }

  /** What grows in the water, and at its edge: reeds in the shallows, lilies further out, a rock
   * here and there. */
  protected banks(): void {
    const { waters } = this;
    if (!waters) return;
    const { x0, y0, x1, y1 } = waters.about;
    const step = 13;
    for (let v = Math.floor(y0 / step); v < y1 / step; v++)
      for (let u = Math.floor(x0 / step); u < x1 / step; u++) {
        const n = (k: number): number => dice(u, v, k + 51);
        const [x, y] = [(u + 0.1 + n(0) * 0.8) * step, (v + 0.1 + n(1) * 0.8) * step];
        const inside = waters.inside(x, y);
        if (inside < -3 || inside > 46 || this.away(x, y) < HALF + 26) continue;
        const turned = Math.floor(n(2) * 4) * (Math.PI / 2);
        if (inside < 7) {
          if (cloud(x / 44, y / 44, 31) > 0.53 && n(3) < 0.8)
            this.put(`reeds${Math.floor(n(4) * 4)}`, x, y, turned, 1);
          else if (n(3) > 0.95) this.put(`rock${Math.floor(n(4) * 2)}`, x, y, turned, 2);
        } else if (inside > 15 && cloud(x / 50, y / 50, 33) > 0.6 && n(3) < 0.3) {
          const i = Math.floor(n(4) * 5);
          this.laid.spots.push({ name: `lily${i}`, x, y, z: SURFACE - 0.3, a: turned });
        }
      }
  }

  /** Two towers with lamps, one each side of the line. */
  protected start(): void {
    for (const d of [-1, 1]) {
      const p = this.course.stand(6, d * (HALF + 31));
      this.put('tower', p.x, p.y, p.a);
    }
  }

  protected kerbs(): void {
    const { course, laid } = this;
    for (const { from, to } of kerbRuns(course))
      for (const side of [1, -1]) {
        let s = from;
        for (let i = 0; s < to; i++) {
          // stones follow one another at their own length along the kerb's own curve
          const long = (KERB.long - 0.6) / Math.max(0.2, 1 - course.bend(s) * side * (HALF + 9));
          const p = course.stand(s + long / 2, side * (HALF - 4 + KERB.wide / 2));
          laid.spots.push({
            name: Math.floor(i / 2) % 2 ? 'kerb-white' : 'kerb-red',
            x: p.x,
            y: p.y,
            z: 0,
            a: side > 0 ? p.a : p.a + Math.PI,
          });
          s += long;
        }
      }
  }

  /** A length of fence on the grass, where nothing stands yet. */
  protected fence(s: number, d: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const p = this.course.stand(s + i * 41, d);
      const on = this.land.top(p.x, p.y);
      if (on !== M.sand && on !== M.sandDark && this.free(p.x, p.y, 0))
        this.beside(s + i * 41, d, `fence${i % 3}`);
    }
  }

  /** Runs of wall and tyres one after another along one side, something loose here and there. */
  protected run(b: Bend, side: 1 | -1, from: number, to: number, seed: number): void {
    const { course } = this;
    const along = (s: number, d: number, long: number): number =>
      long / Math.max(0.2, 1 - course.bend(s) * d);
    let s = from;
    for (let run = 0; s < to; run++) {
      const t = course.gap(b.mid, s);
      const half = (b.to - b.from) / 2;
      const d = side * (HALF + (sharp(b) && t > 190 - half && t < half + 200 ? 66 : 44));
      const n = 4 + Math.floor(dice(run + seed, 3) * 4);
      if (run % 2 === 0) {
        for (let i = 0; i < n; i++) {
          const long = along(s, d, 40);
          this.beside(s + long / 2, d, (i + run) % 3 ? 'wall-grey' : 'wall-red');
          s += long;
        }
        this.beside(s + 14, d + 4 * side, 'crate', 0.2 * (dice(run) - 0.5));
        this.beside(s + 38, d - 2 * side, 'barrel-red');
        if (run % 4 === 0) this.beside(s + 26, d + 27 * side, 'crate', 0.3);
        s += 56;
      } else {
        s += 8;
        for (let i = 0; i < n + 3; i++) {
          const high = 2 + Math.floor(dice(run + seed, i) * 2);
          this.beside(s, d + (i % 2) * 1.5, `tyres-${high}${i % 4 ? '' : '-white'}`);
          s += along(s, d, 17.5);
        }
        this.beside(s + 6, d, 'barrel-green');
        this.beside(s + 23, d + 3 * side, 'barrel-red');
        s += 34;
      }
    }
  }

  /** On a bend's inner side: an old wall, tyres where cars would cut the corner. */
  protected inside(b: Bend, seed: number, old: 'ruin' | 'boulder' | 'stall' = 'ruin'): void {
    const w = b.way;
    const n = Math.min(12, Math.floor((b.to - b.from - 240) / 24));
    for (let i = 0; i < n; i++)
      this.beside(b.mid - 70 + i * 24, w * (HALF + 30), i % 3 ? 'tyres-2' : 'tyres-2-white');
    this.beside(b.from + 60, w * (HALF + 48), `${old}${seed % 3}`, 0.12);
    if (seed % 2 === 0) this.beside(b.from + 120, w * (HALF + 96), `${old}1`, 1.3);
    this.beside(b.from + 20, w * (HALF + 40), 'crate', 0.5);
    this.beside(b.from + 2, w * (HALF + 58), 'barrel-red');
    this.beside(b.to + 10, w * (HALF + 50), 'crate', 0.1);
    this.beside(b.to + 34, w * (HALF + 46), 'barrel-green');
  }

  /** Grandstands with their crowd and flags, and more of them on the grass at the bends. */
  protected stands(seats: readonly Seats[], face: (k: number) => number): void {
    const { course, land } = this;
    for (const [k, { s, side }] of seats.entries()) {
      const a = course.stand(s, side * (HALF + 74)).a + (side > 0 ? 0 : Math.PI);
      const mid = course.stand(s + STAND.long / 2, side * (HALF + 74 + STAND.deep / 2));
      this.terrace(k, mid.x, mid.y, a);
    }
    // more of them on the grass behind the walls of the bends
    for (const [k, b] of course.bends.entries()) {
      if (!sharp(b)) continue;
      const n = face(k);
      for (let i = 0; i < n; i++) {
        const s = b.from - 90 + i * 9.5 + (k ? 160 : 0);
        const p = course.stand(s, -b.way * (HALF + 76 + dice(i, 5, k) * 18));
        const face = p.a + (b.way * Math.PI) / 2;
        this.watcher((i + k) % LOOKS, p.x, p.y, land.height(p.x, p.y), face, dice(i, 41, k));
      }
    }
  }

  private watcher(
    look: number,
    x: number,
    y: number,
    z: number,
    a: number,
    own: number,
    home = false,
  ): void {
    this.laid.crowd.push({ look, x, y, z, a, own, home });
  }

  /** The `k`th grandstand, its middle at a place, with its crowd and flags. `r`: it is one of those
   * that are broader at the back, its front so far from the middle they stand round. */
  protected terrace(k: number, mx: number, my: number, a: number, r = 0): void {
    const { z } = this.put(r ? 'corner-stand' : 'stand', mx, my, a);
    const [c, n] = [Math.cos(a), Math.sin(a)];
    /** A place on the stand, from its front left corner. */
    const on = (u: number, v: number): [number, number] => {
      const p = along(u, v, r);
      const q = v - STAND.deep / 2;
      return [mx + p * c - q * n, my + p * n + q * c];
    };
    // the same as sit there for whoever sees it from afar
    for (const { u, y: v, z: up, look, own, home } of SEATS) {
      const [x, y] = on(u, v);
      this.watcher(look, x, y, z + up, a - Math.PI / 2, own, home);
    }
    for (const u of [6, 72, 134, 200]) {
      const [x, y] = on(u, STAND.deep - 2);
      const seed = k + u;
      const look = Math.floor(dice(seed, 9) * FLAGS);
      const home = dice(seed, 14) < 0.5;
      this.laid.poles.push({ look, x, y, z: z + 46, own: dice(seed, 4), home });
    }
  }

  /** Where along the road the place last asked about is. */
  protected readonly p: Place = { s: 0, d: 0 };
  /** The grandstands there are: nothing may stand between them and the road. */
  protected seats: readonly Seats[] = [];

  /** Boards that show the way round a bend. */
  protected boards(b: Bend): void {
    const out = -b.way as 1 | -1;
    const n = Math.max(3, Math.round((b.to - b.from) / 150));
    for (let k = 0; k < n; k++)
      this.beside(
        b.from + 70 + (k * (b.to - b.from - 60)) / n,
        out * (HALF + 92),
        'arrows',
        out > 0 ? 0 : Math.PI,
      );
  }

  /** How far the road's edge is, less than nothing where neither tree nor bush may stand. */
  protected room(x: number, y: number): number {
    const { course, p } = this;
    if (!course.near(x, y, p)) return -1;
    const off = Math.abs(p.d) - HALF;
    const side = Math.sign(p.d);
    if (off < 36) return -1;
    for (const t of this.seats) {
      const s = course.gap(t.s, p.s);
      if (side === t.side && s > -40 && s < STAND.long + 40 && off < 200) return -1;
    }
    return off;
  }

  /** Whether something so wide and so tall may stand there, `off` from the road's edge. */
  protected clear(off: number, own: number, tall: number): boolean {
    const { course, p } = this;
    const side = Math.sign(p.d);
    if (off > own + tall * 0.72 + 104) return true;
    // what is tall and stands below the road on the picture would hide it
    const low = this.below(p.s, side);
    let more = 22;
    for (const b of course.bends) {
      if (side !== -b.way) continue;
      const s = course.gap(b.mid, p.s);
      const half = (b.to - b.from) / 2;
      if (Math.abs(s) < half + 200) more = Math.max(more, 78);
      if (sharp(b) && s > 150 - half && s < half + 250) more += 26;
    }
    return off > own + low * tall * 0.72 + more;
  }

  /** A place in every square of `step` blocks, with dice of its own. */
  protected scatter(
    step: number,
    f: (x: number, y: number, n: (k: number) => number) => void,
  ): void {
    const { x0, y0, x1, y1 } = this.wild;
    for (let v = Math.floor(y0 / step); v < y1 / step; v++)
      for (let u = Math.floor(x0 / step); u < x1 / step; u++) {
        const n = (q: number): number => dice(u, v, q + step);
        f((u + 0.15 + n(0) * 0.7) * step, (v + 0.15 + n(1) * 0.7) * step, n);
      }
  }

  /** Whether one may stand there without standing on what is beside the road, or right below it on
   * the picture, hiding it. */
  protected bare(x: number, y: number): boolean {
    return this.free(x, y, 24) && this.free(x, y + 30, 14) && this.free(x, y + 58, 14);
  }
}

/** The country a lap goes round in, and as much about it as can be seen from the road. */
function round(course: Course): Area {
  const way = Array.from({ length: 200 }, (_, i) => course.stand((i / 200) * course.length));
  const [xs, ys] = [way.map((p) => p.x), way.map((p) => p.y)];
  return {
    x0: Math.min(...xs) - 560,
    y0: Math.min(...ys) - 550,
    x1: Math.max(...xs) + 550,
    y1: Math.max(...ys) + 560,
  };
}

const cell = (x: number, y: number): number =>
  (Math.floor(x / CELL) + 512) * 1024 + Math.floor(y / CELL) + 512;
