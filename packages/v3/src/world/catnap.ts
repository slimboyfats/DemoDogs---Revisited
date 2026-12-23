import { dice } from '../models/kit';
import { CAGE } from '../models/taken';
import { Box } from './box';
import { Poured, type Floor as Slab } from './camps';
import type { Course } from './course';
import type { Ground } from './ground';
import type { Orders } from './orders';
import { CUT, FOUNTAIN, planOf, SQUARE, type Lot } from './streets';
import { Town, townRoad } from './town';
import { HALF, trackGround } from './track';
import type { Laid, Lie } from './yard';

/**
 * CATNAPPED: the town again, and the cats have taken it. Everybody who came to see the race sits in
 * cages, there are tanks behind the front doors, and then there is the general.
 */
export const CATNAPPED: Orders = {
  start: 130,
  crates: [560, 1420, 2420, 3200, 4260, 5180, 5980, 6960, 8020, 9060, 9980, 10760],
  round: true,
  big: 'cat-boots',
  tasks: [
    {
      tag: 'cage',
      what: 'CAGES',
      says: 'FREE YOUR FANS',
      done: 'YOUR FANS ARE FREE!',
      gives: 'flame',
    },
    {
      tag: 'tank',
      what: 'TANKS',
      says: 'DRIVE THE TANKS OUT OF TOWN',
      done: 'WHO IS THAT UP THERE?',
    },
    {
      tag: 'boots',
      what: 'BOOTS',
      says: 'KNOCK GENERAL BOOTS DOWN',
      done: 'THE TOWN IS YOURS!',
      comes: 'GENERAL BOOTS IS COMING DOWN!',
    },
  ],
  quick: 170,
};

const UP = Math.PI / 2;
/** Towards whoever looks at the picture: the way a cage's front is turned, to be seen. */
const FRONT = -UP;
/** Two rows of so many are locked up in each cage. */
const CAUGHT = 5;

/** The camps' floors, all of them inside the lap; the first camp is on the square. */
const CAMPS = [
  new Box(770, -1420, 0, 130, 130),
  new Box(-700, -1640, 0, 170, 130),
  new Box(-2370, -200, 0, 150, 150),
] as const;

const FLOORS: readonly Slab[] = [
  { box: CAMPS[0], paws: [[-52, -70, UP, 50]] },
  { box: CAMPS[1], paws: [[78, -58, UP, 60]] },
  { box: CAMPS[2], paws: [[70, 60, UP, 54]] },
];

/** The town with no grandstands in it, and no houses where the camps are. It has to be asked for
 * before anybody else asks for the town round this road. */
const taken = (course: Course) => planOf(course, { raced: false, grounds: CAMPS });

export const catnapGround = (course: Course): Ground => {
  taken(course);
  const road = townRoad(course);
  return trackGround(course, {
    ...road,
    open: true,
    country: (course) => new Poured(road.country(course), FLOORS),
  });
};

export const layCatnap = (course: Course, land: Lie): Laid => {
  taken(course);
  return new Taken(course, land).laid;
};

class Taken extends Town {
  constructor(course: Course, land: Lie) {
    super(course, land);
    this.floors = CAMPS;
    this.houses();
    this.setOut();
    this.onTheSquare();
    this.byTheCrossing();
    this.greenhouse();
    this.southRoad();
    this.onTheHill();
    this.westRoad();
    this.upTheHill();
    this.northRoad();
    this.shut();
    this.bends();
    this.banners();
    this.cut();
    this.pavements();
    this.streets();
    this.gardens();
    // he is not there before he comes, and he comes from above
    this.cat('cat-boots', FOUNTAIN.x, FOUNTAIN.y, 0, { tag: 'boots', later: true });
  }

  // ---- what there is more than one of

  /** A cage, and whom they caught in it. */
  private cage(x: number, y: number, seed: number): void {
    const { z } = this.put('camp-cage', x, y, FRONT, 0, 'cage');
    this.space(x, y, 74);
    const [u, v] = [(CAGE.wide * 2 - 26) / CAUGHT, (CAGE.deep * 2 - 22) / 2];
    for (let i = 0; i < CAUGHT * 2; i++) {
      const [col, row] = [i % CAUGHT, Math.floor(i / CAUGHT)];
      const n = (k: number): number => dice(i, seed, k);
      this.laid.crowd.push({
        look: Math.floor(n(1) * 100),
        x: x + (col - (CAUGHT - 1) / 2) * u + (n(2) - 0.5) * 4,
        y: y + (row - 0.5) * v + (n(3) - 0.5) * 3,
        z: z + CAGE.floor * 2,
        a: FRONT + (n(4) - 0.5) * 0.8,
        own: n(5),
        held: true,
      });
    }
  }

