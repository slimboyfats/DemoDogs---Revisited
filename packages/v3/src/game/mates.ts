import type { Game } from './game';
import type { Mind } from './minds';
import type { Sight } from './rival';
import { idle, type Controls, type Vehicle } from './vehicle';
import { Way } from './way';

/** Where the dogs that come along keep: so far behind whoever leads, and so far to the side; how far
 * from them they look for somebody to fight, and how near they go to that one. */
const KEEPS = { behind: 74, each: 30, side: 34, fights: 330, round: 160 } as const;
/** How fast somebody must go for the others to think that they are on their way. */
const GOES = 120;
/** How nearly the gun must point at what it is after for one to shoot. */
const SHARP = 0.16;

/** What dogs on a mission have in common: how they go round what they fight, and shoot at it. */
abstract class Trooper implements Mind {
  protected readonly way: Way;
  protected side: number;
  private turns = 3;

  constructor(
    protected readonly game: Game,
    protected readonly own: number,
  ) {
    this.way = new Way(game);
    this.side = own % 2 ? 1 : -1;
  }

  reset(): void {
    this.way.reset();
  }

  abstract drive(v: Vehicle, on: Sight): Controls;

  /** Round and round what is to be fought, shooting at it. */
  protected circle(
    v: Vehicle,
    x: number,
    y: number,
    round: number,
    fast: number,
    on: Sight,
  ): Controls {
    this.turns -= on.dt;
    if (this.turns < 0) {
      this.turns = 3 + this.game.roll() * 4;
      if (this.game.roll() < 0.35) this.side = -this.side;
    }
    const far = Math.hypot(x - v.x, y - v.y);
    const to = Math.atan2(y - v.y, x - v.x);
    const near = Math.max(-1, Math.min(1, (round - far) / 60));
    const a = to + this.side * (Math.PI / 2 + near * 1.2);
    return this.way.go(v, v.x + Math.cos(a) * 130, v.y + Math.sin(a) * 130, fast, on.dt);
  }

  /** The trigger, when the gun points at it. */
  protected shoot(v: Vehicle, c: Controls, on: Sight, rockets: number): void {
    const o = v.prey;
    if (!o?.alive) return;
    const off = Math.atan2(o.y - v.y, o.x - v.x) - v.a - v.aim;
    const far = Math.hypot(o.x - v.x, o.y - v.y);
    c.fire = Math.abs(Math.sin(off / 2)) * 2 < SHARP + 14 / far;
    if (c.fire && far > 70 && v.rockets > 0 && this.game.roll() < rockets * on.dt) c.big = true;
  }
}

/** One of the two who come along: behind whoever leads for as long as they are on their way, and
 * round what they fight once they do. */
export class Mate extends Trooper {
  drive(v: Vehicle, on: Sight): Controls {
    const { game, own } = this;
    const { driver, course } = on;
    // it always has a rocket or two
    if (game.roll() < on.dt * 0.12) v.rockets = Math.min(3, v.rockets + 1);
    const far = Math.hypot(driver.x - v.x, driver.y - v.y);
    const foe = game.mission?.foe(v, KEEPS.fights);
    const going = driver.alive && driver.speed > GOES && driver.near;
    let c: Controls;
    if (foe && far < 420 && !(going && far > 260)) {
      c = this.circle(v, foe.x, foe.y, KEEPS.round + own * 22, 190, on);
    } else {
      const back = KEEPS.behind + own * KEEPS.each;
      const side = own % 2 ? -KEEPS.side : KEEPS.side;
      let to: { readonly x: number; readonly y: number };
      let fast = driver.speed + (far - back) * 1.4;
      if (going && Math.abs(driver.spot.d) < 90 && v.near) {
        // along the road, in a lane of its own
        const gap = course.gap(v.spot.s, driver.spot.s);
        fast = driver.speed + (gap - back) * 1.3;
        to = course.stand(v.spot.s + 62 + Math.max(0, v.ahead) * 0.4, side);
      } else {
        const a = driver.speed > 40 ? Math.atan2(driver.vy, driver.vx) : driver.a;
        const [k, s] = [Math.cos(a), Math.sin(a)];
        to = { x: driver.x - k * back - s * side, y: driver.y - s * back + k * side };
        if (far < back + 20 && driver.speed < 40) fast = 0;
      }
      v.help = far > 240 ? 1.35 : 1.05;
      c = fast < 14 ? { ...idle(), brake: v.ahead > 20 } : this.way.go(v, to.x, to.y, fast, on.dt);
      c.boost = far > 360 && v.boost > 0.2;
    }
    this.shoot(v, c, on, 0.35);
    return c;
  }
}

/** How near it goes to what it is sent to blow up, how far it sees, and how much of a bend it cuts. */
const SCOUT = { round: 170, sees: 360, lane: 0 } as const;

const far = (v: Vehicle, { x, y }: { x: number; y: number }): number =>
  Math.hypot(x - v.x, y - v.y);

/** Does by itself what a driver would do on a mission: one thing after another, along the road. For
 * tests, and to look at the game without a thumb on it. */
export class Scout extends Trooper {
  drive(v: Vehicle, on: Sight): Controls {
    const { game } = this;
    const { mission } = game;
    const { course } = on;
    if (!mission || mission.over) return { ...idle(), brake: v.ahead > 20 };
    const foe = mission.foe(v, SCOUT.sees);
    const next = mission.next(v);
    const goal = next && far(v, next) < 420 ? next : null;
    const it = goal ?? (foe && foe.speed < 150 ? foe : null);
    let c: Controls;
    if (it) c = this.circle(v, it.x, it.y, SCOUT.round, 210, on);
    else {
      const { s } = v.spot;
      // back again, if it went by what it is after
      const there = next && course.near(next.x, next.y);
      const way = there && course.gap(s, there.s) < 0 && far(v, next) < 1500 ? -1 : 1;
      const to = course.stand(s + way * (70 + Math.max(0, v.ahead) * 0.45), SCOUT.lane);
      const bend = Math.abs(course.bend(s + way * v.ahead * 0.6));
      const fast = Math.min(v.spec.top, bend > 0.0006 ? Math.sqrt(420 / bend) : 999);
      c = this.way.go(v, to.x, to.y, fast, on.dt);
      c.boost = !bend && v.boost > 0.6;
    }
    this.shoot(v, c, on, 0.9);
    if (v.special && v.prey) c.big = Math.hypot(v.prey.x - v.x, v.prey.y - v.y) < 150;
    if (v.special?.kind === 'strike') c.big = Boolean(foe ?? goal);
    return c;
  }
}
