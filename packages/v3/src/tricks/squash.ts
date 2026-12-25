import type { Renderer } from '../engine/renderer';
import { flattens } from '../fx/tricks';
import type { Hit } from '../game/bout';
import type { Game } from '../game/game';
import { bump } from '../game/touching';
import type { Controls, Vehicle } from '../game/vehicle';
import type { Coming } from '../game/wonder';
import { turn } from '../world/course';
import { open } from './blow';
import type { Gear } from './gear';
import { leads, seeks, veers } from './seeks';
import { Lasting, type Run } from './trick';

/** For how many seconds it stands high on its springs, how high, how much faster it goes meanwhile, and how
 * much more it weighs to all that stands in its way. */
const GOES = { lasts: 5, rises: 15, pace: 1.22, weighs: 6 } as const;
/** How near it has to come to somebody to be over them: so much more than touching, and so much higher up or
 * lower down; and how soon it does that to the same one again. */
const TAKES = { more: 2, higher: 46, every: 1.3 } as const;
/** What comes off whoever is under it, what their frame has of it, and for how long they lie there flat; and
 * how it hops over them. */
const FLATS: Hit = { part: 0.42, least: 28, hard: 260, spoils: 0.85 };
const LIES = { harm: 0.3, lasts: 1, keeps: 0.25, hop: 105 } as const;

/** Whom it is led to: no further off, and no further beside the way a thumb points; and how fast its nose
 * comes round to them, in radians a second. */
const HELPS = { far: 520, off: 0.5, turns: 1.5 } as const;

interface Rolls extends Run {
  readonly cool: Map<Vehicle, number>;
}

/** It gets up high on its springs and rolls over everybody: flat they lie there, and pop up again. */
export class Squash extends Lasting<Rolls> {
  constructor(
    game: Game,
    private readonly gear: Gear,
  ) {
    super(game);
  }

  lets(v: Vehicle): void {
    const { game } = this;
    this.all.push({ v, at: game.time, till: game.time + GOES.lasts, cool: new Map() });
    v.tall = GOES.rises;
    game.noise('roar', v.x, v.y, v === game.me ? 1 : 0.8);
    game.noise('spring', v.x, v.y, v === game.me ? 1 : 0.7);
  }

  /** It is led to whoever stands about where one points. */
  hands(v: Vehicle, c: Controls): Controls {
    const r = this.of(v);
    const a = r && c.want !== null ? this.after(r, c.want) : null;
    return a === null ? c : { ...c, want: a };
  }

  /** Which way that is, if there is anybody. */
  private after({ v, cool }: Rolls, way: number): number | null {
    const over = (o: Vehicle): boolean => this.game.time < (cool.get(o) ?? 0);
    const to = seeks(this.game, v, way, HELPS, over);
    return to && leads(v, to, Math.max(260, v.speed))[0];
  }

  pace(v: Vehicle): number {
    return this.of(v) ? GOES.pace : 1;
  }

  weighs(v: Vehicle): number {
    return this.of(v) ? GOES.weighs : 1;
  }

  protected goes(r: Rolls, dt: number): void {
    const { v } = r;
    const a = v.flying ? null : this.after(r, this.game.bout!.tricks.way(v));
    if (a !== null) veers(v, a, HELPS.turns * dt);
  }

  protected override ends(r: Rolls): void {
    super.ends(r);
    r.v.tall = 0;
  }

  meets(a: Vehicle, b: Vehicle): boolean {
    if (!this.all.length || !this.game.foes(a, b)) return false;
    const [p, q] = [this.of(a), this.of(b)];
    // two of a kind are each other's match
    if (p && q) return false;
    return (p !== undefined && this.rolls(p, b)) || (q !== undefined && this.rolls(q, a));
  }

  /** Whether it is over somebody now, or has just been. */
  private rolls(r: Rolls, o: Vehicle): boolean {
    const { game } = this;
    const { v, cool } = r;
    if (game.time < (cool.get(o) ?? 0)) return true;
    if (!open(game, v, o)) return false;
    const t = bump(v, o, TAKES.higher, TAKES.more);
    if (!t) return false;
    cool.set(o, game.time + TAKES.every);
    game.bout!.hits(o, v, FLATS, o.x, o.y, o.z + 20);
    [o.vx, o.vy, o.vz] = [o.vx * LIES.keeps, o.vy * LIES.keeps, Math.min(o.vz, -120)];
    o.flat = LIES.lasts;
    o.reels = Math.max(o.reels, LIES.lasts * 0.6);
    game.harm(o, LIES.harm, v);
    v.vz = Math.max(v.vz, LIES.hop);
    v.z += 2;
    const mine = v === game.me || o === game.me;
    game.noise('crash', o.x, o.y, mine ? 1 : 0.6);
    game.noise('burst', o.x, o.y, mine ? 0.8 : 0.4);
    game.fx.jolt(o.x, o.y, 6);
    if (game.fx.seen(o.x, o.y)) flattens(game.fx, o.x, o.y, o.z, game.world.land.top(o.x, o.y));
    if (mine) {
      game.felt = 1;
      game.stalls(0.06);
    }
    return true;
  }

  /** It is on its way over somebody: where from, and in how many seconds. */
  comes(v: Vehicle): Coming | null {
    for (const { v: by, cool } of this.all) {
      if (!open(this.game, by, v) || this.game.time < (cool.get(v) ?? 0)) continue;
      const [dx, dy] = [v.x - by.x, v.y - by.y];
      const far = Math.hypot(dx, dy);
      if (far > 330 || Math.abs(turn(by.a, Math.atan2(dy, dx))) > 0.3) continue;
      return { x: by.x, y: by.y, in: Math.max(0, far - 60) / Math.max(150, by.speed) };
    }
    return null;
  }

  draw(r: Renderer): void {
    const { game, gear } = this;
    for (const { v } of this.all) gear.wears(r, 'roll', game.shown(v), game.time);
  }
}