  /** A tank in the house beside the road that is nearest to so far along it: its gun sticks out of the
   * front door, for whoever looks. */
  private lurks(s: number, side: number): void {
    const to = this.course.stand(s, side * (HALF + 100));
    let best: Lot | null = null;
    let least = Infinity;
    for (const l of this.plan.lots) {
      const p = this.course.near(l.x, l.y, this.p);
      if (!p || Math.sign(p.d) !== side || Math.abs(p.d) > HALF + 150) continue;
      const far = Math.hypot(l.x - to.x, l.y - to.y);
      // its door is to be on this side
      const out = Math.sin(l.a + FRONT - this.course.stand(p.s).a) * side;
      if (far < least && out < -0.7) [best, least] = [l, far];
    }
    if (!best) return;
    const a = best.a + FRONT;
    const [x, y] = [best.x - Math.cos(a) * 8, best.y - Math.sin(a) * 8];
    this.laid.cats.push({ cat: 'cat-tank', x, y, a, tag: 'tank', lurks: true });
  }

  /** Steel in the way, first on one side of the road and then on the other. */
  private crosses(...at: readonly (readonly [s: number, d: number])[]): void {
    for (const [s, d] of at) this.beside(s, d, 'camp-cross', s);
  }

  /** A few things in a heap: crates of fish, barrels that go up. */
  private heap(x: number, y: number, seed: number): void {
    const l = [
      ['camp-crate', 0, 0],
      ['camp-crate', 25, 4],
      ['barrel-red', -20, 8],
      ['camp-crate', 10, 26],
      ['barrel-red', 34, 25],
    ] as const;
    l.forEach(([name, u, v], i) => {
      if ((seed + i) % 4 !== 3) this.put(name, x + u, y + v, (((seed * 7 + i * 3) % 5) - 2) * 0.09);
    });
    this.space(x + 6, y + 12, 34);
  }

  // ---- once round the town

  private setOut(): void {
    this.beside(300, HALF + 36, 'camp-sign', FRONT);
    this.crosses([440, -36], [520, 38]);
    this.guard('cat-mouse', 640, 30);
    this.guard('cat-mouse', 672, -26);
    this.lurks(900, 1);
  }

  /** The square: the fountain, the clock, the market, and a cage in the middle of it all. */
  private onTheSquare(): void {
    const { x, y } = SQUARE;
    this.cage(x + 126, y + 52, 1);
    this.guard('cat-turret', 838, -(HALF + 62));
    this.guard('cat-tower', 1150, -(HALF + 86));
    this.put('camp-banner', x + 60, y + 118, FRONT);
    this.put('camp-banner', x + 192, y + 118, FRONT);
    this.heap(x + 30, y - 44, 1);
    this.square();
    this.pigeons();
  }

  /** Down the hill to where the first street crosses the road, and the camp behind it. */
  private byTheCrossing(): void {
    const { x, y } = CAMPS[0];
    this.guard('cat-tower', 2210, 116);
    this.crosses([1940, 32], [2030, -36]);
    this.cage(x + 50, y + 26, 2);
    this.cat('cat-turret', x + 100, y + 106, 0);
    this.cat('cat-turret', x + 100, y - 98, 0);
    this.cat('cat-tank', x - 76, y + 60, 0, { tag: 'tank' });
    this.put('camp-tent', x - 84, y - 86, FRONT);
    this.put('camp-tent', x - 20, y - 96, FRONT + 0.06);
    this.put('camp-post', x - 100, y + 112);
    this.heap(x + 22, y - 62, 4);
    this.drives('cat-buggy', 2940, 20);
  }

  /** Mice in the hall of glass, for whoever takes the short cut. */
  private greenhouse(): void {
    for (const [u, v] of [
      [-90, -12],
      [10, 14],
      [96, -8],
    ] as const)
      this.cat('cat-mouse', ...CUT.at(u, v), CUT.a + Math.PI);
  }

  private southRoad(): void {
    this.guard('cat-mech', 4100, -128);
    this.crosses([3960, 36], [4470, -36], [4560, 38]);
    this.guard('cat-turret', 4400, 112);
    this.lurks(4700, -1);
  }

