import { NOON, type Light } from '../engine/light';
import { M } from '../engine/materials';
import { normalize } from '../engine/math';
import { dice } from '../models/kit';
import { TREES } from '../models/nature';
import { BUILT, CRANE, HALL, LENGTHS } from '../models/town';
import type { Box } from './box';
import { Course, type Corner } from './course';
import type { Ground } from './ground';
import { CUT, Floor, FOUNTAIN, painted, planOf, SQUARE, type Plan } from './streets';
import { HALF, LEAD, sharp, trackGround, type Look } from './track';
import { Yard, type Laid, type Lie } from './yard';

/** The town: a race through its streets, houses one can drive right through on both sides, and a
 * hall of glass across the inside of a bend. */

/** The track's corners, clockwise from the end of the straight past the grandstand. */
const CORNERS: readonly Corner[] = [
  [1000, 0, 340],
  [1000, -2400, 330],
  [-400, -2400, 440],
  [-1450, -1350, 460],
  [-2600, -1350, 360],
  [-2600, 350, 360],
  [-1750, 350, 460],
  [-1250, 0, 460],
];

export const townCourse = (): Course => new Course(CORNERS, HALF, 520, LEAD);

/** A clear morning: the sun stands low enough to shine in at the windows of the fronts. */
export const TOWN_DAY: Light = {
  ...NOON,
  from: normalize([0.62, -0.5, 0.94]),
  sun: [1, 0.95, 0.84],
};

/** What the road through it is like, and what lies beside it. */
export const townRoad = (course: Course): Look => ({
  road: { top: M.tar, worn: M.tarWorn, under: M.tarDark, deep: M.dirtDark },
  lines: { edge: M.line, middle: M.line },
  verge: { wide: 0, some: M.paving, most: M.paving },
  pit: { top: M.blue, under: M.tarDark, band: M.white },
  painted: painted(course),
  country: (course) => new Floor(course),
});

export const townGround = (course: Course): Ground => trackGround(course, townRoad(course));

export const layTown = (course: Course, land: Lie): Laid => new Race(course, land).laid;

/** What may stand on the pavement beside the road: how far from its edge, how much room it takes
 * along it, and how often it comes up; `tall`: not where it would hide the road. */
const ROADSIDE = [
  { name: 'parked', kinds: 6, off: 24, long: 62, often: 0.3 },
  { name: 'bench', kinds: 0, off: 36, long: 40, often: 0.16 },
  { name: 'stall', kinds: 4, off: 30, long: 34, often: 0.13 },
  { name: 'tree', kinds: 4, off: 37, long: 44, often: 0.2, tall: true },
  { name: 'hydrant', kinds: 0, off: 18, long: 26, often: 0.13 },
] as const;

/** What the town is made of, whoever has it. */
export class Town extends Yard {
  protected readonly plan: Plan;

  constructor(course: Course, land: Lie) {
    super(course, land);
    this.plan = planOf(course);
    this.seats = this.plan.seats;
  }

  /** A house on every lot, and the hall of glass over the short cut. */
  protected houses(): void {
    for (const { house, x, y, a } of this.plan.lots) this.put(`house${house}`, x, y, a, 1);
    for (let i = 0; i + 1 < LENGTHS.length; i++) {
      const u = (LENGTHS[i]! + LENGTHS[i + 1]! - HALL.long) * (BUILT.hall / 2);
      this.put(`hall${i}`, ...CUT.at(u, 0), CUT.a);
    }
  }

  protected bends(): void {
    for (const [i, b] of this.course.bends.entries()) {
      const out = -b.way as 1 | -1;
      if (sharp(b)) {
        this.run(b, out, b.from - 160, b.to + 280, i * 7);
        this.boards(b);
        this.inside(b, i, 'stall');
      } else this.run(b, out, b.from, b.to + 60, i * 7);
    }
    this.run(this.course.bends[0]!, 1, 80, LEAD - 200, 100);
  }

  /** Something on the ground by the points of the compass, out of the way of what stands there. */
  protected stand(name: string, x: number, y: number, a: number, r: number): void {
    if (!this.free(x, y, r)) return;
    const p = this.course.near(x, y, this.p);
    if (p) this.beside(p.s, p.d, name, a - this.course.stand(p.s).a);
    else this.put(name, x, y, a);
  }

