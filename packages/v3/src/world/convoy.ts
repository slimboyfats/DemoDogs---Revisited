import { M } from '../engine/materials';
import { dice } from '../models/kit';
import { Box } from './box';
import { Poured, type Floor } from './camps';
import type { Course } from './course';
import { Forest, FOREST_WATER } from './forest';
import { Meadow } from './grass';
import type { Ground } from './ground';
import type { Orders } from './orders';
import { HALF, trackGround } from './track';
import type { Laid, Lie } from './yard';

/**
 * MILK RUN: the forest again, and the cats are cutting it down round a dairy of theirs. Their
 * lorries go round it with the milk; stop them, flatten the dairy, and mind what comes from behind.
 */
export const MILK_RUN: Orders = {
  start: 130,
  crates: [900, 1580, 2520, 3690, 4420, 5440, 6330, 7480, 8400, 9500, 10180],
  round: true,
  big: 'cat-rig',
  tasks: [
    {
      tag: 'milk',
      what: 'LORRIES',
      says: 'STOP THE MILK LORRIES',
      done: 'NO MILK TODAY!',
      gives: 'strike',
    },
    { tag: 'dairy', what: 'DAIRY', says: 'BLOW UP THE DAIRY', done: 'DO YOU HEAR THAT HORN?' },
    {
      tag: 'train',
      what: 'LONG TOM',
      says: 'SHOOT LONG TOM APART',
      done: 'GOOD DOGS!',
      comes: 'LONG TOM IS BEHIND YOU!',
    },
  ],
  quick: 120,
};

const UP = Math.PI / 2;
/** Towards whoever looks at the picture: the way a house's front is turned, to be seen. */
const FRONT = -UP;
/** How far round a camp the trees are gone. */
const FELLED = 210;

/** The camps' floors: where they cut the wood, where they keep watch, and the dairy. All of them lie
 * in the forest's middle, where nothing of them hides the road. */
function camps(course: Course): readonly [Box, Box, Box] {
  const at = (s: number, d: number, long: number, wide: number): Box => {
    const { x, y } = course.stand(s, d);
    return new Box(x, y, 0, long, wide);
  };
  return [at(1880, -212, 100, 172), at(4840, -222, 220, 116), at(6900, -304, 350, 194)];
}

const floors = (course: Course): readonly Floor[] => {
  const [a, b, c] = camps(course);
  return [
    { box: a, paws: [[6, -70, UP, 54]] },
    { box: b, paws: [[96, 14, UP, 50]] },
    { box: c, paws: [[-32, -84, UP, 84]] },
  ];
};

export const convoyGround = (course: Course): Ground =>
  trackGround(course, {
    open: true,
    water: FOREST_WATER,
    road: { top: M.asphalt, worn: M.rubber, under: M.asphaltDark, deep: M.dirt },
    lines: { edge: M.line, middle: M.line },
    verge: { wide: 5, some: M.dirtDark, most: M.dirt },
    pit: { top: M.sand, under: M.sandDark },
    country: (course) => new Poured(new Meadow(course), floors(course)),
  });

export const layConvoy = (course: Course, land: Lie): Laid => new Convoy(course, land).laid;

class Convoy extends Forest {
  constructor(course: Course, land: Lie) {
    super(course, land);
    const [a, b, c] = camps(course);
    this.floors = [a, b, c];
    this.setOut();
    this.loggers(a);
    this.lorries(2790);
    this.watch(b);
    this.lorries(4720);
    this.dairy(c);
    this.fences();
    this.lake();
    for (const [i, s] of [900, 1900, 3600, 5200].entries())
      this.roost('dove', s, (i % 2 ? 1 : -1) * (HALF + 88), 30, 8);
    this.wood();
  }

  protected override felled(x: number, y: number): boolean {
    return this.floors.some((b) => b.off(x, y) < FELLED * (0.5 + dice(x / 30, y / 30) * 0.5));
  }

  /** Two of them with the milk, one behind the other, and who looks after them. */
  private lorries(s: number): void {
    this.lorry(s, 24);
    this.lorry(s + 150, -20);
    this.drives('cat-buggy', s + 270, 26);
  }

  private lorry(s: number, d: number): void {
    this.drives('cat-truck', s, d, 'milk');
  }

  /** One of them on the road, the way it goes. */
  private drives(cat: 'cat-truck' | 'cat-buggy', s: number, d: number, tag?: string): void {
    const { x, y, a } = this.course.stand(s, d);
    this.cat(cat, x, y, a, tag ? { tag } : {});
  }

  private setOut(): void {
    this.beside(330, 104, 'camp-sign', FRONT);
    this.lorry(520, -24);
    this.lorry(680, 22);
    this.guard('cat-tower', 830, 116);
    this.beside(790, 100, 'barrel-red');
    this.heap(845, 158, 3);
    this.trunks(980, -118, 0.2);
    // on the way down, before the bend
    this.guard('cat-turret', 2090, 112);
    this.trunks(2160, 126, UP);
    // he is not there before he comes, and that is from behind whoever is about by then
    const { x, y, a } = this.course.stand(MILK_RUN.start - 600);
    this.cat('cat-rig', x, y, a, { tag: 'train', later: true });
  }

