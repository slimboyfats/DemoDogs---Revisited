import type { Arm } from '../models/pickups';
import { turn, type Course, type Place } from '../world/course';
import type { Crates } from './crates';
import type { Mines } from './mines';
import { idle, type Controls, type Vehicle } from './vehicle';

/** What a rival can see of the race when it decides what to do. */
export interface Sight {
  readonly course: Course;
  readonly racing: (s: number) => number;
  readonly height: (x: number, y: number) => number;
  readonly others: readonly Vehicle[];
  readonly crates: Crates;
  readonly mines: Mines;
  /** Whoever drives that it keeps near. */
  readonly driver: Vehicle;
  /** Seconds since the race began. */
  readonly time: number;
  readonly dt: number;
  /** Which part of its full speed it is to go at now: less when it is far ahead of the driver. */
  readonly pace: number;
  /** Whom it may shoot at. */
  readonly fair: (v: Vehicle) => boolean;
}

/** What sort of driver it is, each 0 to 1. */
export interface Nature {
  /** How often it shoots, how near it dares to pass, how well it looks where it goes. */
  readonly fierce: number;
  readonly rough: number;
  readonly sharp: number;
}

/** Across the road, the ways it can choose between. */
const LANES = [-52, -39, -26, -13, 0, 13, 26, 39, 52] as const;
/** Seconds after the lights before anybody shoots: first they get away. */
const CALM = 4;
/** How often it thinks again, in seconds. */
const THINKS = 0.1;

/**
 * Someone to race against. A few times a second it looks at every lane ahead of it, what is in the
 * way there and what is worth having, and takes the best; it brakes for bends as its tyres need,
 * shoots at what is in front of it and leaves mines for what is behind.
 */
export class Rival {
  private lane = 0;
  private side = 0;
  private next = 0;
  private stuck = 0;
  private back = 0;
  private dice: number;
  private bursts = 0;
  /** Whether it takes the next bend sideways. */
  private flair = false;
  private readonly there: Place = { s: 0, d: 0 };

  constructor(
    seed: number,
    private readonly nature: Nature = { fierce: 0.5, rough: 0.5, sharp: 0.7 },
  ) {
    this.dice = seed * 7919 + 13;
    this.next = (seed % 7) * 0.014;
  }

  private roll(): number {
    this.dice = (Math.imul(this.dice, 1103515245) + 12345) & 0x7fffffff;
    return (this.dice >>> 8) / 0x7fffff;
  }

  /** Forget what it was about: it was put somewhere else. */
  reset(): void {
    this.stuck = this.back = 0;
  }

  drive(v: Vehicle, on: Sight): Controls {
    const c = idle();
    const { course, dt } = on;
    if (!v.near) return c;
    const here = v.spot;
    if (on.time >= this.next) {
      this.next = on.time + THINKS;
      this.lane = this.choose(v, here, on);
    }
    this.side += Math.max(-90 * dt, Math.min(90 * dt, this.lane - this.side));
    const ahead = 62 + Math.max(0, v.ahead) * 0.4;
    const to = course.stand(here.s + ahead, this.side);
    c.want = Math.atan2(to.y - v.y, to.x - v.x);

    v.help = Math.max(1, on.pace);
    const most = this.most(v, here.s, on);
    c.gas = v.ahead < most ? 1 : 0;
    c.brake = v.ahead > most * 1.14;
    this.slide(v, here.s, c, course);
    // what floats goes on where it went for a while: its nose is a little ahead of the bend
    if (v.spec.kind === 'hover' && !v.slid)
      c.want -= 0.5 * Math.atan2(v.aside, Math.max(80, v.ahead));
    this.free(v, c, on);
    this.fight(v, here, c, on);
    return c;
  }

  /** Round a bend with the tail out: some of them, some of the time. */
  private slide(v: Vehicle, s: number, c: Controls, course: Course): void {
    if (v.spec.kind !== 'car' || c.want === null) return;
    const now = Math.abs(course.bend(s + v.ahead * 0.12));
    const soon = Math.abs(course.bend(s + v.ahead * 0.5));
    if (now < 0.001) this.flair = this.roll() < 0.2 + this.nature.rough * 0.5;
    else if (this.flair && c.gas && soon > 0.0012 && v.ahead > 190 && v.slid < 1.4) c.brake = true;
    // pointed so far into the bend as it drifts out of it
    if (!v.slid) return;
    const out = Math.atan2(v.aside, Math.max(60, v.ahead));
    c.want -= Math.max(-0.6, Math.min(0.6, out * 0.8));
  }

