import type { Beyond } from '../engine/afar';
import type { Area } from '../engine/area';
import { NOON, type Light } from '../engine/light';
import { M } from '../engine/materials';
import { normalize } from '../engine/math';
import { cloud, dice, waves } from '../models/kit';
import { STAND } from '../models/trackside';
import { Course, type Corner } from './course';
import { Meadow } from './grass';
import type { Ground, Patch } from './ground';
import { HALF, trackGround, type Country, type Look } from './track';
import { Yard, type Laid, type Lie, type Seats } from './yard';

/**
 * The arena: a lawn with a small town in the middle of it, a home at each end and a road all round,
 * shut in by walls and grandstands. Nobody races in it; what is knocked off things here is what
 * everyone is after (game/arena.ts). It is seen from behind one's own vehicle, so it is looked at
 * from every side and all of it at once.
 */

/** Where a team brings what it has gathered: a dome on the ground, its middle and its size. */
export interface Home {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

/** What a world has that is an arena. */
export interface Arena {
  /** All there is of it. */
  readonly whole: Area;
  readonly homes: readonly Home[];
  /** How far a place lies inside of what shuts it in, less than nothing for one that is outside. */
  readonly inside: (x: number, y: number) => number;
  /** The land round it. */
  readonly beyond: Beyond;
}

/** The middle of the road that goes round it: half its length and breadth, and its corners. */
const LONG = 700;
const WIDE = 460;
const ROUND = 270;
/** How far from the road's middle the wall stands. */
const WALL = HALF + 42;

const CORNERS: readonly Corner[] = [
  [LONG, -WIDE, ROUND],
  [LONG, WIDE, ROUND],
  [-LONG, WIDE, ROUND],
  [-LONG, -WIDE, ROUND],
];
export const arenaCourse = (): Course => new Course(CORNERS, HALF, 640, 400);

const HOME = { x: 470, r: 104 } as const;
const HOMES: readonly Home[] = [-1, 1].map((k) => ({ x: k * HOME.x, y: 0, r: HOME.r }));

/** How far outside of the middle of the road a place lies, less than nothing inside of it. */
function out(x: number, y: number): number {
  const [u, v] = [Math.abs(x) - LONG + ROUND, Math.abs(y) - WIDE + ROUND];
  return Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0) - ROUND;
}

export const ARENA: Arena = {
  whole: { x0: -896, y0: -640, x1: 896, y1: 640 },
  homes: HOMES,
  inside: (x, y) => WALL - 6 - out(x, y),
  beyond: beyond(),
};

/** A bright morning, the sun high enough to leave no side of the arena in the shade. */
export const ARENA_DAY: Light = {
  ...NOON,
  from: normalize([-0.56, -0.5, 0.98]),
  sun: [1, 0.94, 0.82],
};

/** The lawn, the paths, and the floors of what stands on it. */
class Pitch implements Country {
  private readonly meadow: Meadow;
  private p!: Patch;

  constructor(course: Course) {
    this.meadow = new Meadow(course);
  }

  begin(p: Patch, x0: number, y0: number): void {
    this.p = p;
    this.meadow.begin(p, x0, y0);
  }

  column(k: number, x: number, y: number, off: number, near: boolean): void {
    const { p } = this;
    if (out(x, y) > 0) {
      // beyond the road: the floor the stands are on, then grass
      if (off > 190) this.meadow.column(k, x, y, off, near, true);
      else this.paved(k, x, y);
      return;
    }
    const roll = dice(x, y);
    p.under[k] = M.dirt;
    p.crust[k] = 3;
    const home = HOMES[x < 0 ? 0 : 1]!;
    const far = Math.hypot(x - home.x, y - home.y);
    if (far < home.r + 9) {
      const team = x < 0 ? M.blue : M.orange;
      const edge = far > home.r - 3;
      const ring = Math.floor(far / 13) % 2;
      p.top[k] = edge ? team : ring ? M.paving : x < 0 ? M.sky : M.coral;
      p.shade[k] = 5 + roll * 6;
      return;
    }
    const mid = Math.hypot(x, y);
    if (mid < 128 || (Math.abs(y) < 36 && Math.abs(x) < HOME.x) || Math.abs(x) < 34) {
      const rim =
        mid < 128
          ? 128 - mid
          : Math.min(36 - Math.abs(y), HOME.x) > 0 && mid >= 128
            ? Math.abs(y) < 36
              ? 36 - Math.abs(y)
              : 34 - Math.abs(x)
            : 34 - Math.abs(x);
      if (rim < 5) {
        p.top[k] = M.stoneLight;
        p.shade[k] = 6 + roll * 5;
      } else if (mid < 128 && Math.floor(mid / 16) % 2) {
        p.top[k] = M.cobble;
        p.shade[k] = 3 + (((x >> 2) + (y >> 2)) % 2) * 4 + roll * 5;
      } else this.paved(k, x, y);
      return;
    }
    // mown in broad bands, a white ring about the middle
    if (mid > 318 && mid < 324) {
      p.top[k] = M.line;
      p.shade[k] = 6 + roll * 5;
      return;
    }
    const band = Math.floor((x + 2000) / 56) % 2;
    const soft = waves(x / 30, y / 30, 5);
    p.top[k] = band ? M.grassLight : M.grass;
    p.shade[k] = Math.max(0, Math.min(15, 4 + band * 2 + soft * 5 + roll * 3));
  }

