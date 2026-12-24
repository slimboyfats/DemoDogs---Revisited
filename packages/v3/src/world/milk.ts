import { M } from '../engine/materials';
import { Box } from './box';
import { Canyon, Desert } from './canyon';
import { Poured, type Floor } from './camps';
import type { Course } from './course';
import type { Ground } from './ground';
import type { Orders } from './orders';
import { trackGround } from './track';
import type { Laid, Lie } from './yard';

/**
 * SPILT MILK: the canyon again, but the cats have it. Up the road past three camps, each with a
 * radar, through their gate, and into the base where they keep the milk.
 */
export const SPILT_MILK: Orders = {
  start: 420,
  crates: [1330, 2620, 3860, 5080, 6250, 7340, 8420, 9720, 10380],
  big: 'cat-king',
  tasks: [
    {
      tag: 'radar',
      what: 'RADARS',
      says: 'BLOW UP THE RADARS',
      done: 'THEY ARE BLIND NOW!',
      // blind, they do not see what comes
      gives: 'strike',
    },
    { tag: 'gate', what: 'GATE', says: 'BREAK THROUGH THE GATE', done: 'WE ARE IN!' },
    {
      tag: 'base',
      what: 'BASE',
      says: 'FLATTEN THE BASE',
      done: 'WHAT IS THAT RUMBLE?',
      hatch: 'shed',
    },
    {
      tag: 'king',
      what: 'KING',
      says: 'STOP KING MITTENS',
      done: 'GOOD DOGS!',
      comes: 'KING MITTENS IS AWAKE!',
    },
  ],
  quick: 165,
};

const UP = Math.PI / 2;
/** Towards whoever looks at the picture: the way a house's front is turned, to be seen. */
const FRONT = -UP;

/** Where the gate stands across the road, and the ground behind it, walled all round. */
const GATE = { x: -2500, y: -522 } as const;
const BASE = new Box(-1970, -80, 0, 790, 430);

/** The camps' floors: each on the side of the road where houses do not hide it. */
function camps(course: Course): readonly [Box, Box, Box] {
  const at = (s: number, d: number, long: number, wide: number): Box => {
    const { x, y } = course.stand(s, d);
    return new Box(x, y, 0, long, wide);
  };
  return [at(3220, 206, 118, 232), at(4550, -226, 245, 126), at(6720, -230, 270, 130)];
}

const floors = (course: Course): readonly Floor[] => {
  const [a, b, c] = camps(course);
  return [
    { box: a, paws: [[8, 45, UP, 66]] },
    { box: b, paws: [[100, 25, UP, 54]] },
    { box: c, paws: [[-105, 22, UP, 60]] },
    {
      box: BASE,
      paws: [
        [510, -220, UP, 150],
        [-640, 250, UP, 90],
      ],
    },
  ];
};

export const milkGround = (course: Course): Ground =>
  trackGround(course, {
    open: true,
    road: { top: M.pitch, worn: M.pitchWorn, under: M.pitchDark, deep: M.rust1 },
    lines: { edge: M.line, middle: M.lineYellow },
    verge: { wide: 4, some: M.desertDark, most: M.desertLight },
    pit: { top: M.sand, under: M.desertDark },
    country: (course) => new Poured(new Desert(course), floors(course)),
  });

export const layMilk = (course: Course, land: Lie): Laid => new Milk(course, land).laid;

class Milk extends Canyon {
  constructor(course: Course, land: Lie) {
    super(course, land);
    const [a, b, c] = camps(course);
    this.floors = [a, b, c, BASE.grown(20)];
    this.setOut();
    this.firstCamp(a);
    this.secondCamp(b);
    this.thirdCamp(c);
    this.gauntlet();
    this.base();
    this.wilds();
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
  }

  /** Steel in the way, first on one side of the road and then on the other. */
  private crosses(...at: readonly (readonly [s: number, d: number])[]): void {
    for (const [s, d] of at) this.beside(s, d, 'camp-cross', s);
  }

