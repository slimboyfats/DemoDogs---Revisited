import type { Prey, Vehicle } from './vehicle';

/** Whoever somebody has just run into, or hit, is hardly worth going for to the others, and again as
 * much as anybody so many seconds later. With one after another whoever drives was sent flying
 * about for a quarter of a round. */
const RESTS = { least: 0.15, lasts: 6 } as const;

/**
 * What one carries stays on, whoever comes near, until somebody runs into one hard or hits one with
 * something (`Bout.rammed`, `Bout.hits`). Here is who of those that nobody drives is after whom.
 */
export class Thieves {
  /** Whom, or whose planet, each of them is after. */
  private readonly prey: (Prey | null)[] = [];
  /** When somebody last ran into each, or hit it. */
  private readonly met = new WeakMap<Vehicle, number>();

  /** One of them makes up its mind to go for somebody, or for what a side has brought home, or for
   * neither. */
  goes(who: number, on: Prey | null): void {
    this.prey[who] = on;
  }

  /** Somebody has run into that one, or hit it. */
  meets(v: Vehicle, time: number): void {
    this.met.set(v, time);
  }

  /** How much of what it is worth otherwise one goes for that one. */
  worth(v: Vehicle, time: number): number {
    const since = time - (this.met.get(v) ?? -Infinity);
    return Math.max(RESTS.least, Math.min(1, since / RESTS.lasts));
  }

  /** How many others are after that already. */
  after(who: number, on: Prey): number {
    return this.prey.reduce((n, v, k) => n + Number(v === on && k !== who), 0);
  }
}
