import type { Bout } from './bout';
import type { Game } from './game';
import type { Controls, Vehicle } from './vehicle';

/** How many seconds it takes them to see it come, or some more; and how often they do not at all: less
 * so if they know that it is after them. */
const SEES = { late: 0.12, more: 0.6, blind: 0.4, knows: 0.4 } as const;
/** With how much in the tank one goes right at it, and how often if it is not bound for its home. */
const DARES = { tank: 0.35, other: 0.3 } as const;

/** How one that nobody drives gets out of the way of something great that rolls at it: some time after
 * it could have seen it, if it does; or it goes flat out at it, to send it back. */
export class Shuns {
  /** From when on it has seen the one that comes at it now, and whether it dares. */
  private from = 0;
  private dares = false;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {}

  hands(v: Vehicle, c: Controls): void {
    const { game, bout } = this;
    const { wonder } = bout;
    if (!wonder || wonder.bound === null) {
      this.from = 0;
      return;
    }
    const to = wonder.dodges(v, this.dares && v.boost > 0.05);
    if (!to) return;
    if (!this.from) {
      const { late, more, blind, knows } = SEES;
      const k = to.knows ? knows : 1;
      this.from = game.time + (game.roll() < blind * k ? 99 : late + game.roll() * more * k);
      const home = wonder.bound === v.team && bout.teams;
      this.dares = v.boost > DARES.tank && (home || game.roll() < DARES.other);
    }
    if (game.time < this.from) return;
    [c.want, c.gas, c.brake] = [to.a, 1, false];
    c.boost = v.boost > 0.02;
  }
}
