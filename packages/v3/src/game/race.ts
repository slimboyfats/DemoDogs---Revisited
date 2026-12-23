import type { Course, Place } from '../world/course';
import type { Make } from './garage';

/** Seconds the lights take: red, red, red, and then they are green. */
export const COUNT = 3.4;
/** How far from the line the first of the grid stands, how far behind it the next, and how much more
 * room there is before the last, who is looked at before a race that nobody else drives in. */
const GRID = { first: 52, next: 50, side: 30, last: 40 } as const;
/** Where those stand who set out on a mission together, about whoever leads them, and how many
 * seconds they wait: there are no lights. */
const TROOP = { behind: 62, side: 34, waits: 1.3 } as const;
/** The furthest one may come along the lap in a moment (a short cut comes out so much further on),
 * and how far off the road one may be: more, and it is on another piece of road, or lost. */
const LEAP = 700;
const FAR = 430;

/** One of those in a race: how far it has come, and where that puts it. */
export interface Entry {
  readonly make: Make;
  /** How far it is from the line where it all began, in blocks: below 0 on the grid. */
  run: number;
  /** Where along the lap it was last seen, and how far to the left of the road's middle. */
  s: number;
  d: number;
  place: number;
  /** Seconds it took, once it has crossed the line for the last time. */
  time: number | null;
  /** Seconds it has been nowhere near the road, and seconds it has gone the wrong way. */
  lost: number;
  wrong: number;
  /** How many it has blown up. */
  wrecks: number;
}

export type Crossed = 'lap' | 'finish' | null;

/** Who is where in a race of so many laps, from the lights to the flag. It knows no vehicles. */
export class Race {
  readonly entries: readonly Entry[];
  /** Seconds since the lights went green; below 0 while they count down. */
  clock = -COUNT;

  constructor(
    private readonly course: Course,
    readonly laps: number,
    makes: readonly Make[],
    /** Nobody races: where along the road they set out. */
    private readonly from?: number,
    /** How many of them people drive. */
    people = 1,
  ) {
    if (from !== undefined) this.clock = -TROOP.waits;
    this.entries = makes.map((make, i) => {
      const last = i === makes.length - 1;
      const wide = from === undefined ? GRID.side : last ? 0 : TROOP.side;
      const run =
        from === undefined
          ? -GRID.first - i * GRID.next - (last && people === 1 ? GRID.last : 0)
          : from - (last ? 0 : TROOP.behind + i * 12);
      const d = i % 2 ? -wide : wide;
      return {
        make,
        run,
        s: course.wrap(run),
        d,
        place: i + 1,
        time: null,
        lost: 0,
        wrong: 0,
        wrecks: 0,
      };
    });
  }

  get running(): boolean {
    return this.clock >= 0;
  }

  /** How many lamps are lit: 1 to 3 red ones, and after that green. */
  get lamps(): number {
    if (this.from !== undefined) return 0;
    return Math.min(3, Math.max(0, Math.floor((this.clock + COUNT) / 0.8)));
  }

  /** Which lap one is on, from 1. */
  lap(e: Entry): number {
    return Math.min(this.laps, Math.max(1, Math.floor(e.run / this.course.length) + 1));
  }

  /** Look where one is now (null: nowhere near the road), `way` being which way it goes. Tells when
   * it crossed the line. */
  follow(e: Entry, p: Place | null, way: number, dt: number): Crossed {
    const on = p && this.course.gap(e.s, p.s);
    if (!p || on === null || Math.abs(on) > LEAP) {
      e.lost += dt;
      return null;
    }
    e.lost = Math.abs(p.d) > FAR ? e.lost + dt : 0;
    e.wrong = way < -0.3 ? e.wrong + dt : 0;
    const before = Math.floor(e.run / this.course.length);
    e.run += on;
    e.s = p.s;
    e.d = p.d;
    const now = Math.floor(e.run / this.course.length);
    if (now <= before || now < 1 || e.time !== null) return null;
    if (now < this.laps) return 'lap';
    e.time = this.clock;
    return 'finish';
  }

  /** Put everyone in their place: those who are home by their time, the rest by how far they are. */
  rank(): readonly Entry[] {
    const order = [...this.entries].sort((a, b) =>
      a.time !== null || b.time !== null
        ? (a.time ?? Infinity) - (b.time ?? Infinity)
        : b.run - a.run,
    );
    order.forEach((e, i) => (e.place = i + 1));
    return order;
  }
}
