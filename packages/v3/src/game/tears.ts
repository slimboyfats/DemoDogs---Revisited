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
/** Whoever holds it for so long strikes gold, as many blocks of that at once, and with every so many seconds
 * more they do it again, a bell higher each time. Those are bigger (`SIZES` in scrap.ts) and fly up higher, in a
 * fan about the tail, and one sees them for longer. */
const GOLD = { first: 0.75, every: 1, blocks: 12 } as const;
const BURSTS = { on: 0.7, out: 130, up: 200, shy: 0.36, big: 12, bells: 0.3 } as const;

export class Tears {
  /** So far each of them has slid since the last one, in the order of the game's vehicles; and how often they
   * have struck gold in this slide. */
  private readonly way: number[] = [];
  private readonly struck: number[] = [];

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
      this.way[who] = this.struck[who] = 0;
      return;
    }
    const { game } = this;
    const each = v.holds < 1 ? TEARS.ice : TEARS.each;
    let way = (this.way[who] ?? 0) + v.speed * dt;
    for (; way >= each; way -= each) this.tears(v, who, game.roll() < 0.5 ? 2 : 3);
    this.way[who] = way;
    const deep = v.slid < GOLD.first ? 0 : 1 + Math.floor((v.slid - GOLD.first) / GOLD.every);
    if (deep > (this.struck[who] ?? 0)) this.strikes(v, who, deep);
    this.struck[who] = deep;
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

  /** All of the gold at once, out of the ground under its tail. */
  private strikes(v: Vehicle, who: number, deep: number): void {
    const { game } = this;
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const back = v.spec.feet[2]!.x;
    const [x, y] = [v.x + c * back, v.y + s * back];
    for (let i = 0; i < GOLD.blocks; i++) {
      const a = v.a + Math.PI * (0.5 + (i + game.roll()) / GOLD.blocks);
      const out = BURSTS.out * (0.6 + game.roll() * 0.4);
      this.bout.scrap.throws(
        [x, y, v.z + 6],
        [
          v.vx * BURSTS.on + Math.cos(a) * out,
          v.vy * BURSTS.on + Math.sin(a) * out,
          BURSTS.up * (0.75 + game.roll() * 0.25),
        ],
        i % 3 ? M.gold : M.goldLight,
        ((BURSTS.big + (i % 3)) << 4) | (i & 3),
        BURSTS.shy,
        TORN,
        who,
      );
    }
    game.noise('can', x, y, v === game.me ? 1 : 0.4, Math.min(1, deep * BURSTS.bells));
  }

  *print(): Generator<number> {
    for (const [i, w] of this.way.entries()) yield (w ?? 0) + (this.struck[i] ?? 0) * 100;
  }
}
