import type { Game } from './game';
import type { Vehicle } from './vehicle';

/** What is counted of cubes: those that come to the vehicle here, go from it, or go home. */
export type Kind = 'got' | 'lost' | 'home';

/** For so many seconds after the last good lot of them a count still stands there. */
const COUNTS = 0.75;
/** What a good lot is: so many of them at once, and such a part of how many it is by now, smoothed over
 * so many seconds. One by one more of them come for a long while: the count at the top tells of those,
 * and what comes next is one of its own. */
const FLOWS = { over: 0.45, least: 5, part: 0.03 } as const;

/** Where cubes come from that were somebody's: off a vehicle, off whoever had them off this one a
 * moment ago, or out of what a side has at home. */
export type From = 'stolen' | 'back' | 'raided';

/** One count: how many it is by now, how many of them were on somebody else (or were one's own
 * before that) or in the planet of the others, and the number of the count itself. */
export interface Sum {
  n: number;
  stolen: number;
  back: number;
  raided: number;
  no: number;
}

/** How fast they come just now, when the last of them did, and until when that is a count. */
interface Flow {
  much: number;
  at: number;
  till: number;
}

const sum = (): Sum => ({ n: 0, stolen: 0, back: 0, raided: 0, no: 0 });
const flow = (): Flow => ({ much: 0, at: -9, till: -9 });

/**
 * Counts up what comes to whoever drives here and what goes, one go after another, so that the
 * picture can say so right beside their vehicle. To be looked at: no rule asks for it.
 */
export class Sums {
  readonly all: Readonly<Record<Kind, Sum>> = { got: sum(), lost: sum(), home: sum() };
  private readonly flows: Readonly<Record<Kind, Flow>> = {
    got: flow(),
    lost: flow(),
    home: flow(),
  };
  /** Who has had how many of those that are being lost. */
  private readonly takers = new Map<Vehicle, number>();

  constructor(private readonly game: Game) {}

  add(kind: Kind, n: number, from: From | null = null): void {
    if (n <= 0) return;
    const [s, f] = [this.all[kind], this.flows[kind]];
    const { time } = this.game;
    f.much = f.much * Math.exp((f.at - time) / FLOWS.over) + n;
    f.at = time;
    const goes = this.on(kind);
    const lot = f.much >= Math.max(FLOWS.least, goes ? s.n * FLOWS.part : 0);
    if (!goes) {
      if (!lot) return;
      s.n = s.stolen = s.back = s.raided = 0;
      s.no++;
      if (kind === 'lost') this.takers.clear();
      // and those that came just before it was one
      n = Math.round(f.much);
    }
    s.n += n;
    if (from) s[from] += n;
    if (lot) f.till = time + COUNTS;
  }

  /** So many of those that were lost just now are somebody's. */
  takes(by: Vehicle, n: number): void {
    if (n > 0) this.takers.set(by, (this.takers.get(by) ?? 0) + n);
  }

  /** Whoever has had most of those. */
  get taker(): Vehicle | null {
    let [who, most]: [Vehicle | null, number] = [null, 0];
    for (const [v, n] of this.takers) if (n > most) [who, most] = [v, n];
    return who;
  }

  /** Whether that one is still counting. */
  on(kind: Kind): boolean {
    return this.game.time <= this.flows[kind].till;
  }

  /** How many it is by now, if it is. */
  now(kind: Kind): number {
    return this.on(kind) ? this.all[kind].n : 0;
  }
}