  /** Slabs of stone, laid in a pattern. */
  private paved(k: number, x: number, y: number): void {
    const { p } = this;
    const [a, b] = [Math.floor(x / 10), Math.floor(y / 10)];
    p.top[k] = (a + b) % 2 ? M.paving : M.pavingDark;
    p.shade[k] = 4 + dice(a, b, 3) * 5 + dice(x, y) * 3;
    p.under[k] = M.sand;
    p.crust[k] = 3;
  }

  end(): void {
    this.meadow.end();
  }
}

const road = (): Look => ({
  road: { top: M.tar, worn: M.tarWorn, under: M.tarDark, deep: M.dirtDark },
  lines: { edge: M.line, middle: M.line },
  verge: { wide: 0, some: M.paving, most: M.paving },
  pit: { top: M.blue, under: M.tarDark, band: M.white },
  country: (course) => new Pitch(course),
});

export const arenaGround = (course: Course): Ground => trackGround(course, road());

export const layArena = (course: Course, land: Lie): Laid => new Stadium(course, land).laid;

class Stadium extends Yard {
  constructor(course: Course, land: Lie) {
    super(course, land);
    this.seats = this.rows();
    this.kerbs();
    this.rim();
    this.stands(this.seats, () => 34);
    this.town();
    this.green();
    this.stacks();
  }

  /** Grandstands along every straight, on the outer side. */
  private rows(): Seats[] {
    const { course } = this;
    const out: Seats[] = [];
    const { bends } = course;
    bends.forEach((b, i) => {
      const next = bends[(i + 1) % bends.length]!;
      const long = course.wrap(next.from - b.to);
      const each = STAND.long + 8;
      const n = Math.floor((long + 150) / each);
      for (let k = 0; k < n; k++)
        out.push({ s: course.wrap(b.to + long / 2 + (k - n / 2) * each + 4), side: -1 });
    });
    return out;
  }

  /** The wall all round, and tyres before it in the bends. */
  private rim(): void {
    const { course } = this;
    const along = (s: number, d: number, long: number): number =>
      long / Math.max(0.2, 1 - course.bend(s) * d);
    for (let s = 0, i = 0; s < course.length - 20; i++) {
      const long = along(s, -WALL, 40.4);
      this.beside(s + long / 2, -WALL, Math.floor(i / 2) % 2 ? 'wall-grey' : 'wall-red');
      s += long;
    }
    for (const [k, b] of course.bends.entries())
      for (let s = b.from + 40, i = 0; s < b.to - 40; i++) {
        this.beside(s, -WALL + 17, `tyres-3${(i + k) % 4 ? '' : '-white'}`);
        s += along(s, -WALL + 17, 17.5);
      }
  }

  /** A few houses about a square with a clock on it. */
  private town(): void {
    this.put('clock', 0, 0, 0, 1);
    for (const [house, x, y, a] of [
      [0, -108, 178, 0],
      [4, 104, 180, 0],
      [2, -108, -178, Math.PI],
      [5, 106, -178, Math.PI],
    ] as const)
      this.put(`house${house}`, x, y, a, 1);
    for (const [name, x, y, a] of [
      ['stall0', -92, 74, 0],
      ['stall1', 92, 76, 0],
      ['stall2', -92, -76, Math.PI],
      ['stall3', 92, -74, Math.PI],
      ['parked0', -214, 60, 0],
      ['parked1', 214, 60, Math.PI],
      ['parked2', -214, -62, 0],
      ['parked3', 214, -62, Math.PI],
      ['parked4', -46, 300, Math.PI / 2],
      ['parked5', 50, -300, Math.PI / 2],
      ['hydrant', -140, 112, 0],
      ['hydrant', 140, -112, 0],
    ] as const)
      this.put(name, x, y, a);
    for (const x of [-1, 1])
      for (const y of [-1, 1]) {
        this.put('street-lamp', x * 44, y * 104, y > 0 ? 0 : Math.PI);
        this.put('street-lamp', x * 250, y * 44, y > 0 ? 0 : Math.PI);
        this.put('bench', x * 60, y * 104, y > 0 ? 0 : Math.PI);
        this.put('hedge1', x * 200, y * 118, Math.PI / 2);
        this.put('hedge0', x * 200, y * 172, Math.PI / 2);
      }
  }

