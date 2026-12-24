import type { Prey } from './vehicle';

/**
 * What one carries stays on, whoever comes near, until somebody runs into one hard or hits one with
 * something (`Bout.rammed`, `Bout.hits`). Here is who of those that nobody drives is after whom.
 */
export class Thieves {
  /** Whom, or whose planet, each of them is after. */
  private readonly prey: (Prey | null)[] = [];

  /** One of them makes up its mind to go for somebody, or for what a side has brought home, or for
   * neither. */
  goes(who: number, on: Prey | null): void {
    this.prey[who] = on;
  }

  /** How many others are after that already. */
  after(who: number, on: Prey): number {
    return this.prey.reduce((n, v, k) => n + Number(v === on && k !== who), 0);
  }
}