  /** Where they see all of the town from. */
  private onTheHill(): void {
    const { x, y } = CAMPS[1];
    this.cage(x - 84, y - 50, 3);
    this.cat('cat-radar', x + 60, y + 58, FRONT);
    this.cat('cat-turret', x - 130, y + 74, Math.PI);
    this.cat('cat-turret', x + 30, y - 96, -2.2);
    this.cat('cat-tower', x + 140, y - 92, FRONT);
    this.cat('cat-mech', x + 132, y + 8, Math.PI);
    this.put('camp-tent', x - 40, y + 88, FRONT);
    this.put('camp-post', x + 134, y + 96);
    this.heap(x - 16, y + 10, 2);
    this.crosses([5710, 34], [5800, -34]);
  }

  private westRoad(): void {
    this.lurks(6640, -1);
    this.drives('cat-buggy', 6900, -20);
    this.drives('cat-buggy', 7020, 24);
    this.guard('cat-tower', 7130, -126);
  }

  private upTheHill(): void {
    const { x, y } = CAMPS[2];
    this.guard('cat-turret', 7990, -112);
    this.cage(x - 56, y + 6, 4);
    this.cat('cat-turret', x - 114, y - 100, Math.PI);
    this.cat('cat-turret', x - 112, y + 116, Math.PI);
    this.cat('cat-tank', x + 72, y - 48, Math.PI, { tag: 'tank' });
    this.cat('cat-tower', x + 112, y + 112, Math.PI);
    this.put('camp-tent', x + 20, y - 108, FRONT);
    this.put('camp-tent', x + 88, y - 112, FRONT - 0.07);
    this.put('camp-post', x + 24, y + 116);
    this.heap(x + 62, y + 24, 3);
    this.guard('cat-mouse', 8560, 24);
    this.guard('cat-mouse', 8640, -28);
  }

  private northRoad(): void {
    this.crosses([9400, 34], [9490, -36]);
    this.guard('cat-turret', 9560, -114);
    this.lurks(10170, 1);
    this.guard('cat-mech', 10620, -124);
    this.guard('cat-mouse', 10440, 30);
    this.guard('cat-mouse', 10480, -24);
    this.drives('cat-buggy', 10960, 20);
  }

  /** One of them on the road, the way it goes. */
  private drives(cat: 'cat-buggy', s: number, d: number): void {
    const { x, y, a } = this.course.stand(s, d);
    this.cat(cat, x, y, a);
  }

  /** Nobody leaves: a wall across every street out of the town. */
  private shut(): void {
    for (const b of this.plan.streets) {
      for (const k of [1, -1]) {
        const [x, y] = b.at(k * (b.long - 24), 0);
        // the far end of one that leads away from the road
        if (this.away(x, y) < 700) continue;
        const near = [...Array(40).keys()]
          .map((i) => b.at(k * (b.long - 24 - i * 18), 0))
          .find(([px, py]) => this.away(px, py) < HALF + 170);
        if (!near) continue;
        const a = b.a + (k > 0 ? Math.PI : 0);
        this.put('camp-wall', ...near, a);
        const [c, s] = [Math.cos(a), Math.sin(a)];
        this.put('camp-cross', near[0] + c * 52 - s * 14, near[1] + s * 52 + c * 14, 0.6);
      }
    }
  }

  /** Round the bends, where there are tyres and people when somebody races: walls of theirs, steel,
   * a banner, a gap where somebody has been through already. */
  protected override bends(): void {
    const { course } = this;
    for (const [i, b] of course.bends.entries()) {
      const out = -b.way;
      const n = Math.floor((b.to - b.from + 140) / 92);
      for (let k = 0; k < n; k++) {
        const [s, d] = [b.from - 40 + k * 92, out * (HALF + 58)];
        const { x, y, a } = course.stand(s, d);
        const what = dice(k, i, 33);
        if (what < 0.24 || !this.space(x, y, 40, false)) continue;
        if (what < 0.5) this.beside(s, d, 'camp-cross', k);
        else this.wall(s, d, a + (out > 0 ? FRONT : UP));
      }
    }
  }

  private wall(s: number, d: number, a: number): void {
    this.beside(s, d, 'camp-wall', a - this.course.stand(s).a);
  }

  /** Their colours along the road, on both sides. */
  private banners(): void {
    for (let s = 180, i = 0; s < this.course.length - 60; s += 236, i++) {
      const d = (i % 2 ? 1 : -1) * (HALF + 20);
      const { x, y } = this.course.stand(s, d);
      if (this.plan.street(x, y) < 12 || !this.free(x, y, 16)) continue;
      this.beside(s, d, 'camp-banner', FRONT - this.course.stand(s).a);
    }
  }
}
