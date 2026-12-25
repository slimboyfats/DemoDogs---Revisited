import type { Renderer } from '../engine/renderer';
import { bang } from '../fx/arena';
import { lamps, throwsUp } from '../fx/tricks';
import type { Game } from '../game/game';
import type { Controls, Vehicle } from '../game/vehicle';
import type { Coming } from '../game/wonder';
import { PLOUGH } from '../models/gear';
import { turn } from '../world/course';
import type { Solid } from '../world/solid';
import { blow, open, type Blow } from './blow';
import type { Gear } from './gear';
import { leads, seeks, veers } from './seeks';
import { Lasting, type Run } from './trick';

/** For how many seconds its blade is down, in how many it is; how much faster it goes meanwhile, how much
 * more it weighs to all that stands in its way, and how much more it takes with it out of what the others
 * have at home. */
const GOES = { lasts: 5, falls: 0.22, pace: 1.25, weighs: 9, digs: 1.7 } as const;
/** How far its blade reaches: to each side, ahead of the hull, and how much higher up or lower down than it
 * somebody can be. */
const BLADE = { wide: PLOUGH.wide / 2, ahead: 30, high: 30 } as const;
/** What comes of it for whoever is in the way: they are shoved aside, so far off its way in radians; and how
 * soon it does that to the same one again. */
const SHOVES: Blow = {
  part: 0.34,
  least: 22,
  hard: 300,
  spoils: 0.85,
  off: 430,
  up: 165,
  harm: 0.25,
};
const ASIDE = { off: 0.85, every: 0.85 } as const;
/** Every so many steps it takes up what lies loose, that near to its blade, so many cubes at a time. */
const SWEEPS = { every: 4, r: 46, most: 5 } as const;

/** Whom it is led to: no further off, and no further beside the way a thumb points; and how fast its nose
 * comes round to them, in radians a second. */
const HELPS = { far: 520, off: 0.5, turns: 1.5 } as const;

interface Ploughs extends Run {
  /** Until when it does no more to somebody. */
  readonly cool: Map<Vehicle, number>;
}

/** A blade as wide as a road: nothing stops it as long as that is down, and all that is in the way flies. */
export class Plough extends Lasting<Ploughs> {
  constructor(
    game: Game,
    private readonly gear: Gear,
  ) {
    super(game);
  }

  lets(v: Vehicle): void {
    const { game } = this;
    this.all.push({ v, at: game.time, till: game.time + GOES.lasts, cool: new Map() });
    game.noise('clang', v.x, v.y, v === game.me ? 1 : 0.7);
    game.noise('rumble', v.x, v.y, v === game.me ? 0.9 : 0.7);
  }

  /** It is led to whoever stands about where one points. */
  hands(v: Vehicle, c: Controls): Controls {
    const r = this.of(v);
    const a = r && c.want !== null ? this.after(r, c.want) : null;
    return a === null ? c : { ...c, want: a };
  }

  /** Which way that is, if there is anybody. */
  private after({ v, cool }: Ploughs, way: number): number | null {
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

  digs(v: Vehicle): number {
    return this.of(v) ? GOES.digs : 1;
  }

  /** How far down its blade is, 0 to 1. */
  private down(r: Ploughs): number {
    const left = r.till - this.game.time;
    return Math.min(1, this.age(r) / GOES.falls, Math.max(0, left / GOES.falls));
  }

  protected goes(r: Ploughs, dt: number): void {
    const { game } = this;
    const { v } = r;
    const a = v.flying ? null : this.after(r, game.bout!.tricks.way(v));
    if (a !== null) veers(v, a, HELPS.turns * dt);
    if (this.down(r) < 0.6) return;
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const on = v.spec.hull.long + BLADE.ahead * 0.5;
    const [x, y] = [v.x + c * on, v.y + s * on];
    // what comes at it from ahead goes off on the blade
    game.arms.missiles.shaken(x + c * 16, y + s * 16, v.z + 14, BLADE.wide);
    if (v.up > 20 || v.speed < 40) return;
    if (this.n % SWEEPS.every === 0) {
      game.bout!.scrap.sweeps(x, y, 0, SWEEPS.r, SWEEPS.most, 150, 130, v);
      this.clears(v, x, y);
    }
    if (game.fx.seen(x, y)) {
      const is = game.shown(v);
      throwsUp(game.fx, is, on, BLADE.wide, game.world.land.top(x, y));
    }
  }

  /** What is small and stands in the way of the blade goes to cubes, beside its wheels as well. */
  private clears(v: Vehicle, x: number, y: number): void {
    const { game } = this;
    const small: Solid[] = [];
    game.world.near(x, y, BLADE.wide, (s) => {
      const { hold, bursts, snaps, tough, launches } = s.model.kind;
      if (tough || launches || !(hold === 'loose' || snaps || bursts) || game.bout!.rim(s)) return;
      small.push(s);
    });
    for (const s of small) {
      s.by = game.who(v);
      [s.blowX, s.blowY] = [v.vx * 0.9, v.vy * 0.9];
      if (s.model.kind.bursts) game.goUp(s, 0.03, v);
      else {
        game.bout!.chains.thing(v, s);
        game.ruins.crumble(s);
      }
    }
  }

  meets(a: Vehicle, b: Vehicle): boolean {
    if (!this.all.length || !this.game.foes(a, b)) return false;
    const [p, q] = [this.of(a), this.of(b)];
    // of two blades each is the other's match
    if (p && q) return false;
    return (p !== undefined && this.shoves(p, b)) || (q !== undefined && this.shoves(q, a));
  }

  /** Whether somebody is before the blade, or was just now: it does not bump into them. */
  private shoves(r: Ploughs, o: Vehicle): boolean {
    const { game } = this;
    const { v, cool } = r;
    if (Math.abs(o.z - v.z) > BLADE.high) return false;
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const [dx, dy] = [o.x - v.x, o.y - v.y];
    const [on, off] = [dx * c + dy * s, dy * c - dx * s];
    const { long, wide } = o.spec.hull;
    const room = Math.min(long, wide + 8);
    if (on < 0 || on > v.spec.hull.long + BLADE.ahead + room) return false;
    if (Math.abs(off) > BLADE.wide + room) return false;
    if (game.time < (cool.get(o) ?? 0)) return true;
    if (!open(game, v, o)) return false;
    cool.set(o, game.time + ASIDE.every);
    const side = off < 0 ? -1 : 1;
    blow(game, v, o, SHOVES, v.a + side * ASIDE.off);
    if (game.fx.seen(o.x, o.y)) bang(game.fx, o.x, o.y, o.z + 10, 1.1);
    game.noise('clang', o.x, o.y, v === game.me || o === game.me ? 1 : 0.5);
    return true;
  }

  /** It is on its way over somebody: where from, and in how many seconds. */
  comes(v: Vehicle): Coming | null {
    for (const { v: by } of this.all) {
      if (!open(this.game, by, v)) continue;
      const [dx, dy] = [v.x - by.x, v.y - by.y];
      const far = Math.hypot(dx, dy);
      if (far > 330 || Math.abs(turn(by.a, Math.atan2(dy, dx))) > 0.32) continue;
      return { x: by.x, y: by.y, in: Math.max(0, far - 80) / Math.max(150, by.speed) };
    }
    return null;
  }

  draw(r: Renderer): void {
    const { game, gear } = this;
    for (const p of this.all) {
      const is = game.shown(p.v);
      gear.blade(r, is, this.down(p));
      lamps(r, is, game.time);
    }
  }
}
