import type { Renderer } from '../engine/renderer';
import { bang, ribbon } from '../fx/arena';
import { flares, snorts } from '../fx/tricks';
import { M } from '../engine/materials';
import { bump } from '../game/touching';
import type { Game } from '../game/game';
import type { Controls, Vehicle } from '../game/vehicle';
import type { Coming } from '../game/wonder';
import { turn } from '../world/course';
import { blow, open, type Blow } from './blow';
import type { Gear } from './gear';
import { Lasting, type Run } from './trick';

/** For how many seconds it goes at somebody, how much faster than on a boost, and whom it goes for: no
 * further off, and no further beside its nose. */
const GOES = { lasts: 1.5, pace: 1.12, far: 620, off: 0.95 } as const;
/** How near somebody has to be to its horns to be on them: so much more than touching, and so much higher
 * up or lower down; and how far beside its nose. */
const TAKES = { more: 14, higher: 34, side: 0.85 } as const;
/** How long it carries them, how high up; how much of what they carry comes off with each shake, and how
 * soon the next one is; and how slow it may get before it lets them go. */
const CARRIES = { lasts: 0.8, up: 11, part: 0.075, least: 3, every: 0.12, slow: 170 } as const;
/** Then they fly. Into the boards it is worse. */
const THROWS: Blow = {
  part: 0.22,
  least: 14,
  hard: 330,
  spoils: 0.8,
  off: 520,
  up: 205,
  harm: 0.3,
};
const BOARDS = 2;
/** Whoever else is in the way is only brushed aside. */
const SHOVES: Blow = {
  part: 0.2,
  least: 12,
  hard: 280,
  spoils: 0.75,
  off: 420,
  up: 120,
  harm: 0.15,
};
/** A jump gets one off its horns, no sooner than so many seconds after one was taken. */
const FREES = 0.16;
/** To throw somebody costs it so much of its own way; and for so many seconds it goes by whoever it had
 * there and does nothing to them, however fast it is. */
const AFTER = { keeps: 0.55, passes: 0.9 } as const;

interface Rushes extends Run {
  /** Whom it has on its horns, since when, and how they lie there. */
  on: { readonly o: Vehicle; readonly at: number; readonly a: number; shaken: number } | null;
  readonly met: Set<Vehicle>;
}

/** A bull's rush: it goes for whoever is ahead by itself, takes them on its horns, carries them across the
 * lawn while they lose block after block, and throws them. */
export class Rush extends Lasting<Rushes> {
  /** Who has just been on whose horns, and until when it goes by them. */
  private past: { readonly v: Vehicle; readonly o: Vehicle; readonly till: number }[] = [];

  constructor(
    game: Game,
    private readonly gear: Gear,
  ) {
    super(game);
  }

  lets(v: Vehicle): void {
    const { game } = this;
    this.all.push({ v, at: game.time, till: game.time + GOES.lasts, on: null, met: new Set() });
    v.surge = Math.max(v.surge, GOES.lasts);
    game.noise('roar', v.x, v.y, v === game.me ? 1 : 0.8);
    game.noise('boost', v.x, v.y, v === game.me ? 1 : 0.7);
    snorts(game.fx, v.x, v.y, v.z, v.a, v.spec.hull);
  }

  pace(v: Vehicle): number {
    return this.of(v) ? GOES.pace : 1;
  }

  /** It is led to whoever is most nearly ahead: a thumb only has to say about where. */
  hands(v: Vehicle, c: Controls): Controls {
    const r = this.of(v);
    if (!r) return c;
    const gas = { ...c, gas: 1, brake: false, boost: false, jump: false };
    const to = r.on ? null : this.after(v, c.want ?? v.a);
    if (!to) return gas;
    const t = Math.min(0.6, Math.hypot(to.x - v.x, to.y - v.y) / Math.max(300, v.speed));
    return { ...gas, want: Math.atan2(to.y + to.vy * t - v.y, to.x + to.vx * t - v.x) };
  }

  private after(v: Vehicle, way: number): Vehicle | null {
    let least = Infinity;
    let is: Vehicle | null = null;
    for (const o of this.game.vehicles) {
      if (!open(this.game, v, o)) continue;
      const far = Math.hypot(o.x - v.x, o.y - v.y);
      const a = Math.atan2(o.y - v.y, o.x - v.x);
      const off = Math.min(Math.abs(turn(v.a, a)), Math.abs(turn(way, a)));
      if (far > GOES.far || off > GOES.off) continue;
      const much = far * (1 + off);
      if (much < least) [least, is] = [much, o];
    }
    return is;
  }

  has(v: Vehicle): boolean {
    return this.all.some((r) => r.on?.o === v);
  }

  meets(a: Vehicle, b: Vehicle): boolean {
    if (this.past.some(({ v, o }) => (v === a && o === b) || (v === b && o === a))) return true;
    return this.all.length > 0 && (this.takes(a, b) || this.takes(b, a));
  }

