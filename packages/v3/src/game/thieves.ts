import type { Prey, Vehicle } from './vehicle';

/** Where somebody is going. */
interface Place {
  readonly x: number;
  readonly y: number;
}
/** Two that go to places so near to one another are after the same thing. */
const SAME = 40;

/** Whoever somebody has just run into, or hit, is hardly worth going for to the others, and again as
 * much as anybody so many seconds later; whoever drives, and has everybody against them, after some
 * more (`alone`). With one after another they were sent flying about for a quarter of a round. */
const RESTS = { least: 0.15, lasts: 6, alone: 9 } as const;

/**
 * What one carries stays on, whoever comes near, until somebody runs into one hard or hits one with
 * something (`Bout.rammed`, `Bout.hits`). Here is who of those that nobody drives is after whom.
 */
export class Thieves {
  /** Whom, or whose planet, each of them is after. */
  private readonly prey: (Prey | null)[] = [];
  /** And the place each of them goes to, if it is not somebody. */
  private readonly places: (Place | null)[] = [];
  /** When somebody last ran into each, or hit it. */
  private readonly met = new WeakMap<Vehicle, number>();

  /** One of them makes up its mind to go for somebody, or for what a side has brought home, or for
   * neither: then it goes to some place, or nowhere. */
  goes(who: number, on: Prey | null, to: Place | null = null): void {
    this.prey[who] = on;
    this.places[who] = to;
  }

  /** Somebody has run into that one, or hit it. */
  meets(v: Vehicle, time: number): void {
    this.met.set(v, time);
  }

  /** How much of what it is worth otherwise one goes for that one, where each is for themselves or in
   * teams. */
  worth(v: Vehicle, time: number, teams = true): number {
    const since = time - (this.met.get(v) ?? -Infinity);
    const lasts = v.driven && !teams ? RESTS.alone : RESTS.lasts;
    return Math.max(RESTS.least, Math.min(1, since / lasts));
  }

  /** Whom one of them is after, if it is after anybody. */
  of(who: number): Prey | null {
    return this.prey[who] ?? null;
  }

  /** Whether another one that `counts` is on its way to that place already. */
  taken(who: number, x: number, y: number, counts: (k: number) => boolean): boolean {
    return this.places.some(
      (p, k) => p !== null && k !== who && Math.hypot(p.x - x, p.y - y) < SAME && counts(k),
    );
  }

  /** Whether that one is on its way to that place. */
  heads(who: number, x: number, y: number): boolean {
    const p = this.places[who];
    return Boolean(p) && Math.hypot(p!.x - x, p!.y - y) < SAME;
  }

  /** How many others are after that already. */
  after(who: number, on: Prey): number {
    return this.prey.reduce((n, v, k) => n + Number(v === on && k !== who), 0);
  }
}
