import { sq } from '../engine/exact';
import { frosts } from '../fx/cod';
import type { Dig } from '../world/ground';
import type { Game } from './game';

/** So many seconds before it is shut a hole is only so big any more; and how much room there has to
 * be about it, for nobody is frozen in. */
const CLOSES = { before: 4, to: 0.6, room: 34 } as const;
/** Every so many steps they are looked at. */
const EACH = 24;

interface Hole {
  dig: Dig;
  /** When it is smaller, and when it is no more. */
  at: number;
  small: boolean;
}

/** The holes in the ice: each is frozen over again after a while, in two goes. */
export class Freezes {
  private readonly all: Hole[] = [];

  constructor(private readonly game: Game) {}

  clear(): void {
    this.all.length = 0;
  }

  /** There is a new one. */
  dug(dig: Dig): void {
    const { time, world } = this.game;
    this.all.push({ dig, at: time + world.freezes - CLOSES.before, small: false });
  }

  step(tick: number): void {
    if (tick % EACH) return;
    const { game, all } = this;
    for (let i = 0; i < all.length; i++) {
      const h = all[i]!;
      if (game.time < h.at || this.used(h.dig)) continue;
      this.shuts(h);
      if (h.small) all.splice(i--, 1);
      h.small = true;
    }
  }

  /** Whether somebody is in it, or about to be. */
  private used({ x, y, r }: Dig): boolean {
    return this.game.vehicles.some((v) => {
      if (v.away || v.up > 40) return false;
      const [dx, dy] = [v.x + v.vx * 0.2 - x, v.y + v.vy * 0.2 - y];
      return sq(dx) + sq(dy) < sq(r + CLOSES.room);
    });
  }

  private shuts(h: Hole): void {
    const { game } = this;
    const { land } = game.world;
    const { x, y, z, r } = h.dig;
    const { to, before } = CLOSES;
    const by = h.small ? null : { ...h.dig, r: r * to, z: z * to };
    h.dig = land.swap(h.dig, by) ?? h.dig;
    h.at = game.time + before;
    // what lies in there comes up with the ice
    for (const p of game.pieces.all)
      if (!p.gone && sq(p.px - x) + sq(p.py - y) < sq(r)) game.ruins.crumble(p);
    game.bout?.scrap.wake(x, y, r + 8);
    frosts(game.fx, x, y, r);
    game.noise('ice', x, y, h.small ? 0.3 : 0.15, 1.7);
  }
}