  private takes(v: Vehicle, o: Vehicle): boolean {
    const r = this.of(v);
    if (!r) return false;
    if (r.on?.o === o) return true;
    const { game } = this;
    if (!open(game, v, o)) return false;
    const t = bump(v, o, TAKES.higher, TAKES.more);
    if (!t) return false;
    const way = Math.atan2(o.y - v.y, o.x - v.x);
    if (Math.abs(turn(v.a, way)) > TAKES.side) return false;
    if (r.met.has(o)) return true;
    r.met.add(o);
    if (r.on) blow(game, v, o, SHOVES, way);
    else {
      r.on = { o, at: game.time, a: turn(v.a, o.a), shaken: game.time };
      r.till = game.time + CARRIES.lasts;
      v.surge = Math.max(v.surge, CARRIES.lasts);
      game.noise('punch', t.x, t.y, v === game.me || o === game.me ? 1 : 0.7);
      game.fx.jolt(t.x, t.y, 6);
      if (game.fx.seen(t.x, t.y)) bang(game.fx, t.x, t.y, t.z + 8, 0.9);
      if (v === game.me || o === game.me) {
        game.felt = 1;
        game.stalls(0.06);
      }
    }
    return true;
  }

  override step(dt: number): void {
    this.past = this.past.filter(({ till }) => this.game.time < till);
    super.step(dt);
  }

  protected goes(r: Rushes): void {
    const { game } = this;
    const { v, on } = r;
    if (game.fx.seen(v.x, v.y)) {
      const s = game.shown(v);
      const [cc, ss] = [Math.cos(s.a), Math.sin(s.a)];
      const m = game.bout!.colour(v);
      for (const side of [-14, 14])
        ribbon(game.fx, s.x - cc * 24 - ss * side, s.y - ss * 24 + cc * side, s.z + 9, m);
    }
    if (!on) return;
    const { o } = on;
    if (!o.alive) {
      r.on = null;
      return;
    }
    // it has jumped, and is off them
    if (o.vz > 100 && game.time > on.at + FREES) {
      this.loses(r);
      return;
    }
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const { long, wide } = o.spec.hull;
    const deep = Math.abs(Math.cos(on.a)) * long + Math.abs(Math.sin(on.a)) * wide;
    const far = v.spec.hull.long + deep * 0.86;
    [o.x, o.y, o.a] = [v.x + c * far, v.y + s * far, v.a + on.a];
    o.z = v.z + CARRIES.up;
    [o.vx, o.vy, o.vz, o.spin] = [v.vx, v.vy, 0, 0];
    o.reels = Math.max(o.reels, 0.1);
    // a jump is one from the ground, as high up as it is held
    [o.hops, o.flying] = [2, false];
    if (game.time > on.shaken + CARRIES.every) {
      on.shaken = game.time;
      const { part, least } = CARRIES;
      const how = { part, least, hard: 210, spoils: 0.8 };
      if (open(game, v, o)) game.bout!.hits(o, v, how, o.x + c * 12, o.y + s * 12, o.z + 14);
      game.fx.jolt(o.x, o.y, 2);
    }
    const out = game.bout!.arena.inside(o.x, o.y) < deep + 10;
    if (out || v.speed < CARRIES.slow) this.throws(r, out);
  }

  /** Nobody is on its horns any more, and that was it. */
  private loses(r: Rushes): void {
    const { time } = this.game;
    this.past.push({ v: r.v, o: r.on!.o, till: time + AFTER.passes });
    r.on = null;
    r.till = time;
  }

  private throws(r: Rushes, boards: boolean): void {
    const { game } = this;
    const { v } = r;
    const { o } = r.on!;
    this.loses(r);
    blow(game, v, o, THROWS, v.a, boards ? BOARDS : 1);
    [v.vx, v.vy, v.surge] = [v.vx * AFTER.keeps, v.vy * AFTER.keeps, 0];
    if (!boards) return;
    if (game.fx.seen(o.x, o.y)) bang(game.fx, o.x, o.y, o.z + 12, 1.5);
    game.noise('crash', o.x, o.y);
    game.fx.jolt(o.x, o.y, 8);
  }

  protected override ends(r: Rushes): void {
    // whoever is still on them flies, whatever became of it
    if (r.on && r.v.alive) this.throws(r, false);
    super.ends(r);
  }

  /** One is about to be on them, or can get off again. */
  comes(v: Vehicle): Coming | null {
    for (const { v: by, on } of this.all) {
      if (on?.o === v) return { x: by.x, y: by.y, in: this.game.world.air.slams ? 9 : 0.1 };
      if (on || !open(this.game, by, v)) continue;
      const [dx, dy] = [v.x - by.x, v.y - by.y];
      const far = Math.hypot(dx, dy);
      if (far > 420 || Math.abs(turn(by.a, Math.atan2(dy, dx))) > 0.3) continue;
      return { x: by.x, y: by.y, in: Math.max(0, far - 60) / Math.max(200, by.speed) };
    }
    return null;
  }

  draw(r: Renderer): void {
    const { game } = this;
    for (const { v } of this.all) {
      const is = game.shown(v);
      this.gear.wears(r, 'rush', is, game.time);
      flares(r, is.x, is.y, is.z, is.a, is.spec.hull.long, M.signalRed, game.time);
    }
  }

  override *print(): Generator<number> {
    yield* super.print();
    for (const { on } of this.all) yield on ? this.game.who(on.o) : -1;
  }
}
