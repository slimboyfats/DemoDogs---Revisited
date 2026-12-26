import { M } from '../engine/materials';
import type { Bout } from './bout';
import type { Game } from './game';
import type { Vehicle } from './vehicle';

/**
 * To jump over what somebody has let go at one pays, in an arena: the magnet tears blocks off it as it goes by
 * right under it, and there is a good part of a tank in it as well. So what comes at one is no longer only
 * something that may go wrong. It is for people only: nobody else is to have one thing more to be looked at.
 *
 * It is on its way under one that has jumped once it would be there within `soon` seconds, whatever it is
 * (`Arms.comes`: a missile, a wave, a shell, a ball, somebody's pile or somebody on a rush); and it has gone by as
 * soon as it is not any more and nothing has struck them meanwhile.
 */
const DODGES = { soon: 0.3, tank: 0.35, blocks: 24 } as const;
/** How the blocks fly that come off it: along with whoever jumped, out to all sides, and up. */
const FLIES = { on: 0.9, out: 60, up: 120, more: 90, shy: 0.12 } as const;

export class Dodges {
  /** Since when something has been on its way under each of them, in the order of the game's vehicles. */
  private readonly since: (number | undefined)[] = [];

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {}

  /** A moment on for one of them. */
  step(v: Vehicle, who: number): void {
    if (!v.driven || this.bout.roads.none) return;
    const { game, bout, since } = this;
    const comes = game.arms.comes(v);
    const near = comes !== null && comes.in < DODGES.soon;
    // (whom a blow has thrown up there has not jumped)
    const up = v.flying && v.hops < 2;
    if (near) {
      // down again before it is there: that was no dodge
      since[who] = up ? (since[who] ?? game.time) : undefined;
      return;
    }
    const at = since[who];
    since[who] = undefined;
    if (at !== undefined && bout.hurt(v) < at) this.pays(v, who);
  }

  private pays(v: Vehicle, who: number): void {
    const { game, bout } = this;
    v.boost = Math.min(1, v.boost + DODGES.tank);
    const z = game.world.surface(v.x, v.y) + 14;
    for (let i = 0; i < DODGES.blocks; i++) {
      const [a, out] = [game.roll() * Math.PI * 2, FLIES.out * (0.4 + game.roll())];
      const [c, s] = [Math.cos(a), Math.sin(a)];
      bout.scrap.throws(
        [v.x + c * 14, v.y + s * 14, z],
        [v.vx * FLIES.on + c * out, v.vy * FLIES.on + s * out, FLIES.up + game.roll() * FLIES.more],
        i % 3 ? M.gold : M.white,
        undefined,
        FLIES.shy,
        -1,
        who,
      );
    }
    game.noise('dodge', v.x, v.y, v === game.me ? 1 : 0.4);
  }

  *print(): Generator<number> {
    for (const at of this.since) yield at ?? 0;
  }
}