  /** Trees and bushes, in clumps between the town and the road. */
  private green(): void {
    for (const [k, [x, y]] of (
      [
        [-310, 250],
        [310, 250],
        [-310, -250],
        [310, -250],
        [-500, 250],
        [500, 250],
        [-500, -250],
        [500, -250],
      ] as const
    ).entries()) {
      const n = k < 4 ? 4 : 3;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + dice(k, i) * 1.2;
        const r = 26 + dice(k, i, 1) * 26;
        const [u, v] = [x + Math.cos(a) * r, y + Math.sin(a) * r];
        const pine = dice(k, i, 2) > 0.7;
        this.put(
          pine ? `pine${Math.floor(dice(k, i, 3) * 4)}` : `tree${Math.floor(dice(k, i, 3) * 6)}`,
          u,
          v,
          Math.floor(dice(k, i, 4) * 4) * (Math.PI / 2),
        );
      }
      for (let i = 0; i < 5; i++) {
        const a = dice(k, i, 5) * 6.28;
        const r = 62 + dice(k, i, 6) * 26;
        this.put(`bush${Math.floor(dice(k, i, 7) * 6)}`, x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
    }
  }

  /** What lies about to be blown up: crates, barrels, and what sets them off. */
  private stacks(): void {
    const l = ['crate', 'crate', 'barrel-red', 'crate', 'tnt', 'crate', 'barrel-green'] as const;
    for (const [k, [x, y]] of (
      [
        [-250, 0],
        [250, 0],
        [-400, 170],
        [400, 170],
        [-400, -170],
        [400, -170],
        [-190, 330],
        [190, 330],
        [-190, -330],
        [190, -330],
        [-600, 130],
        [600, 130],
        [-600, -130],
        [600, -130],
      ] as const
    ).entries())
      for (let i = 0; i < 6; i++) {
        const [u, v] = [(i % 3) - 1, Math.floor(i / 3) - 0.5];
        this.put(
          l[(i * 3 + k) % l.length]!,
          x + u * 27 + (dice(k, i) - 0.5) * 5,
          y + v * 28 + (dice(k, i, 1) - 0.5) * 5,
          (dice(k, i, 2) - 0.5) * 0.4,
        );
      }
  }
}

/** Meadows out to hills with woods on them. */
function beyond(): Beyond {
  const size = 16;
  const inner = { x0: -896, y0: -640, x1: 896, y1: 640 };
  /** How far off the arena a place is. */
  const off = (x: number, y: number): number =>
    Math.hypot(Math.max(Math.abs(x) - inner.x1, 0), Math.max(Math.abs(y) - inner.y1, 0));
  const high = (x: number, y: number): number => {
    const f = Math.max(0, off(x, y) - 220) / 900;
    const hill = cloud(x / 520, y / 520, 3) * 0.75 + cloud(x / 210, y / 210, 4) * 0.25;
    return Math.floor((f * (60 + hill * 420)) / size);
  };
  const boxes: (readonly [number, number, number, number, number, number, number])[] = [];
  const step = size * 6;
  const reach = 1250;
  for (let y = inner.y0 - reach; y < inner.y1 + reach; y += step)
    for (let x = inner.x0 - reach; x < inner.x1 + reach; x += step) {
      const [a, b] = [Math.floor(x / step), Math.floor(y / step)];
      const [u, v] = [x + dice(a, b, 1) * step * 0.6, y + dice(a, b, 2) * step * 0.6];
      if (off(u, v) < 90) continue;
      if (cloud(u / 330, v / 330, 9) + dice(a, b, 3) * 0.35 < 0.72) continue;
      const m = [M.leaf, M.leafLight, M.pine, M.leafDark][Math.floor(dice(a, b, 4) * 4)]!;
      const [i, j] = [Math.floor(u / size) * size, Math.floor(v / size) * size];
      const tall = 2 + Math.floor(dice(a, b, 5) * 2);
      boxes.push([i + size, j + size, 0, 1, 1, 1, M.bark]);
      boxes.push([i, j, 1, 3, 3, tall, m]);
      boxes.push([i + size, j + size, 1 + tall, 1, 1, 1, m]);
    }
  return {
    inner,
    out: 1300,
    size,
    land: (x, y) => {
      const h = high(x, y);
      const tone = cloud(x / 90, y / 90, 6) * 0.7 + dice(x / size, y / size, 7) * 0.3;
      const m = tone > 0.6 ? M.grassLight : tone < 0.36 ? M.grassDark : M.grass;
      return [h, m];
    },
    boxes,
  };
}