  /** How fast the road ahead lets it go. */
  private most(v: Vehicle, s: number, { course, pace }: Sight): number {
    const { spec } = v;
    let most = spec.top * pace * (v.boosting ? 1.42 : 1);
    // what its tyres hold, and how quickly it can turn at all
    const holds = (190 + spec.grip * 11) * Math.max(1, pace);
    for (const k of [0.2, 0.45, 0.75, 1.1]) {
      const bend = Math.abs(course.bend(s + v.ahead * k));
      if (bend < 0.0006) continue;
      most = Math.min(most, Math.sqrt(holds / bend) * (1 + k * 0.16), (spec.turn * 0.82) / bend);
    }
    return most;
  }

  /** The lane with the least against it. */
  private choose(v: Vehicle, here: Place, on: Sight): number {
    const { course, others, crates, mines, height, racing } = on;
    const { sharp, rough } = this.nature;
    const cost = LANES.map((l) => {
      const off = Math.abs(l - racing(here.s + 150 + v.ahead * 0.3));
      return off * 0.011 + Math.abs(l - this.side) * 0.006 + (Math.abs(l) > 50 ? 0.35 : 0);
    });
    const add = (d: number, wide: number, much: number): void => {
      LANES.forEach((l, i) => {
        const near = 1 - Math.abs(l - d) / wide;
        if (near > 0) cost[i]! += much * Math.min(1, near * 1.6);
      });
    };
    const look = 120 + v.speed * 0.75;
    for (const o of others) {
      if (o === v || !o.alive || Math.abs(o.x - v.x) > look || Math.abs(o.y - v.y) > look) continue;
      if (!o.near) continue;
      // in nobody's way that it can roll over; it keeps its wheels off those who drive if it can
      if (!o.driven && o.spec.hull.high < v.spec.climbs && o.spec.mass < v.spec.mass) continue;
      const there = o.spot;
      const gap = course.gap(here.s, there.s);
      const room = v.spec.hull.wide + o.spec.hull.wide + 14 - rough * 8;
      if (gap > 0 && gap < look) {
        // it only matters if it is caught up with before it is far away again
        const closing = v.ahead + 30 - o.speed;
        if (closing > 0) add(there.d, room, (1 - gap / look) * Math.min(1.6, 0.5 + closing / 90));
      } else if (Math.abs(gap) < v.spec.hull.long + o.spec.hull.long) add(there.d, room, 0.9);
    }
    // over holes and mines one goes on a cushion of air that is not worth a thought
    const care = v.spec.kind === 'hover' ? 0 : 0.4 + sharp * 0.6;
    for (const m of mines.all) {
      if (Math.abs(m.x - v.x) > look || Math.abs(m.y - v.y) > look) continue;
      const there = course.near(m.x, m.y, this.there);
      const gap = there ? course.gap(here.s, there.s) : -1;
      if (there && gap > 0 && gap < look) add(there.d, v.spec.hull.wide + 20, 2.6 * care);
    }
    for (const o of crates.all) {
      if (Math.abs(o.x - v.x) > 340 || Math.abs(o.y - v.y) > 340 || !crates.there(o)) continue;
      if (o.own) continue;
      const gap = course.gap(here.s, o.s);
      if (gap > 20 && gap < 340) add(o.d, 18, -this.wants(v, o.what) * (1 - gap / 700));
    }
    // holes in the road: worse for small wheels
    const small = Math.min(1.2, 1.1 / v.spec.mass);
    LANES.forEach((l, i) => {
      for (let k = 60; k < 60 + v.speed * 0.55; k += 26) {
        const p = course.stand(here.s + k, l);
        if (height(p.x, p.y) < -3) cost[i]! += 0.42 * small * care;
      }
    });
    let best = 0;
    cost.forEach((n, i) => {
      if (n < cost[best]!) best = i;
    });
    return LANES[best]!;
  }

