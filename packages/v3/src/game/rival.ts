import { turn } from '../world/course';
import type { Forest } from '../world/scenery';
import { idle, type Controls, type Vehicle } from './vehicle';

/**
 * A driver to race and shoot at: keeps to the racing line, brakes for bends, moves over for what
 * is ahead, and shoots at what is in front of it. Cleverer ones come with the whole race.
 */
export class Rival {
  private side: number;
  private stuck = 0;

  constructor(
    private readonly seed: number,
    /** Which part of its full speed it goes at. */
    private readonly pace: number,
    /** Whether it boosts and shoots rockets as well. */
    private readonly bold = false,
  ) {
    this.side = ((seed * 7) % 5) * 7 - 14;
  }

  drive(v: Vehicle, others: readonly Vehicle[], world: Forest, time: number, dt: number): Controls {
    const c = idle();
    const { course } = world;
    const here = course.near(v.x, v.y);
    if (!here) return c;
    const ahead = 70 + Math.max(0, v.ahead) * 0.42;
    // over to the side of whoever is in the way
    let side = this.side;
    for (const o of others) {
      if (o === v) continue;
      const there = course.near(o.x, o.y);
      if (!there) continue;
      const gap = course.gap(here.s, there.s);
      const off = there.d - here.d;
      if (gap > 0 && gap < 150 && Math.abs(off) < 40 && o.speed < v.speed + 20)
        side += off > 0 ? -44 : 44;
    }
    const s = here.s + ahead;
    const lane = Math.max(-46, Math.min(46, world.racing(s) + side));
    const to = course.stand(s, lane);
    c.want = Math.atan2(to.y - v.y, to.x - v.x);
    // no faster than the bend ahead will take
    let most = v.spec.top * this.pace;
    for (const k of [0.25, 0.5, 0.8, 1.15]) {
      const bend = Math.abs(course.bend(here.s + v.ahead * k));
      if (bend > 0.0006) most = Math.min(most, Math.sqrt(150 / bend) * (1 + k * 0.12));
    }
    c.gas = v.ahead < most ? 1 : 0;
    c.brake = v.ahead > most * 1.16;
    // backs out of what it ran into
    this.stuck = v.speed < 18 && v.age > 2 ? this.stuck + dt : Math.max(0, this.stuck - dt * 2);
    if (this.stuck > 1) {
      c.brake = true;
      c.gas = 0;
      if (this.stuck > 2.2) this.stuck = 0;
    }
    // a burst now and then at what is in front of it
    if ((time * 0.55 + this.seed * 0.37) % 1 < 0.4)
      for (const o of others) {
        if (o === v || !o.alive) continue;
        const far = Math.hypot(o.x - v.x, o.y - v.y);
        const off = Math.abs(turn(v.a, Math.atan2(o.y - v.y, o.x - v.x)));
        if (far < 300 && off < 0.3) c.fire = true;
        if (this.bold && far < 260 && far > 70 && off < 0.4) c.big = true;
      }
    if (this.bold) c.boost = c.gas > 0 && most >= v.spec.top * this.pace && v.boost > 0.3;
    return c;
  }
}
