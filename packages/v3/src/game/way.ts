import { turn } from '../world/course';
import type { Solid } from '../world/solid';
import type { Game } from './game';
import { idle, type Controls, type Vehicle } from './vehicle';

/** How far ahead one looks who goes across country, in blocks and in seconds of its speed. */
const LOOKS = { far: 70, on: 0.45 } as const;
/** The ways it can choose between, off the one it would like to go. */
const TURNS = [0, 0.32, -0.32, 0.65, -0.65, 1.05, -1.05, 1.55, -1.55, 2.2, -2.2] as const;
/** How often it looks again, in seconds. */
const EVERY = 0.12;
/** What has this much room round a post is past it. */
const ROOM = 8;

/** How much something that stands there is in the way of a vehicle, 0 to 1. */
export type Bars = (s: Solid, v: Vehicle) => number;
const wholly: Bars = () => 1;

/** How much of the way that way is free, 0 to 1, `long` blocks of it, for something so wide. */
export function free(
  game: Game,
  v: Vehicle,
  a: number,
  long: number,
  wide: number,
  bars = wholly,
): number {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const z = v.z + 12;
  let least = 1;
  game.world.near(v.x + (c * long) / 2, v.y + (s * long) / 2, long / 2 + wide, (o) => {
    if (o.model.kind.hold !== 'fixed') return;
    const much = bars(o, v);
    if (!much) return;
    for (const side of [-wide, 0, wide]) {
      const [x, y] = [v.x - s * side, v.y + c * side];
      const h = o.way(x, y, z, x + c * long, y + s * long, z);
      if (h) least = Math.min(least, 1 - (1 - h.t) * much);
    }
  });
  // nor through those that do not give way
  for (const o of game.vehicles) {
    if (o === v || !o.alive || o.spec.mass < 10) continue;
    const [dx, dy] = [o.x - v.x, o.y - v.y];
    const along = dx * c + dy * s;
    if (along < 0 || along > long + o.spec.hull.long) continue;
    if (Math.abs(dy * c - dx * s) < wide + o.spec.hull.wide + ROOM)
      least = Math.min(least, Math.max(0, along - o.spec.hull.long) / long);
  }
  return least;
}

/**
 * Finds its way across country for somebody: to a place, round whatever stands in between, and
 * back out of what it ran into all the same.
 */
export class Way {
  private off = 0;
  private next = 0;
  private stuck = 0;
  private back = 0;

  constructor(
    private readonly game: Game,
    private readonly bars: Bars = wholly,
  ) {}

  reset(): void {
    this.off = this.stuck = this.back = 0;
  }

  /** Whether it has not got on for a while with its foot down. */
  get held(): boolean {
    return this.stuck > 0.45;
  }

  /** The controls that take one towards a place at up to so many blocks a second. */
  go(v: Vehicle, x: number, y: number, fast: number, dt: number): Controls {
    const c = idle();
    const want = Math.atan2(y - v.y, x - v.x);
    if (this.game.time >= this.next) {
      this.next = this.game.time + EVERY;
      this.off = this.look(v, want, Math.hypot(x - v.x, y - v.y));
    }
    c.want = want + this.off;
    const most = fast * (Math.abs(turn(v.a, c.want)) > 1.2 ? 0.55 : 1);
    c.gas = v.ahead < most ? 1 : 0;
    c.brake = v.ahead > most * 1.25 + 25;
    this.stuck = c.gas && v.speed < 16 ? this.stuck + dt : Math.max(0, this.stuck - dt * 2);
    if (this.stuck > 1) {
      this.stuck = 0;
      this.back = 0.8;
      this.off = -this.off || 0.65;
    }
    if (this.back > 0) {
      this.back -= dt;
      this.next = this.game.time + 0.4;
      c.brake = true;
      c.gas = 0;
    }
    return c;
  }

  /** Which way of them all has the least in it, the one it is on already having a little for it. */
  private look(v: Vehicle, want: number, far: number): number {
    const long = Math.min(far, LOOKS.far + Math.max(0, v.ahead) * LOOKS.on);
    const wide = v.spec.hull.wide + 4;
    let [best, least] = [0, Infinity];
    for (const off of TURNS) {
      const clear = free(this.game, v, want + off, long, wide, this.bars);
      if (!off && clear >= 1) return 0;
      const cost = Math.abs(off) * 0.4 + Math.abs(off - this.off) * 0.12 + (1 - clear) * 2.4;
      if (cost < least) [best, least] = [off, cost];
    }
    return best;
  }
}