  /** The square: a fountain, the clock over it, a market. */
  protected square(): void {
    const { x, y } = SQUARE;
    this.put('fountain', FOUNTAIN.x, FOUNTAIN.y);
    this.put('clock', x - 150, y - 16);
    for (let i = 0; i < 5; i++) this.stand(`stall${i % 4}`, x - 78 + i * 62, y - 84, 0, 10);
    for (const k of [-1, 1]) this.stand('bench', FOUNTAIN.x + k * 74, FOUNTAIN.y, k * -1.57, 6);
    this.stand('bench', FOUNTAIN.x, FOUNTAIN.y - 66, 0, 6);
    for (const [u, v] of [
      [-176, -110],
      [176, -110],
      [176, 20],
      [-60, -112],
    ] as const)
      this.stand(`tree${(u + 200) % 3}`, x + u, y + v, 0, 8);
  }

  /** Pigeons on the square, and by the road. */
  protected pigeons(): void {
    const { laid, course } = this;
    const { x, y } = SQUARE;
    laid.flocks.push({ kind: 'pigeon', x: x - 96, y: y + 40, r: 30, n: 11 });
    laid.flocks.push({ kind: 'pigeon', x: x + 110, y: y + 44, r: 24, n: 8 });
    for (const [i, b] of course.bends.entries())
      this.roost('pigeon', b.to + 220 + dice(i, 81) * 200, (i % 2 ? 1 : -1) * (HALF + 40), 20, 7);
  }

  /** People who are on the square for the shops. */
  protected shoppers(): void {
    const { x, y } = SQUARE;
    for (let i = 0; i < 26; i++) {
      const [px, py] = [x - 100 + dice(i, 1, 91) * 270, y - 60 + dice(i, 2, 91) * 150];
      if (Math.hypot(px - FOUNTAIN.x, py - FOUNTAIN.y) < 54 || !this.free(px, py, 0)) continue;
      this.walker(px, py, dice(i, 3, 91) * 6.3, i);
    }
  }

  /** Someone who stands about. */
  private walker(x: number, y: number, a: number, i: number): void {
    const z = this.land.height(x, y);
    this.laid.crowd.push({ look: i % 10, x, y, z, a, own: dice(i, 4, 91) });
  }

  /** Where something is being built: a crane whose arm hangs over the road, and what would bring it
   * down at its foot. */
  protected site(s: number): void {
    const side = 1;
    const mast = side * (HALF + 44);
    const middle = (CRANE.long / 2 - CRANE.mast) * BUILT.crane;
    this.beside(s, mast - side * middle, 'crane', -(side * Math.PI) / 2);
    for (const [u, off] of [
      [-30, 30],
      [28, 42],
    ] as const)
      this.beside(s + u, side * (HALF + off), 'tnt', u / 90);
    for (const [u, off, name] of [
      [-64, 28, 'crate'],
      [-88, 36, 'barrel-red'],
      [60, 26, 'crate'],
      [82, 34, 'barrel-green'],
    ] as const)
      this.beside(s + u, side * (HALF + off), name, dice(u, 7) - 0.5);
  }

  /** The way in and the way out of the short cut: boards, flowers and trees along it. */
  protected cut(): void {
    const { long, wide } = CUT;
    for (const k of [1, -1])
      for (let u = 44 - long; u < long - 40; u += 54) {
        const [x, y] = CUT.at(u, k * (wide + 18));
        if (this.plan.street(x, y) < 8 || Math.abs(u) < 126) continue;
        if (this.away(x, y) < HALF + 34) continue;
        this.stand(`hedge${Math.floor(dice(u, k) * 3)}`, x, y, CUT.a, 4);
      }
  }

