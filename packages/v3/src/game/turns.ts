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
/** For so many seconds it stays the turn of one who does not get to it. */
const WAITS = 12;

/** A new one is left to whoever drives for so many seconds, as long as they are no further from it: it
 * was gone by the time they came by. */
const LEFT = { for: 14, near: 1500 } as const;

/** Whether something great at a place, that is there for so many seconds, is still left to somebody who
 * drives. */
export const spares = (game: Game, x: number, y: number, since: number): boolean =>
  since < LEFT.for && game.people.some((v) => v.alive && Math.hypot(v.x - x, v.y - y) < LEFT.near);

/**
 * Whose turn it is at something great that one has all to oneself, a cannon or a ship. Whoever drives
 * may have it whenever it is there. Those whom nobody drives leave it alone for a while after somebody
 * had it, each side of them has about as many turns, and of a side it is that of one of those who had
 * the fewest, by the dice: before that the fastest of them, who likes such things best as well, had
 * two in three.
 */
export class Turns {
  /** Until when each side leaves it alone, how many turns it has had, and how many each vehicle had, in
   * the order of the game's. */
  private readonly until: number[] = [];
  private readonly sides: number[] = [];
  private readonly had: number[] = [];
  /** Whose turn it is of each side, or of all of them if everyone is for themselves, and until when. */
  private readonly next: { readonly who: number; readonly until: number }[] = [];

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
    private readonly rests: Rests,
    /** Whether one of them would go as they are now. */
    private readonly would: (v: Vehicle) => boolean,
  ) {}

  /** How much of what is to be had with it one of those sees in it now: the more the further their side
   * is behind, and nothing if it is not theirs to go for. */
  worth(v: Vehicle): number {
    const { game, bout, sides, until, rests } = this;
    if (game.race.clock < (until[v.team] ?? rests.first) || !this.fits(v, v.team)) return 0;
    if (this.whose(v.team) !== game.vehicles.indexOf(v)) return 0;
    const keen = bout.evens.raids(v);
    if (!bout.teams) return keen;
    const more = (sides[v.team] ?? 0) - (sides[1 - v.team] ?? 0);
    return keen * Math.max(0, Math.min(EVEN.most, 1 - EVEN.by * more));
  }

  /** It is theirs. */
  took(v: Vehicle): void {
    const { game, until, sides, had } = this;
    const { first, driver, others, own } = this.rests;
    const who = game.vehicles.indexOf(v);
    had[who] = (had[who] ?? 0) + 1;
    sides[v.team] = (sides[v.team] ?? 0) + 1;
    this.next.length = 0;
    for (let k = 0; k < game.vehicles.length; k++) {
      const rests = v.driven ? driver : k === v.team ? own : others;
      until[k] = Math.max(until[k] ?? first, game.race.clock + rests);
    }
  }

  private fits(v: Vehicle, side: number): boolean {
    return !v.driven && v.alive && (!this.bout.teams || v.team === side) && this.would(v);
  }

  /** Whose turn it is of those of a side who would go: there is one. */
  private whose(side: number): number {
    const { game, bout, had, next } = this;
    const { vehicles, race } = game;
    const k = bout.teams ? side : 0;
    const is = next[k];
    if (is && race.clock < is.until && this.fits(vehicles[is.who]!, side)) return is.who;
    let least = Infinity;
    let all: number[] = [];
    for (const [i, v] of vehicles.entries()) {
      const n = had[i] ?? 0;
      if (n > least || !this.fits(v, side)) continue;
      if (n < least) [least, all] = [n, []];
      all.push(i);
    }
    const who = all[Math.floor(game.roll() * all.length)]!;
    next[k] = { who, until: race.clock + WAITS };
    return who;
  }

  *print(): Generator<number> {
    yield this.until.reduce((n, t) => n + t, 0);
    yield this.had.reduce((n, t, i) => n + t * (i + 1), 0);
    for (const { who, until } of this.next.filter(Boolean)) yield who + until;
  }
}
