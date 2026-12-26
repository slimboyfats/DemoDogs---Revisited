import { pow, sq } from '../engine/exact';
import type { Spot } from './yard';

/**
 * An arena that is still being built is not hidden behind a curtain: one stands on its lawn, and it
 * comes up out of the ground all round, each thing as soon as a builder has made it, those near by
 * before those far off. On the way up a thing is of big blocks, and they get smaller until it is itself.
 * Which of them is where on its way is worked out here; the scene draws them, and stands each up for
 * good as it gets there.
 */

/** How fast the wave of them goes out from where one stands, in blocks a second; and by how much two
 * that stand side by side are apart at the most, in seconds. */
const WAVE = { fast: 3400, apart: 0.16 } as const;
/** How long one takes to come up: so many seconds, and more for each block it is high. */
const TAKES = { least: 0.34, each: 1 / 330, most: 0.95 } as const;
/** So many blocks it gets higher than it is to be, about, before it sits down. */
const OVER = 3;
/** Of blocks how big it is until so much of the way up is done, the first of them first. */
const BLOCKS = [
  { size: 8, until: 0.3 },
  { size: 4, until: 0.48 },
  { size: 2, until: 0.66 },
] as const;

/** Something that is to stand there once it is made. `seen`: it is only to be looked at. */
export interface Late {
  readonly spot: Spot;
  readonly seen: boolean;
}

/** One that is on its way up. */
interface Up<T> extends Late {
  readonly what: T;
  /** When it sets off, how long it takes, how far down it begins, and how it swings over. */
  readonly from: number;
  readonly takes: number;
  readonly deep: number;
  readonly swing: number;
}

/** How far it is still down, 1 at first and 0 at the end, and a little less than nothing before that:
 * `swing` says how much. */
export function down(k: number, swing: number): number {
  const back = 1 - Math.max(0, Math.min(1, k));
  return back * back * ((swing + 1) * back - swing);
}

/** How much one swings that has so far to come, for `OVER` to be how high that gets it. */
function swings(deep: number): number {
  let s = 1;
  for (let i = 0; i < 5; i++) s = pow((27 * OVER * sq(s + 1)) / (4 * deep), 1 / 3);
  return Math.min(1.7, s);
}

/** A number of its own for a place, 0 to 1. */
const own = (x: number, y: number): number => (((x * 0.137 + y * 0.311) % 1) + 1) % 1;

/** The clock it goes by may be set back at any moment, or have gone on while nobody looked: more than
 * this from one picture to the next is no time that has passed, in seconds. */
const LONG = 0.25;

export class Rising<T> {
  /** What is still to be made, by its name. */
  private readonly late = new Map<string, Late[]>();
  private ups: Up<T>[] = [];
  /** Seconds since the first of it, and what the clock said last. */
  private time = 0;
  private last = 0;

  /** Where one stands: from there the wave goes out. */
  constructor(
    private readonly x: number,
    private readonly y: number,
  ) {}

  /** Whether nothing is to come any more. */
  get over(): boolean {
    return this.late.size === 0 && this.ups.length === 0;
  }

  /** Whether any of what one can touch is still to come, or on its way. */
  get busy(): boolean {
    for (const l of this.late.values()) if (l.some((o) => !o.seen)) return true;
    return this.ups.some((o) => !o.seen);
  }

  /** Whether one is still to come, or on its way. */
  holds(spot: Spot): boolean {
    return (
      this.ups.some((o) => o.spot === spot) ||
      (this.late.get(spot.name)?.some((o) => o.spot === spot) ?? false)
    );
  }

  /** One that nobody has made yet. */
  waits(spot: Spot, seen: boolean): void {
    const l = this.late.get(spot.name);
    if (l) l.push({ spot, seen });
    else this.late.set(spot.name, [{ spot, seen }]);
  }

  /** All that is on its way is there at one go. */
  ends(lands: (o: Up<T>) => void): void {
    for (const o of this.ups) lands(o);
    this.ups.length = 0;
  }

  /** What one can touch is stood up in another way: none of that is to come from here. */
  yields(): void {
    this.ups = this.ups.filter((o) => o.seen);
    for (const [name, l] of this.late) {
      const rest = l.filter((o) => o.seen);
      if (rest.length) this.late.set(name, rest);
      else this.late.delete(name);
    }
  }

  /** Those of a name are made: `makes` says what each of them is, and how high. They set off one after
   * another, the nearest first. */
  made(name: string, makes: (late: Late) => { what: T; high: number }): void {
    const l = this.late.get(name);
    if (!l) return;
    this.late.delete(name);
    const far = ({ spot }: Late): number => Math.hypot(spot.x - this.x, spot.y - this.y);
    const least = Math.min(...l.map(far));
    for (const o of l) {
      const { x, y, z } = o.spot;
      const { what, high } = makes(o);
      const deep = Math.max(high, high + z);
      this.ups.push({
        ...o,
        what,
        from: this.time + (far(o) - least) / WAVE.fast + own(x, y) * WAVE.apart,
        takes: Math.min(TAKES.most, TAKES.least + deep * TAKES.each),
        deep,
        swing: swings(deep),
      });
    }
  }

  /** Where each of them is by the clock: `draws` is told how far down it is, and of blocks how big it is,
   * 0 for its own; `lands` of each that is there. */
  at(
    t: number,
    draws: (o: T, down: number, size: number) => void,
    lands: (o: Up<T>) => void,
  ): void {
    const { ups } = this;
    const dt = t - this.last;
    this.last = t;
    if (dt > 0) this.time += Math.min(LONG, dt);
    let k = 0;
    for (const o of ups) {
      const on = (this.time - o.from) / o.takes;
      if (on >= 1) {
        lands(o);
        continue;
      }
      ups[k++] = o;
      if (on <= 0) continue;
      const size = BLOCKS.find(({ until }) => on < until)?.size ?? 0;
      draws(o.what, down(on, o.swing) * o.deep, size);
    }
    ups.length = k;
  }
}