  /** From where the rocks came down behind the driver, up to where the shooting starts. */
  private setOut(): void {
    for (const [s, d, i] of [
      [96, -72, 2],
      [110, 74, 5],
      [40, 4, 1],
      [40, -130, 4],
    ] as const)
      this.beside(s, d, `cliff${i}`, UP + d * 0.002);
    for (const [s, d, i] of [
      [190, -34, 0],
      [214, 30, 1],
      [176, 66, 2],
      [236, -70, 1],
    ] as const)
      this.beside(s, d, `boulder${i}`, d);
    this.beside(760, 104, 'camp-sign', FRONT);
    this.beside(800, 112, 'camp-post');
    this.guard('cat-tower', 1050, 112);
    this.beside(1000, 96, 'barrel-red');
    this.guard('cat-turret', 1700, 108);
    for (const [s, d] of [
      [1650, 92],
      [1664, 112],
      [1748, 96],
    ] as const)
      this.beside(s, d, 'barrel-red');
    // the milk goes by road
    this.guard('cat-truck', 2130, 22, { tag: 'milk' });
    this.guard('cat-truck', 2290, -20, { tag: 'milk' });
    this.guard('cat-buggy', 2010, -26);
    this.arch(2010, 1);
  }

  private firstCamp({ x, y }: Box): void {
    this.cat('cat-radar', x + 52, y + 88, FRONT, { tag: 'radar' });
    this.cat('cat-tower', x - 76, y + 168, UP);
    this.cat('cat-turret', x - 72, y - 150, UP);
    this.put('camp-tent', x + 52, y - 62, FRONT);
    this.put('camp-tent', x + 60, y - 160, FRONT + 0.1);
    this.put('camp-post', x + 96, y + 206);
    this.put('camp-post', x - 100, y + 30);
    this.heap(x - 20, y + 170, 1);
    this.heap(x - 60, y - 60, 2);
    this.heap(x + 6, y - 208, 5);
    this.crosses([3010, -34], [3140, 32], [3330, -30], [3460, 34]);
  }

  private secondCamp({ x, y }: Box): void {
    this.cat('cat-radar', x - 6, y + 62, FRONT, { tag: 'radar' });
    this.cat('cat-tower', x + 196, y - 74, 0);
    this.cat('cat-tower', x - 196, y - 74, 0);
    this.cat('cat-tank', x + 84, y - 62, 0);
    this.cat('cat-mouse', x - 92, y - 66, 0);
    this.cat('cat-mouse', x - 124, y - 50, 0);
    this.put('camp-tent', x - 140, y + 56, FRONT);
    this.put('camp-tent', x + 196, y + 66, FRONT);
    this.put('camp-post', x - 224, y + 100);
    this.put('camp-post', x + 70, y + 104);
    this.heap(x - 62, y + 44, 2);
    this.heap(x + 130, y - 84, 4);
    this.heap(x - 210, y + 10, 7);
    this.crosses([4300, 30], [4460, -36], [4660, 34]);
  }

  private thirdCamp({ x, y }: Box): void {
    // two that waited for this, before one gets there
    this.guard('cat-buggy', 5520, 128);
    this.guard('cat-buggy', 5600, -128);
    this.arch(5640, 0);
    this.cat('cat-radar', x + 14, y + 68, FRONT, { tag: 'radar' });
    this.cat('cat-turret', x + 214, y - 84, 0);
    this.cat('cat-turret', x - 214, y - 84, 0);
    this.cat('cat-mech', x + 70, y - 70, 0);
    this.cat('cat-tower', x + 128, y + 34, 0);
    this.put('camp-tent', x - 216, y + 66, FRONT);
    this.put('camp-tent', x + 220, y + 76, FRONT);
    this.put('camp-post', x - 60, y + 108);
    this.put('camp-post', x + 246, y + 14);
    this.heap(x - 60, y + 40, 3);
    this.heap(x - 130, y - 88, 6);
    this.heap(x + 60, y + 20, 1);
    this.crosses([6480, -30], [6600, 34], [6840, -34], [6980, 30]);
  }

