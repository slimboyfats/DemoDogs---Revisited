import type { Renderer } from '../engine/renderer';
import { boings } from '../fx/tricks';
import { ring } from '../game/lobs';
import type { Bout } from '../game/bout';
import type { Game } from '../game/game';
import type { Controls, Vehicle } from '../game/vehicle';
import { blow, type Blow } from './blow';
import type { Gear } from './gear';
import { seeks, weigh, type Spot } from './seeks';
import { Lasting, type Run } from './trick';

/** How fast it goes up, as strong as it pulls down on earth and on the moon; and for how long it is up
 * there before it comes down by itself. */
const UP = { earth: 300, moon: 185, hangs: 0.86, moonHangs: 1.25 } as const;
/** Whom it goes for: no further off and no further beside its nose than that; how much further off what the
 * others have at home counts for; how fast it gets there at the most, and how hard it can still turn on its
 * way, a second. */
const AIMS = { far: 700, off: 1, planet: 1.3, fast: 740, turns: 1100 } as const;
/** What comes of it for whoever it comes down on. */
const BLOW: Blow = { part: 0.4, least: 30, hard: 320, spoils: 0.8, off: 430, up: 130, harm: 0.3 };
/** So many times it comes down in all, whether that is on somebody or not: up again and over to the next one,
 * that much as high as at first, and further to the side. With one there was nobody under it two times out of
 * three. With nobody about it goes where one points, as fast as that at the least. */
const AGAIN = { most: 3, high: 0.86, off: 1.7, on: 360 } as const;
/** From somebody it hops off at the end. */
const HOPS = 150;
/** Seconds in the air by which it looks for somebody yet if it has nobody to come down on. */
const LOOKS = 0.4;
/** For how long it can take from one to the next: something is wrong if it is not down by then. */
const MOST = 4;
/** How big the ring is about whoever it goes for. */
const RING = 2.1;

interface Bounces extends Run {
  on: (Spot & { readonly alive: boolean }) | null;
  /** When it went up last, and from when on it comes down. */
  up: number;
  down: number;
  fell: boolean;
  /** How often it goes up again yet. */
  more: number;
  /** On whom it has been. */
  readonly met: Set<Spot>;
}

/** A spring as strong as four: up it goes, over to somebody, straight down on them, and on to the next one,
 * three bounces in all. They see a red ring about them, and have a second to be elsewhere. */
export class Spring extends Lasting<Bounces> {
  constructor(
    game: Game,
    private readonly bout: Bout,
    private readonly gear: Gear,
  ) {
    super(game);
  }

  lets(v: Vehicle, c: Controls): void {
    const { time } = this.game;
    const starts = { v, at: time, till: time, up: time, down: time, fell: false };
    const r: Bounces = { ...starts, on: null, more: AGAIN.most - 1, met: new Set() };
    r.on = this.after(r, c.want ?? v.a);
    this.all.push(r);
    v.springs = true;
    v.leapt = true;
    this.goesUp(r, 1);
  }

  /** Up into the air, that much as high as it can. */
  private goesUp(r: Bounces, k: number): void {
    const { game } = this;
    const { v } = r;
    const { slams } = game.world.air;
    v.vz = (slams ? UP.moon : UP.earth) * k;
    v.z += 2;
    r.up = game.time;
    r.down = game.time + (slams ? UP.moonHangs : UP.hangs) * k;
    r.till = game.time + MOST;
    game.noise('spring', v.x, v.y, v === game.me ? 1 : 0.8);
    game.fx.jolt(v.x, v.y, 4);
    boings(game.fx, v.x, v.y, v.z, game.world.land.top(v.x, v.y));
  }

  /** It is down on somebody: they fly off to one side, and it is up again. */
  lands(v: Vehicle, o: Vehicle): boolean {
    const r = this.of(v);
    if (!r || r.met.has(o)) return r !== undefined;
    const { game } = this;
    r.met.add(o);
    blow(game, v, o, BLOW, Math.atan2(o.y - v.y, o.x - v.x));
    if (r.up === game.time || this.again(r)) return true;
    this.goesUp(r, AGAIN.high);
    v.vz = HOPS;
    r.fell = true;
    return true;
  }

