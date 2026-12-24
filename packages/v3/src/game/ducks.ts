import type { Game } from './game';
import type { Controls, Vehicle } from './vehicle';

/** How many of what is let go at them those that nobody drives see come at all, a part of 1; and how
 * soon it is there as they jump: so many seconds, or up to `more`, where it pulls as hard as on earth.
 * That is too late now and then. */
const DUCKS = { sees: 0.36, at: 0.16, more: 0.42 } as const;
/** As soon as that something is worth a look; and so many seconds after a jump it is over. */
const SOON = 1.5;

/** How one that nobody drives gets out of the way of a missile, or of a wave that comes over the
 * ground: it jumps, if it has seen it. */
export class Ducks {
  /** When it is to jump, by how soon the one that comes now is there; below 0: it has not seen that. */
  private at: number | null = null;

  constructor(private readonly game: Game) {}

  reset(): void {
    this.at = null;
  }

  hands(v: Vehicle, c: Controls): void {
    const { game } = this;
    const comes = game.arms.comes(v);
    if (!comes || comes.in > SOON) {
      this.at = null;
      return;
    }
    const { slow } = game.world.air;
    this.at ??= game.roll() < DUCKS.sees ? (DUCKS.at + game.roll() * DUCKS.more) * slow : -1;
    // up there already it would do something else
    if (comes.in > this.at || v.flying) return;
    c.jump = true;
    // once is enough
    this.at = -1;
  }
}