  /** Mice wound up beside the road, then towers on both sides of it, all the way to the gate. */
  private gauntlet(): void {
    for (const [s, d] of [
      [7420, 98],
      [7560, -100],
      [7700, -104],
      [8040, 104],
      [8180, -98],
      [8330, 102],
    ] as const)
      this.guard('cat-mouse', s, d);
    this.guard('cat-tower', 8620, -112);
    this.guard('cat-tower', 8800, 112);
    this.guard('cat-tower', 8990, -114);
    this.guard('cat-tank', 9070, 30);
    this.crosses([8700, 30], [8890, -30]);
  }

  private base(): void {
    this.enclose();
    const { x: gx, y: gy } = GATE;
    this.put('camp-gate', gx, gy, FRONT, 0, 'gate');
    // what one comes upon behind the gate
    this.cat('cat-turret', -2262, -318, Math.PI);
    this.cat('cat-turret', -2620, -40, -UP);
    this.cat('cat-tower', -2380, 170, -UP);
    this.cat('cat-tank', -2150, -170, Math.PI);
    this.put('camp-tent', -2670, -330, FRONT);
    this.put('camp-tent', -2680, -210, FRONT);
    this.put('camp-tent', -2560, 180, FRONT);
    this.put('camp-tent', -2250, -430, FRONT);
    this.heap(-2640, -120, 2);
    this.heap(-2300, -230, 5);
    this.heap(-2450, 160, 3);
    // the milk, the rocket that has been drinking it, those who think of such things
    this.put('camp-silo', -1960, -330, FRONT, 0, 'base');
    this.put('camp-silo', -1850, -330, FRONT, 0, 'base');
    this.heap(-1900, -270, 6);
    this.heap(-2050, -350, 1);
    this.put('camp-fish', -2110, 236, FRONT, 0, 'base');
    this.heap(-2030, 190, 4);
    this.put('camp-hq', -1800, 240, FRONT, 0, 'base');
    this.put('camp-post', -1895, 172);
    this.put('camp-post', -1705, 172);
    this.cat('cat-tower', -1965, 140, -UP);
    this.cat('cat-tower', -1635, 140, -UP);
    this.cat('cat-mech', -1800, 120, Math.PI);
    // where something sleeps that nobody has seen by day
    this.put('camp-shed', -1420, 240, FRONT, 0, 'shed');
    this.heap(-1530, 180, 2);
    this.heap(-1310, 200, 7);
    this.cat('cat-tank', -1560, -150, Math.PI);
    this.cat('cat-turret', -1290, 120, Math.PI);
    this.cat('cat-king', -1420, 210, FRONT, { tag: 'king', later: true });
    this.put('camp-tent', -1260, -400, FRONT);
    this.put('camp-tent', -1360, -410, FRONT);
    this.heap(-1300, -330, 3);
  }

  /** A wall all round, a pillar at each corner and each side of the gate. */
  private enclose(): void {
    const { x, y, long, wide } = BASE;
    const [left, right] = [x - long - 12, x + long + 12];
    const [low, high] = [GATE.y, y + wide + 12];
    const run = (x0: number, y0: number, x1: number, y1: number, a: number): void => {
      const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 80);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        this.put('camp-wall', x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, a);
      }
    };
    const [from, to] = [GATE.x - 99, GATE.x + 99];
    run(left + 20, low, from - 20, low, FRONT);
    run(to + 20, low, right - 20, low, FRONT);
    run(left + 20, high, right - 20, high, UP);
    run(left, low + 20, left, high - 20, Math.PI);
    run(right, low + 20, right, high - 20, 0);
    for (const [px, py] of [
      [left, low],
      [left, high],
      [right, low],
      [right, high],
      [from, low],
      [to, low],
    ] as const)
      this.put('camp-pillar', px, py, FRONT);
  }
}