  /** It is down, and up again and on its way to the next one, if it has not been often enough. */
  private again(r: Bounces): boolean {
    const { v, on } = r;
    [v.slams, v.dives, r.fell] = [0, false, false];
    if (!r.more) return false;
    r.more--;
    // once is enough for what they have at home; who got out of the way has it come after them
    if (on && !('load' in on)) r.met.add(on);
    r.on = this.after(r, this.bout.tricks.way(v));
    this.goesUp(r, AGAIN.high);
    return true;
  }

  /** How many of them there are left. */
  override left(v: Vehicle): number {
    const r = this.of(v);
    return r ? (r.more + 1) / AGAIN.most : 0;
  }

  /** Whom it goes for, or what the others have at home. */
  private after({ v, met, more }: Bounces, way: number): Bounces['on'] {
    const reach = { far: AIMS.far, off: more < AGAIN.most - 1 ? AGAIN.off : AIMS.off };
    let is: Bounces['on'] = seeks(this.game, v, way, reach, (o) => met.has(o));
    let least = is ? weigh(v, way, reach, is) : Infinity;
    for (const p of this.bout.planets) {
      if (p.k === v.team || !p.alive || met.has(p)) continue;
      const much = weigh(v, way, reach, p) * AIMS.planet;
      if (much < least) [least, is] = [much, p];
    }
    return is;
  }

  protected goes(r: Bounces, dt: number): void {
    const { game } = this;
    const { v } = r;
    if (game.time > r.up + 0.15 && !v.flying && !v.slams) {
      // down beside them, or on what they have at home
      if (!this.again(r)) r.till = game.time;
      return;
    }
    if (r.fell || v.slams) {
      r.fell = true;
      return;
    }
    const left = r.down - game.time;
    if (!r.on?.alive) r.on = left > LOOKS ? this.after(r, this.bout.tricks.way(v)) : null;
    const [wx, wy] = this.goal(r, left);
    const [ax, ay] = [wx - v.vx, wy - v.vy];
    const k = Math.min(1, (AIMS.turns * dt) / (Math.hypot(ax, ay) || 1));
    [v.vx, v.vy] = [v.vx + ax * k, v.vy + ay * k];
    if (left <= 0 && v.up > 12) {
      v.slams = v.up;
      v.dives = true;
      r.fell = true;
    }
  }

  /** Which way it should go by now, and how fast: to be on somebody as it comes down, or where one points. */
  private goal({ v, on }: Bounces, left: number): readonly [x: number, y: number] {
    if (!on) {
      const way = this.bout.tricks.way(v);
      const fast = Math.max(AGAIN.on, v.speed);
      return [Math.cos(way) * fast, Math.sin(way) * fast];
    }
    const t = Math.max(0.12, left + 0.2);
    const [dx, dy] = [on.x + on.vx * t - v.x, on.y + on.vy * t - v.y];
    const far = Math.hypot(dx, dy) || 1;
    const fast = Math.min(AIMS.fast, far / t);
    return [(dx / far) * fast, (dy / far) * fast];
  }

  protected override ends(r: Bounces): void {
    super.ends(r);
    r.v.springs = false;
  }

  /** The same button once more, or JUMP, has it come down at once. */
  hands(v: Vehicle, c: Controls): Controls {
    const r = this.of(v);
    return r && c.big && this.game.time > r.up + 0.3 ? { ...c, jump: true } : c;
  }

  /** The spring hangs under it, and whoever it goes for has a ring about them that draws in: who it is
   * for sees it, and whose it is. */
  draw(r: Renderer): void {
    const { game, gear } = this;
    const { me, time, world } = game;
    for (const b of this.all) {
      const age = time - b.up;
      gear.coil(r, game.shown(b.v), b.fell ? 0.1 : this.long(age));
      const { on, v } = b;
      if (!on?.alive || (v !== me && on !== me)) continue;
      const { x, y } = on === me ? game.shown() : on;
      const k = Math.min(1, age / (b.down - b.up));
      ring(r, gear.piece('target'), [x, y, world.height(x, y)], k, time, RING);
    }
  }

  /** How far the coil is out, 0 to 1: it is long as it leaves the ground, and swings after. */
  private long(age: number): number {
    return age < 0.12 ? age / 0.12 : 0.35 + 0.3 * Math.exp(-age * 3) * Math.cos(age * 22);
  }
}
