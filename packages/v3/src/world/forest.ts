import { M } from '../engine/materials';
import { cloud, dice } from '../models/kit';
import { TREES } from '../models/nature';
import { Course, type Corner } from './course';
import { Meadow } from './grass';
import type { Ground } from './ground';
import { HALF, LEAD, sharp, trackGround } from './track';
import { Yard, type Laid, type Lie, type Seats } from './yard';

/** The forest: a sunny meadow between woods, grandstands on the straights. */

/** The track's corners, clockwise from the end of the straight past the grandstand. */
const CORNERS: readonly Corner[] = [
  [340, 0, 340],
  [340, -1250, 330],
  [1350, -1250, 360],
  [1350, -2150, 400],
  [-100, -2150, 460],
  [-650, -1740, 460],
  [-2300, -1740, 420],
  [-2300, 0, 420],
];

export const forestCourse = (): Course => new Course(CORNERS, HALF, 520, LEAD);

export const forestGround = (course: Course): Ground =>
  trackGround(course, {
    road: { top: M.asphalt, worn: M.rubber, under: M.asphaltDark, deep: M.dirt },
    lines: { edge: M.line, middle: M.line },
    verge: { wide: 3, some: M.dirtDark, most: M.dirt },
    pit: { top: M.sand, under: M.sandDark },
    country: (course) => new Meadow(course),
  });

export const layForest = (course: Course, land: Lie): Laid => new Race(course, land).laid;

/** The country trees are planted in. */
const WILD = { x0: -2860, y0: -2700, x1: 1900, y1: 560 } as const;

/** What the forest is made of, whoever has it. */
export class Forest extends Yard {
  constructor(course: Course, land: Lie) {
    super(course, land, WILD);
  }

  /** Whether the trees there have been cut down. */
  protected felled?(x: number, y: number): boolean;

  /** The wood: trees in groups, bushes at their feet, rocks, flowers everywhere there is room. */
  protected wood(): void {
    this.scatter(48, (x, y, n) => {
      if (n(2) > 0.25 + cloud(x / 170, y / 170, 6) * 0.75) return;
      const off = this.room(x, y);
      if (off < 0) return;
      const i = Math.floor(n(3) * 4);
      if (this.felled?.(x, y)) {
        if (n(7) < 0.7 && this.space(x, y, 16, false) && this.bare(x, y))
          this.put(`stump${i % 3}`, x, y, n(4) * 6);
        return;
      }
      const pines = cloud(x / 260, y / 260, 12) > 0.56;
      if (!this.clear(off, pines ? 20 : 28, pines ? 90 : 76) || !this.bare(x, y)) return;
      if (!this.space(x, y, 26, false)) return;
      const turned = Math.floor(n(4) * 4) * (Math.PI / 2);
      if (pines) {
        this.put(`pine${i}`, x, y, turned);
        return;
      }
      // young ones stand together, one in bloom by itself here and there
      const { green, young, all } = TREES;
      const lone = n(6) < 0.045 ? all - 1 : null;
      const light = cloud(x / 130, y / 130, 15) > 0.6 ? green + Math.floor(n(3) * young) : null;
      this.put(`tree${lone ?? light ?? i}`, x, y, turned);
    });
    this.scatter(32, (x, y, n) => {
      if (n(2) > 0.3) return;
      const off = this.room(x, y);
      if (off < 0 || !this.clear(off, 14, 16) || !this.space(x, y, 16, false)) return;
      const i = Math.floor(n(3) * 6);
      if (n(5) > 0.78) this.put(`rock${i % 3}`, x, y, 0, 1);
      else this.put(`bush${i}`, x, y);
    });
  }
}

/** The forest as it is raced in. */
class Race extends Forest {
  constructor(course: Course, land: Lie) {
    super(course, land);
    this.seats = this.benches();
    this.start();
    this.kerbs();
    this.walls();
    this.stands(this.seats, (k) => (k === 0 ? 46 : 16));
    this.wood();
  }

  /** What stands between the road and the woods: tyres, blocks of wall, crates, barrels, fences. */
  private walls(): void {
    const { course } = this;
    for (const [i, b] of course.bends.entries()) {
      const out = -b.way as 1 | -1;
      if (sharp(b)) {
        this.run(b, out, b.from - 200, b.to + 330, i * 7);
        this.inside(b, i);
        this.boards(b);
      } else this.run(b, out, b.from, b.to + 60, i * 7);
    }
    // the straight past the stands has its wall all the way, the others a crate here and there
    this.run(course.bends[0]!, 1, 80, LEAD - 200, 100);
    for (let s = LEAD + 1000, i = 0; s < course.length - 200; s += 260 + dice(i, 71) * 240, i++) {
      if (course.bends.some((b) => Math.abs(course.gap(b.mid, s)) < (b.to - b.from) / 2 + 380))
        continue;
      const side = dice(i, 72) > 0.5 ? 1 : -1;
      const d = side * (HALF + 36 + dice(i, 73) * 14);
      if (dice(i, 74) < 0.5) {
        this.beside(s, d, 'crate', dice(i, 75));
        this.beside(s + 24, d + side * 3, 'barrel-red');
        this.beside(s + 10, d + side * 25, 'crate', dice(i, 76));
      } else this.fence(s, d, 4);
    }
    // fences last, where there is room left for them
    for (const b of course.bends) {
      if (!sharp(b)) continue;
      this.fence(b.from - 300, b.way * (HALF + 38), 6);
      this.fence(b.to + 90, b.way * (HALF + 40), 5);
    }
  }

  /** Where the grandstands' left ends are along the road, and on which side of it they stand. */
  private benches(): readonly Seats[] {
    const { bends } = this.course;
    // always on the far side of the road from the eye, or one would see only their backs
    const back = bends[3]!.to + 330;
    return [
      ...[280, 510, 760].map((s) => ({ s, side: 1 as const })),
      ...[back, back + 230].map((s) => ({ s, side: -1 as const })),
      { s: bends[5]!.to + 420, side: -1 },
    ];
  }
}
