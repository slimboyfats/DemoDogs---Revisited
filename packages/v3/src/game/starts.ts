import type { Game } from './game';
import type { Vehicle } from './vehicle';

/** Seconds of the race's clock before the lights are green, and after it, in which BOOST has to be
 * pressed: more of either is easier. (Online what hands do counts a quarter of a second late, so whoever
 * presses it right on time there is after it.) Then one flies along for `flies` seconds with nothing out
 * of the tank, has such a part of its best speed at once (`fast`), and rears up so hard. And one in so
 * many of those nobody drives does it too, so that one sees that there is something to it. */
export const STARTS = {
  before: 0.5,
  after: 0.36,
  flies: 1.1,
  fast: 0.6,
  rears: 2.4,
  others: 0.3,
} as const;

/**
 * There is something to do while the lights count: BOOST pressed right as they turn green has a vehicle
 * shoot off. Held down from long before it is a start like any other, and so is none at all: there is
 * nothing to lose by it.
 */
export class Starts {
  /** Who holds it down, who pressed it in time, and who is off that way. */
  private readonly holds = new Set<Vehicle>();
  private readonly ready = new Set<Vehicle>();
  private readonly off = new Set<Vehicle>();

  constructor(private readonly game: Game) {}

  /** The lights begin to count. */
  begins(): void {
    for (const s of [this.holds, this.ready, this.off]) s.clear();
  }

  /** Whether one has shot off in this round, or is about to. */
  has(v: Vehicle): boolean {
    return this.off.has(v) || this.ready.has(v);
  }

  /** The lights are green: some of those nobody drives. */
  go(): void {
    for (const v of this.game.vehicles)
      if (!v.driven && this.game.roll() < STARTS.others) this.shoots(v);
  }

  /** What whoever drives one does with the button for boost, once a step until it no longer matters. */
  hears(v: Vehicle, boost: boolean): void {
    const { clock } = this.game.race;
    if (clock > STARTS.after || this.off.has(v)) return;
    if (!boost) {
      this.holds.delete(v);
      this.ready.delete(v);
      return;
    }
    if (!this.holds.has(v) && clock > -STARTS.before) this.ready.add(v);
    this.holds.add(v);
    if (clock >= 0 && this.ready.has(v)) this.shoots(v);
  }

  private shoots(v: Vehicle): void {
    const { game } = this;
    this.off.add(v);
    if (!v.alive) return;
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const more = Math.max(0, v.spec.top * STARTS.fast - v.vx * c - v.vy * s);
    v.vx += c * more;
    v.vy += s * more;
    v.surge = Math.max(v.surge, STARTS.flies);
    v.toss(0, -STARTS.rears, 0);
    const { x, y, z } = v;
    game.fx.ring(x - c * 20, y - s * 20, z + 6, 120, 0.7);
    game.noise('rocket', x, y, v === game.me ? 1 : 0.6);
    if (v === game.me) game.news.push({ text: 'ROCKET START!', big: true, tone: 'good' });
  }
}
