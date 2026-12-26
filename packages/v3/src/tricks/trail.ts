import type { Renderer } from '../engine/renderer';
import { blazes, lights } from '../fx/tricks';
import type { Hit } from '../game/bout';
import type { Vehicle } from '../game/vehicle';
import type { Coming } from '../game/wonder';
import { open } from './blow';
import { Lasting, type Run } from './trick';

/** For how many seconds it lays fire behind it, how far apart the flames are, and how high up it may be for
 * the ground to catch. */
const LAYS = { lasts: 3, each: 21, high: 30 } as const;
/** For how long one burns, in how many seconds it is as high as it gets, how wide it is, and how high one
 * has to be up to go over it. */
const BURNS = { lasts: 5.5, grows: 0.14, r: 15, high: 24 } as const;
/** What a lick of it takes off somebody, how high it has them hop, for how long they burn on; and how soon
 * the next one is. */
const LICKS: Hit = { part: 0.3, least: 24, hard: 230, spoils: 0.8 };
const SINGES = { up: 130, keeps: 0.75, burns: 1.1, harm: 0.1, every: 0.9 } as const;

/** With so many cubes on it is off before whoever comes after it, that near. */
const FLEES = { has: 150, near: 620 } as const;

/** One flame of it. */
export interface Flame {
  readonly by: Vehicle;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly at: number;
}

interface Lays extends Run {
  /** Where the last flame of it is. */
  x: number;
  y: number;
}

/** A wall of fire: it is off as on a boost, and for a few seconds the ground burns where it went. */
export class Trail extends Lasting<Lays> {
  private readonly flames: Flame[] = [];
  /** Until when the fire does no more to somebody who has just been in it. */
  private readonly cool = new Map<Vehicle, number>();

  lets(v: Vehicle): void {
    const { game } = this;
    const { time } = game;
    this.all.push({ v, at: time, till: time + LAYS.lasts, x: v.x, y: v.y });
    game.noise('flare', v.x, v.y, v === game.me ? 1 : 0.8);
    game.noise('boost', v.x, v.y, v === game.me ? 1 : 0.6);
    lights(game.fx, game.shown(v));
  }

  /** With much on it is time to be off, as somebody comes after it. */
  apt(v: Vehicle): boolean {
    const { game } = this;
    const { has, near } = FLEES;
    if (v.load!.n < has || v.speed < 100) return false;
    return game.vehicles.some((o) => {
      if (!open(game, o, v)) return false;
      const [dx, dy] = [v.x - o.x, v.y - o.y];
      const far = Math.hypot(dx, dy) || 1;
      // behind it, and on its way after it
      if (far > near || dx * v.vx + dy * v.vy < 0) return false;
      return (o.vx * dx + o.vy * dy) / far > 120;
    });
  }

  protected goes(r: Lays): void {
    const { game } = this;
    const { v } = r;
    v.surge = Math.max(v.surge, 0.1);
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const back = v.spec.hull.long + 8;
    const [x, y] = [v.x - c * back, v.y - s * back];
    if (Math.hypot(x - r.x, y - r.y) < LAYS.each) return;
    [r.x, r.y] = [x, y];
    if (v.up > LAYS.high) return;
    this.flames.push({ by: v, x, y, z: game.world.surface(x, y), at: game.time });
    if (this.flames.length % 5 === 1) game.noise('flame', x, y, v === game.me ? 0.8 : 0.5);
  }

  override step(dt: number): void {
    super.step(dt);
    const { game, flames, cool } = this;
    if (!flames.length) return;
    while (flames.length && game.time > flames[0]!.at + BURNS.lasts) flames.shift();
    for (const o of game.vehicles) {
      if (!o.alive || game.time < (cool.get(o) ?? 0)) continue;
      const near = BURNS.r + o.spec.hull.wide;
      const f = flames.find(
        ({ by, x, y, z, at }) =>
          game.foes(by, o) &&
          game.time > at + BURNS.grows &&
          Math.abs(o.z - z) < BURNS.high &&
          Math.hypot(o.x - x, o.y - y) < near,
      );
      if (f && open(game, f.by, o)) this.licks(f, o);
    }
  }

  private licks({ by, x, y, z }: Flame, o: Vehicle): void {
    const { game } = this;
    this.cool.set(o, game.time + SINGES.every);
    game.bout!.hits(o, by, LICKS, x, y, z + 10);
    o.toss(SINGES.up / Math.sqrt(o.spec.mass), 0, 0);
    [o.vx, o.vy] = [o.vx * SINGES.keeps, o.vy * SINGES.keeps];
    o.ablaze = Math.max(o.ablaze, SINGES.burns);
    o.lit = by;
    game.harm(o, SINGES.harm, by);
    game.noise('hiss', x, y, o === game.me || by === game.me ? 1 : 0.5);
    game.fx.jolt(x, y, 4);
    if (o === game.me) game.felt = 1;
  }

  /** It is ahead of one, and there is something to be done about it: over it, or round. */
  comes(v: Vehicle): Coming | null {
    if (!this.flames.length || v.speed < 60) return null;
    const { game } = this;
    const [c, s] = [v.vx / v.speed, v.vy / v.speed];
    let first: Coming | null = null;
    for (const { by, x, y } of this.flames) {
      if (!game.foes(by, v)) continue;
      const [dx, dy] = [x - v.x, y - v.y];
      const on = dx * c + dy * s;
      if (on < 0 || on > 260 || Math.abs(dx * s - dy * c) > BURNS.r + v.spec.hull.wide) continue;
      const t = Math.max(0, on - v.spec.hull.long) / v.speed;
      if (!first || t < first.in) first = { x, y, in: t };
    }
    return first;
  }

  draw(r: Renderer): void {
    const { game, flames } = this;
    for (const { by, x, y, z, at } of flames) {
      if (!game.fx.seen(x, y)) continue;
      const age = game.time - at;
      const k = Math.min(1, age / BURNS.grows, (BURNS.lasts - age) / 0.6);
      if (k > 0) blazes(r, game.fx, x, y, z, k, game.time + at * 7, game.sides.flame(by));
    }
  }

  override *print(): Generator<number> {
    yield* super.print();
    yield this.flames.length;
    for (const { x, y } of this.flames) {
      yield x;
      yield y;
    }
  }
}
