import { M } from '../engine/materials';
import { LAWN } from '../fx/effects';
import type { Bout } from './bout';
import type { Game } from './game';
import { TORN } from './scrap';
import type { Vehicle } from './vehicle';

/**
 * Whoever goes round in a slide in an arena tears blocks out of the ground: they fly up behind the wheels
 * and stick to the vehicle as all blocks do. So nobody who drives well has nothing to do, however empty it
 * is where they are: the lawn itself is made of what everybody is after. It is for people only, as it is
 * what one does oneself that is to fill the quiet stretches, and never one thing more to watch.
 *
 * It goes by the way: one block for so many blocks of it (`each`), on ice for more, as one slides there
 * all the while; once it has slid for `after` seconds, and as long as it is no slower than `fast`.
 */
const TEARS = { after: 0.2, fast: 150, each: 13, ice: 20 } as const;
/** How one of them flies: with so much of the speed of what tore it out, so fast to the outside of the bend
 * and up, and so much more of each by the dice. It is seen to fly for `shy` seconds before the magnet has it. */
const FLIES = { on: 0.52, out: 70, up: 150, more: 80, shy: 0.2 } as const;
/** Two of three out of a lawn are the earth under it. */
const EARTH = 0.66;

export class Tears {
  /** So far each of them has slid since the last one, in the order of the game's vehicles. */
  private readonly way: number[] = [];

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {}

  /** Whether the ground comes off under a vehicle now. */
  does(v: Vehicle): boolean {
    if (!v.driven || v.slid < TEARS.after || v.speed < TEARS.fast) return false;
    return !v.flying && !v.aloof && !v.wet && !this.bout.roads.none;
  }

  /** `dt` seconds on for one of them. */
  step(v: Vehicle, who: number, dt: number): void {
    if (!this.does(v)) {
      this.way[who] = 0;
      return;
    }
    const { game } = this;
    const each = v.holds < 1 ? TEARS.ice : TEARS.each;
    let way = (this.way[who] ?? 0) + v.speed * dt;
    for (; way >= each; way -= each) this.tears(v, who, game.roll() < 0.5 ? 2 : 3);
    this.way[who] = way;
  }

  /** One block out of the ground under one of its wheels. */
  private tears(v: Vehicle, who: number, foot: number): void {
    const { game } = this;
    const { land } = game.world;
    const f = v.spec.feet[foot]!;
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const x = v.x + c * f.x - s * f.y;
    const y = v.y + s * f.x + c * f.y;
    const top = land.top(x, y);
    const m = LAWN.has(top) && game.roll() < EARTH ? M.dirt : top;
    // to the outside of the bend, as its tail goes that way
    const out = -Math.sign(v.spin) * (FLIES.out + game.roll() * FLIES.more);
    this.bout.scrap.throws(
      [x, y, v.z + 5],
      [v.vx * FLIES.on - s * out, v.vy * FLIES.on + c * out, FLIES.up + game.roll() * FLIES.more],
      m,
      undefined,
      FLIES.shy,
      TORN,
      who,
    );
  }

  *print(): Generator<number> {
    for (const w of this.way) yield w ?? 0;
  }
}
