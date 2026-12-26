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
/** They fly off in a ring about whoever jumped, so fast out and up, begin so far beyond all that is on them and
 * are bigger than most (`SIZES` in scrap.ts); for `shy` seconds one sees them all about, then they snap to the
 * magnet all at once. */
const RING = { from: 24, out: 300, up: 95, shy: 0.24, big: 13 } as const;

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
    const floor = game.world.surface(v.x, v.y);
    const from = RING.from + (v.load?.reach ?? 0);
    const first = game.roll() * Math.PI * 2;
    for (let i = 0; i < DODGES.blocks; i++) {
      const a = first + (i / DODGES.blocks) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      bout.scrap.throws(
        [v.x + c * from, v.y + s * from, Math.max(floor + 12, v.z - 6)],
        [v.vx + c * RING.out, v.vy + s * RING.out, RING.up],
        i % 3 ? M.gold : M.goldLight,
        ((RING.big + (i % 3)) << 4) | (i & 3),
        RING.shy,
        -1,
        who,
      );
    }
    game.fx.ring(v.x, v.y, floor, 150, 0.8, true);
    game.noise('dodge', v.x, v.y, v === game.me ? 1 : 0.4);
  }

  *print(): Generator<number> {
    for (const at of this.since) yield at ?? 0;
  }
}
