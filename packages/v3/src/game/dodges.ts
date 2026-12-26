import { M } from '../engine/materials';
import type { Bout } from './bout';
import type { Game } from './game';
import { rams } from './rams';
import type { Vehicle } from './vehicle';

/**
 * To jump over what comes at one pays, in an arena: the magnet tears blocks off it as it goes by right under
 * it, and there is a good part of a tank in it as well. So what comes at one is no longer only something that
 * may go wrong. It is for people only: nobody else is to have one thing more to be looked at.
 *
 * It is on its way under one that has jumped once it would be there within `soon` seconds, whatever somebody
 * has let go (`Arms.comes`: a missile, a wave, a shell, a ball, somebody's pile or somebody on a rush), or
 * whoever drives right at them; and it has gone by as soon as it is not any more and nothing has struck them
 * meanwhile. It is what the dog at the wheel barks at (ears.ts), so one bark means one thing: jump, it pays.
 */
const DODGES = { soon: 0.3, tank: 0.35, blocks: 24 } as const;
/** Whoever holds BOOST as they jump has a road of their own under them at once (roads.ts). That is a jump as
 * well, but not for somebody who has been up on it for longer than this before, where one falls as on earth. */
const RIDES = 1;
/** Of somebody who drives right at one it counts only if they went by right under them: no further off than the
 * two are long, and they are so high over them that nothing could have touched. And no more often than once in
 * so many seconds, or two could drive to and fro for it. */
const UNDER = { high: 22, every: 3 } as const;
/** They fly off in a ring about whoever jumped, so fast out and up, begin so far beyond all that is on them and
 * are bigger than most (`SIZES` in scrap.ts); for `shy` seconds one sees them all about, then they snap to the
 * magnet all at once. */
const RING = { from: 24, out: 300, up: 95, shy: 0.24, big: 13 } as const;

export class Dodges {
  /** Since when something has been on its way under each of them, in the order of the game's vehicles; and who
   * that is, if it is somebody. */
  private readonly since: (number | undefined)[] = [];
  private readonly under: (Vehicle | null)[] = [];
  /** Since when each of them has been up there, if they jumped; and when somebody last went by under them. */
  private readonly rose: (number | undefined)[] = [];
  private readonly last: number[] = [];

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {}

  /** A moment on for one of them. */
  step(v: Vehicle, who: number): void {
    if (!v.driven || !this.game.rewards) return;
    const { game, bout, since, under, rose } = this;
    // (whom a blow has thrown up there has not jumped)
    const rises = v.aloof && v.hops < 2 ? (rose[who] ?? game.time) : undefined;
    rose[who] = rises;
    const rides = RIDES * game.world.air.slow;
    const up = rises !== undefined && (v.flying || game.time - rises < rides);
    const comes = game.arms.comes(v);
    const shot = comes !== null && comes.in < DODGES.soon;
    const foe = shot ? null : this.rams(v);
    if (shot || foe) {
      // down again before it is there: that was no dodge
      since[who] = up ? (since[who] ?? game.time) : undefined;
      under[who] = foe;
      return;
    }
    const at = since[who];
    since[who] = undefined;
    if (at === undefined || bout.hurt(v) >= at) return;
    const o = under[who];
    if (o) {
      const far = Math.hypot(o.x - v.x, o.y - v.y);
      const by = far < o.spec.hull.long + v.spec.hull.long && v.z - o.z > UNDER.high;
      // (one that was smashed from up there has not gone by)
      if (!by || !o.alive || game.time < (this.last[who] ?? -UNDER.every) + UNDER.every) return;
      this.last[who] = game.time;
    }
    this.pays(v, who);
  }

  /** Whoever drives right at one and is as good as there. */
  private rams(v: Vehicle): Vehicle | null {
    const { game, bout } = this;
    for (const o of game.vehicles)
      if (o.alive && !o.away && bout.foes(v, o) && (rams(o, v) ?? 1) < DODGES.soon) return o;
    return null;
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
    for (const at of [...this.since, ...this.rose, ...this.last]) yield at ?? 0;
    for (const o of this.under) yield o ? this.game.who(o) : -1;
  }
}
