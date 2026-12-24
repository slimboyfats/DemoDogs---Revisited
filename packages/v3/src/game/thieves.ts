import type { Game } from './game';
import type { Prey, Vehicle } from './vehicle';

/** So many seconds after the last of them it is told how many they were, if they were as many. */
const TELLS = { after: 0.9, least: 12 } as const;

/** What somebody had of late of whoever drives here. */
interface Loot {
  readonly by: Vehicle;
  n: number;
  at: number;
}

/**
 * What one carries stays on, whoever comes near, until somebody runs into one hard or hits one with
 * something (`Bout.rammed`, `Bout.hits`). Here is only who is after whom, and who had what of whoever
 * drives.
 */
export class Thieves {
  /** Whom, or whose planet, each of those that nobody drives is after. */
  private readonly prey: (Prey | null)[] = [];
  private loots: Loot[] = [];

  constructor(private readonly game: Game) {}

  /** One of those that nobody drives makes up its mind to go for somebody, or for what a side has
   * brought home, or for neither. */
  goes(who: number, on: Prey | null): void {
    this.prey[who] = on;
  }

  /** How many others are after that already. */
  after(who: number, on: Prey): number {
    return this.prey.reduce((n, v, k) => n + Number(v === on && k !== who), 0);
  }

  /** So many cubes were taken off one by another, in whatever way: who drives here is told in one
   * go who had theirs. What they take themselves is counted beside their vehicle. */
  takes(by: Vehicle, from: Vehicle, n: number): void {
    const { me, time } = this.game;
    if (n <= 0 || from !== me) return;
    const loot = this.loots.find((l) => l.by === by);
    if (!loot) this.loots.push({ by, n, at: time });
    else [loot.n, loot.at] = [loot.n + n, time];
  }

  /** What there is to say about it. */
  tells(): void {
    const { game } = this;
    this.loots = this.loots.filter(({ by, n, at }) => {
      if (game.time < at + TELLS.after) return true;
      if (n >= TELLS.least) game.news.push({ text: `${game.called(by)} STOLE ${n}`, tone: 'bad' });
      return false;
    });
  }
}