  /** What stands along the road on its pavements, now this, now that, and lamps in between. */
  protected pavements(): void {
    const { course, plan } = this;
    for (const side of [1, -1]) {
      const face = side > 0 ? 0 : Math.PI;
      let last = '';
      for (let s = 20, i = 0; s < course.length - 40; i++) {
        const n = (k: number): number => dice(i, side, k + 50);
        const low = this.below(s, side) > 0.4;
        let left = n(1);
        const next = ROADSIDE.find(({ often }) => (left -= often) < 0);
        if (!next || next.name === last || ('tall' in next && low)) {
          if (i % 3 === 0 && !low) this.kept(s, side * (HALF + 16), 'street-lamp', face, 12);
          s += 34;
          last = '';
          continue;
        }
        const { name, kinds, off, long } = next;
        const which = kinds ? `${name}${Math.floor(n(2) * kinds)}` : name;
        const a = name === 'parked' && n(3) > 0.5 ? face + Math.PI : face;
        const [mid, d] = [s + long / 2, side * (HALF + off)];
        const { x, y } = course.stand(mid, d);
        if (!this.bent(mid, side) && plan.street(x, y) > long / 2) this.kept(mid, d, which, a, 14);
        s += long + 8 + n(4) * 40;
        last = name;
      }
    }
  }

  /** Something beside the road, if there is room for it. */
  private kept(s: number, d: number, name: string, a: number, r: number): void {
    const { x, y } = this.course.stand(s, d);
    if (this.plan.street(x, y) > 4 && !this.bent(s, Math.sign(d)) && this.free(x, y, r))
      this.beside(s, d, name, a);
  }

  /** Whether walls and tyres stand there already, or cars cut the corner. */
  private bent(s: number, side: number): boolean {
    return this.course.bends.some((b) => {
      const u = this.course.gap(b.mid, s);
      const half = (b.to - b.from) / 2;
      return side === -b.way ? u > -half - 190 && u < half + 310 : Math.abs(u) < half + 60;
    });
  }

  /** Cars left at the side of the streets; barriers where one leads out of the town. */
  protected streets(): void {
    for (const [i, b] of this.plan.streets.entries()) {
      for (let u = 130 - b.long, k = 0; u < b.long - 130; u += 74, k++) {
        if (dice(k, i, 20) > 0.42) continue;
        const side = dice(k, i, 21) > 0.5 ? 1 : -1;
        const [x, y] = b.at(u, side * (b.wide - 13));
        if (!this.course.near(x, y, this.p) || this.crossed(b, x, y)) continue;
        this.stand(
          `parked${Math.floor(dice(k, i, 22) * 6)}`,
          x,
          y,
          b.a + (side > 0 ? 0 : 3.14),
          14,
        );
      }
    }
  }

  /** Whether another street runs over a place of this one, or there is a bend of the road there. */
  private crossed(b: Box, x: number, y: number): boolean {
    return this.plan.streets.some((o) => o !== b && o.off(x, y) < 40);
  }

  /** Trees, hedges and bushes wherever there is a lawn. */
  protected gardens(): void {
    const { plan } = this;
    this.scatter(46, (x, y, n) => {
      if (n(2) > 0.5) return;
      const off = this.room(x, y);
      if (off < 60 || !plan.open(x, y, 30) || !this.clear(off, 28, 76)) return;
      if (!this.bare(x, y)) return;
      const { green, young, all } = TREES;
      const which = n(6) < 0.12 ? all - 1 : n(6) > 0.7 ? green + Math.floor(n(3) * young) : 0;
      this.put(`tree${which || Math.floor(n(3) * 4)}`, x, y, Math.floor(n(4) * 4) * (Math.PI / 2));
    });
    this.scatter(34, (x, y, n) => {
      if (n(2) > 0.4) return;
      const off = this.room(x, y);
      if (off < 54 || !plan.open(x, y, 14) || !this.free(x, y, 6)) return;
      this.put(`bush${Math.floor(n(3) * 6)}`, x, y);
    });
  }
}

/** The town as it is raced in. */
class Race extends Town {
  constructor(course: Course, land: Lie) {
    super(course, land);
    this.start();
    this.kerbs();
    this.bends();
    this.stands(this.seats, (k) => (k === 0 ? 40 : 14));
    this.houses();
    this.square();
    this.pigeons();
    this.shoppers();
    this.site(course.bends[4]!.to + 420);
    this.cut();
    this.pavements();
    // flags from one side of the road to the other
    for (const s of [200, 2280, 4420, 7000, 9400]) this.beside(s, 0, 'bunting');
    this.streets();
    this.gardens();
  }
}
