import type { Renderer } from '../engine/renderer';
import { clap } from '../fx/arena';
import { bursts, suds } from '../fx/tricks';
import { TEAMS } from '../game/bout';
import type { Vehicle } from '../game/vehicle';
import { blow, open, type Blow } from './blow';
import { Lasting, type Run } from './trick';

/** For how many seconds it holds, in how many it is as big as it gets, and how big that is. */
const HOLDS = { lasts: 4.2, grows: 0.18, r: 50 } as const;
/** How far out of the middle of it somebody is held, more than their own hull; and how soon the same one can
 * be thrown off again. */
const OFF = { more: 4, every: 0.55 } as const;
/** What comes of it for whoever runs into it. */
const BLOW: Blow = { part: 0.2, least: 16, hard: 260, spoils: 0.75, off: 470, up: 150, harm: 0.1 };
/** What flies by that near goes off on it. */
const SETS_OFF = 64;
/** It is time for it as something is there in so many seconds; or with so many cubes on and somebody that near
 * who comes nearer yet. */
const SAVES = { soon: 0.55, has: 120, near: 260 } as const;
/** Let go it flies along for so long, as a balloon does. */
const ZIPS = 0.55;
/** What is seen of it: how thin it is before its own driver's eye, and seconds a ring runs over it for. */
const LOOKS = { own: 0.62, ring: 0.7 } as const;
/** Where there are no sides. */
const PINK = { dome: [1, 0.62, 0.86], trim: [1, 1, 1] } as const;

interface Holds extends Run {
  /** When each of the others was last thrown off it, and where something struck it. */
  readonly cool: Map<Vehicle, number>;
  readonly knocks: { x: number; y: number; z: number; at: number }[];
}

/** A bubble of air: everybody bounces off it, nothing gets in and nothing comes off whoever sits in it. */
export class Bubble extends Lasting<Holds> {
  lets(v: Vehicle): void {
    const { game } = this;
    const { time } = game;
    this.all.push({ v, at: time, till: time + HOLDS.lasts, cool: new Map(), knocks: [] });
    game.noise('jump', v.x, v.y, v === game.me ? 1 : 0.8);
    game.noise('swing', v.x, v.y, 0.7);
  }

  /** How big it is by now. */
  private big(r: Holds): number {
    return HOLDS.r * Math.min(1, 0.3 + (0.7 * this.age(r)) / HOLDS.grows);
  }

  shields(v: Vehicle): boolean {
    return this.of(v) !== undefined;
  }

  /** Something is about to strike it; or somebody comes at it while it has much on. */
  apt(v: Vehicle): boolean {
    const { game } = this;
    const { soon, has, near } = SAVES;
    if ((game.arms.comes(v)?.in ?? 9) < soon) return true;
    if (v.load!.n < has) return false;
    return game.vehicles.some((o) => {
      if (!open(game, o, v)) return false;
      const [dx, dy] = [v.x - o.x, v.y - o.y];
      const far = Math.hypot(dx, dy) || 1;
      return far < near && ((o.vx - v.vx) * dx + (o.vy - v.vy) * dy) / far > 60;
    });
  }

  protected goes(r: Holds): void {
    const { game } = this;
    const { v, cool } = r;
    const big = this.big(r);
    v.strain = Math.max(0, v.strain - 0.01);
    for (const o of game.vehicles) {
      if (!o.alive || !game.foes(v, o) || game.time < (cool.get(o) ?? 0)) continue;
      const [dx, dy] = [o.x - v.x, o.y - v.y];
      const far = Math.hypot(dx, dy, Math.max(0, o.z - v.z - 10));
      if (far > big + o.spec.hull.wide + OFF.more) continue;
      cool.set(o, game.time + OFF.every);
      this.throwsOff(r, o, Math.atan2(dy, dx));
    }
    game.arms.missiles.shaken(v.x, v.y, v.z + 14, SETS_OFF);
    if (game.fx.seen(v.x, v.y)) suds(game.fx, v.x, v.y, v.z, big, v.vx, v.vy);
  }

  /** One runs into it, and is off again. */
  private throwsOff(r: Holds, o: Vehicle, way: number): void {
    const { game } = this;
    const { v } = r;
    const big = this.big(r);
    r.knocks.push({
      x: v.x + Math.cos(way) * big,
      y: v.y + Math.sin(way) * big,
      z: 16,
      at: game.time,
    });
    // whoever comes down on it out of the sky goes up again
    if (o.slams) [o.slams, o.vz] = [0, 120];
    if (blow(game, v, o, BLOW, way)) return;
    // nobody gets in, whether there is anything to be had of them or not
    const [c, s] = [Math.cos(way), Math.sin(way)];
    const on = Math.max(0, BLOW.off * 0.6 - o.vx * c - o.vy * s);
    [o.vx, o.vy] = [o.vx + c * on, o.vy + s * on];
  }

  /** Whoever is in it does not bump into anybody. */
  meets(a: Vehicle, b: Vehicle): boolean {
    if (!this.all.length || !this.game.foes(a, b)) return false;
    return this.of(a) !== undefined || this.of(b) !== undefined;
  }

  protected override ends(r: Holds): void {
    super.ends(r);
    const { game } = this;
    const { v } = r;
    if (!v.alive) return;
    if (v.gas > 0) v.surge = Math.max(v.surge, ZIPS);
    game.noise('burst', v.x, v.y, 0.9);
    clap(game.fx, v.x - Math.cos(v.a) * 30, v.y - Math.sin(v.a) * 30, v.z + 12, v.a, v.vx, v.vy);
    bursts(game.fx, v.x, v.y, v.z, HOLDS.r);
  }

  draw(r: Renderer): void {
    const { game } = this;
    const { teams } = game.bout!;
    for (const h of this.all) {
      const { dome, trim } = teams ? TEAMS[h.v.team as 0 | 1] : PINK;
      const { x, y, z } = game.shown(h.v);
      const left = h.till - game.time;
      // it trembles before it bursts
      const beats =
        left < 0.6 ? 1 + Math.sin(left * 50) * 0.05 : 1 + Math.sin(game.time * 9) * 0.015;
      r.domes.add({
        x,
        y,
        z: Math.max(0, z - 4),
        r: this.big(h) * beats,
        ...{ color: dome, trim },
        flares: Math.max(0, 0.5 - this.age(h)) + (left < 0.6 ? 0.3 : 0),
        thin: h.v === game.me ? LOOKS.own : 1,
        knocks: h.knocks
          .filter((k) => game.time - k.at < LOOKS.ring)
          .map((k) => [k.x, k.y, k.z, game.time - k.at] as const),
      });
    }
  }
}
