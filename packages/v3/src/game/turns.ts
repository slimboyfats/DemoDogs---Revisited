import type { Bout } from './bout';
import type { Game } from './game';
import type { Vehicle } from './vehicle';

/** For how many seconds those whom nobody drives leave something great alone: at first, after somebody
 * had it who drives, after one of another side did, and after one of their own. */
export interface Rests {
  readonly first: number;
  readonly driver: number;
  readonly others: number;
  readonly own: number;
}

/** So much less it is worth to a side for each turn it had more than the other, and at the most so many
 * times as much for one it had less: without that it went to whoever was the keener on it, and whoever
 * drives well won half as often. */
const EVEN = { by: 0.45, most: 1.35 } as const;

/**
 * Whose turn it is at something great that one has all to oneself, a cannon or a ship. Whoever drives
 * may have it whenever it is there. Those whom nobody drives leave it alone for a while after somebody
 * had it, each side of them has about as many turns, and of a side whoever had the fewest is next: the
 * fastest of them had it three times as often as any other before that.
 */
export class Turns {
  /** Until when each side leaves it alone, how many turns it has had, and how many each vehicle had, in
   * the order of the game's. */
  private readonly until: number[] = [];
  private readonly sides: number[] = [];
  private readonly had: number[] = [];

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
    private readonly rests: Rests,
  ) {}

  /** How much of what is to be had with it one of those sees in it now: nothing if it is not theirs to
   * go for. */
  worth(v: Vehicle): number {
    const { game, bout, sides, had } = this;
    if (game.race.clock < (this.until[v.team] ?? this.rests.first)) return 0;
    const own = had[game.vehicles.indexOf(v)] ?? 0;
    for (const [i, o] of game.vehicles.entries()) {
      if (o === v || o.driven || !o.alive || (bout.teams && o.team !== v.team)) continue;
      if ((had[i] ?? 0) < own) return 0;
    }
    if (!bout.teams) return 1;
    const more = (sides[v.team] ?? 0) - (sides[1 - v.team] ?? 0);
    return Math.max(0, Math.min(EVEN.most, 1 - EVEN.by * more));
  }

  /** It is theirs. */
  took(v: Vehicle): void {
    const { game, until, sides, had } = this;
    const { first, driver, others, own } = this.rests;
    const who = game.vehicles.indexOf(v);
    had[who] = (had[who] ?? 0) + 1;
    sides[v.team] = (sides[v.team] ?? 0) + 1;
    for (let k = 0; k < game.vehicles.length; k++) {
      const rests = v.driven ? driver : k === v.team ? own : others;
      until[k] = Math.max(until[k] ?? first, game.race.clock + rests);
    }
  }

  *print(): Generator<number> {
    yield this.until.reduce((n, t) => n + t, 0);
    yield this.had.reduce((n, t, i) => n + t * (i + 1), 0);
  }
}