  /** Trunks in a heap beside the road, along it but for `a`. */
  private trunks(s: number, d: number, a = 0): void {
    const { x, y } = this.course.stand(s, d);
    this.space(x, y, 40);
    this.beside(s, d, 'logs', UP + a);
  }

  /** A few things in a heap: crates of fish, barrels that go up. */
  private heap(s: number, d: number, seed: number): void {
    const { x, y } = this.course.stand(s, d);
    this.pile(x, y, seed);
  }

  private pile(x: number, y: number, seed: number): void {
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

  /** Where they cut the wood. */
  private loggers({ x, y }: Box): void {
    this.cat('cat-turret', x + 52, y + 120, 0);
    this.cat('cat-turret', x + 52, y - 128, 0);
    this.cat('cat-tower', x - 40, y + 30, 0);
    this.cat('cat-mouse', x + 60, y + 20, 0);
    this.cat('cat-mouse', x + 62, y - 14, 0);
    this.put('camp-tent', x - 52, y + 122, FRONT);
    this.put('camp-tent', x - 52, y - 132, FRONT + 0.08);
    this.put('camp-post', x - 10, y + 148);
    for (const [u, v, a] of [
      [0, 78, 0.05],
      [-46, -52, UP],
      [4, -150, 0],
    ] as const)
      this.put('logs', x + u, y + v, UP + a);
    this.pile(x + 20, y - 20, 1);
  }

  /** From where they see whoever comes, and have them shot at from far away. */
  private watch({ x, y }: Box): void {
    this.cat('cat-radar', x - 20, y + 58, FRONT);
    this.cat('cat-tower', x + 178, y - 70, 0);
    this.cat('cat-tower', x - 178, y - 70, Math.PI);
    this.cat('cat-tank', x + 66, y - 58, 0);
    this.put('camp-tent', x - 128, y + 58, FRONT);
    this.put('camp-tent', x + 186, y + 62, FRONT);
    this.put('camp-post', x + 60, y + 92);
    this.put('logs', x - 86, y - 60, UP);
    this.pile(x + 116, y + 40, 4);
    this.pile(x - 190, y + 8, 7);
    // along the bend that follows, wound up and waiting
    for (const [s, d] of [
      [5480, 96],
      [5640, -98],
      [5760, 98],
    ] as const)
      this.guard('cat-mouse', s, d);
    this.guard('cat-turret', 5880, -110);
    this.trunks(5400, -120, 0.1);
  }

  /** The dairy, its tanks, and those who live by it. */
  private dairy({ x, y }: Box): void {
    this.put('camp-dairy', x + 66, y + 84, FRONT, 0, 'dairy');
    for (const u of [-120, -196, -272]) this.put('camp-silo', x + u, y + 110, FRONT, 0, 'dairy');
    this.put('camp-silo', x + 252, y + 98, FRONT, 0, 'dairy');
    this.cat('cat-tower', x + 312, y - 146, 0);
    this.cat('cat-tower', x - 312, y - 146, Math.PI);
    this.cat('cat-tower', x - 158, y + 30, FRONT);
    this.cat('cat-turret', x + 176, y - 30, FRONT);
    this.cat('cat-turret', x - 262, y - 6, FRONT);
    this.cat('cat-tank', x - 60, y - 120, 0);
    this.cat('cat-mech', x + 200, y - 128, 0);
    this.put('camp-tent', x + 300, y + 16, FRONT);
    this.put('camp-tent', x + 306, y + 130, FRONT);
    this.put('camp-tent', x - 306, y + 74, FRONT);
    this.put('camp-post', x + 196, y + 150);
    this.pile(x - 118, y + 18, 5);
    this.pile(x + 140, y + 34, 2);
    this.pile(x - 316, y - 62, 6);
    this.pile(x + 96, y - 40, 3);
    this.put('logs', x + 260, y - 84, 0.1);
    this.put('camp-crate', x + 30, y - 12, 0.2);
    this.put('camp-crate', x + 56, y - 6, -0.1);
  }

  /** Wooden fences round the bends, trunks lying here and there: no track to race on any more. */
  private fences(): void {
    const { course } = this;
    for (const [i, b] of course.bends.entries()) {
      const out = -b.way;
      const n = Math.floor((b.to - b.from + 160) / 41);
      for (let k = 0; k < n; k++) {
        // somebody has been through it already
        if (dice(k, i, 31) < 0.2) continue;
        const [s, d] = [b.from - 60 + k * 41, out * (HALF + 34)];
        const { x, y } = course.stand(s, d);
        if (this.space(x, y, 24, false)) this.beside(s, d, `fence${k % 3}`);
      }
      const s = b.from + 90;
      const { x, y } = course.stand(s, b.way * (HALF + 54));
      if (this.space(x, y, 30)) this.beside(s, b.way * (HALF + 54), `ruin${i % 3}`, 0.12);
    }
    for (const [s, d] of [
      [7700, 128],
      [8160, -122],
      [8560, 124],
      [9720, -118],
      [10060, 122],
    ] as const)
      this.trunks(s, d, dice(s) * 0.3);
  }
}