  /** How much it would like a crate now, 0 to 1. */
  private wants(v: Vehicle, what: Crates['all'][number]['what']): number {
    if (what === 'repair') return Math.min(1.4, v.strain * 1.6 + v.lame * 0.6);
    if (what === 'rockets') return v.rockets < 3 ? 0.9 : 0.35;
    if (what === 'mines') return v.mines < 2 ? 0.6 : 0.2;
    if (what === 'flame' || what === 'saw' || what === 'strike') return v.special ? 0.1 : 0.95;
    return v.boost < 0.5 ? 0.8 : 0.45;
  }

  /** Back out of what it ran into. */
  private free(v: Vehicle, c: Controls, { dt }: Sight): void {
    this.stuck = v.speed < 22 && v.age > 1.5 ? this.stuck + dt : Math.max(0, this.stuck - dt * 2);
    if (this.stuck > 0.9) {
      this.stuck = 0;
      this.back = 0.75;
    }
    if (this.back <= 0) return;
    this.back -= dt;
    c.brake = true;
    c.gas = 0;
  }

  /** Whether what it has over its nose is of use against one `far` ahead and so much to the side. */
  private arms(kind: Arm, far: number, off: number, dt: number): boolean {
    if (kind === 'flame') return far < 95 && off < 0.3;
    if (kind === 'saw')
      return far > 40 && off < 0.22 && this.roll() < dt * (1 + this.nature.fierce);
    return false;
  }

  private fight(v: Vehicle, here: Place, c: Controls, on: Sight): void {
    const { fierce } = this.nature;
    const { course, others, time, dt, pace } = on;
    // it shoots in bursts, longer ones the fiercer it is
    this.bursts -= dt;
    if (this.bursts < -(1.5 - fierce)) this.bursts = 0.5 + fierce * 0.8 + this.roll() * 0.4;
    for (const o of others) {
      if (o === v || !o.alive || Math.abs(o.x - v.x) > 420 || Math.abs(o.y - v.y) > 420) continue;
      const far = Math.hypot(o.x - v.x, o.y - v.y);
      const off = Math.abs(turn(v.a, Math.atan2(o.y - v.y, o.x - v.x)));
      if (time > CALM && off < 0.32 && far < 330 && on.fair(o)) {
        if (this.bursts > 0) c.fire = true;
        const chance = (0.14 + fierce * 0.42) * dt * (v.rockets > 3 ? 2 : 1);
        if (v.special) c.big ||= this.arms(v.special.kind, far - o.spec.hull.long, off, dt);
        else if (far > 90 && off < 0.2 && v.rockets > 0 && this.roll() < chance) c.big = true;
      }
      // one close behind it, on its own line: leave it something
      if (v.mines > 0 && time > 6 && off > 2.7 && far < 190 && far > 60)
        if (o.near && Math.abs(o.spot.d - here.d) < 24 && this.roll() < dt * (0.12 + fierce * 0.3))
          c.mine = true;
    }
    if (v.special?.kind === 'strike' && time > CALM * 2) {
      // the plane is for those that are ahead: worth it for two of them, or for one far off the pace
      const ahead = others.filter((o) => {
        const gap = o !== v && o.alive && o.near ? course.gap(here.s, o.spot.s) : 0;
        return gap > 110 && gap < 800;
      }).length;
      if (ahead > (pace > 1.05 ? 0 : 1) && this.roll() < dt * 0.7) c.big = true;
    }
    // boost on a straight, most of it when it is behind
    const free = Math.abs(course.bend(here.s + 90)) + Math.abs(course.bend(here.s + 260)) < 0.001;
    const jumps = v.spec.kind !== 'mech' || Math.floor(time * 0.6) % 3 === 0;
    c.boost = c.gas > 0 && free && jumps && v.boost > (v.boosting ? 0.02 : pace > 1 ? 0.3 : 0.85);
    // one that has fallen far behind comes back with its flames out
    if (pace > 1.12 && c.boost) v.boost = Math.max(v.boost, 0.3);
  }
}
