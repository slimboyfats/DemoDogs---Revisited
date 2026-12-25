import { M } from '../engine/materials';
import type { Renderer } from '../engine/renderer';
import { clap } from '../fx/arena';
import { flares, stings } from '../fx/tricks';
import type { Game } from '../game/game';
import { bump } from '../game/touching';
import type { Controls, Vehicle } from '../game/vehicle';
import type { Coming } from '../game/wonder';
import { turn } from '../world/course';
import { blow, open, type Blow } from './blow';
import type { Gear } from './gear';
import { leads, seeks } from './seeks';
import { Lasting, type Run } from './trick';

/** How many darts it makes at one go, how fast they are, and for how many seconds one goes on at the most;
 * how long it draws breath before the first of them, which is seen, and before each of the others; and whom
 * they go for: no further off, and no further beside the way a thumb points. */
const DARTS = {
  all: 3,
  fast: 680,
  lasts: 0.34,
  winds: 0.16,
  rests: 0.13,
  far: 480,
  off: 0.75,
} as const;
/** So far behind somebody it stops, once it is through. */
const BEYOND = 70;
/** What comes of it for whoever is in its way: they are flung `aside` of it, in radians. */
const BLOW: Blow = { part: 0.21, least: 14, hard: 300, spoils: 0.8, off: 320, up: 125, harm: 0.12 };
const ASIDE = 1;
/** How near it has to come to somebody: so much more than touching, and so much higher up or lower down. */
const TAKES = { more: 12, higher: 34 } as const;

interface Stings extends Run {
  /** How many it has made, until when the one goes on that it is at, and which way that goes. */
  n: number;
  flies: number;
  a: number;
  /** Whom that is meant for, and whom it has been through. */
  on: Vehicle | null;
  readonly met: Set<Vehicle>;
}

/** The sting of a wasp: it darts off three times, each time at whoever is most nearly where it is pointed,
 * and right through them. */
export class Darts extends Lasting<Stings> {
  constructor(
    game: Game,
    private readonly gear: Gear,
  ) {
    super(game);
  }

  lets(v: Vehicle): void {
    const { game } = this;
    const { all, lasts, winds, rests } = DARTS;
    const { time } = game;
    this.all.push({
      v,
      at: time,
      till: time + winds + all * (lasts + rests),
      n: 0,
      flies: time + winds - rests,
      a: v.a,
      on: seeks(game, v, game.bout!.tricks.way(v), DARTS),
      met: new Set(),
    });
    game.noise('charge', v.x, v.y, v === game.me ? 0.9 : 0.7);
  }

  /** Whether one is on its way now, not between two of them. */
  private darting({ n, flies }: Stings): boolean {
    return n > 0 && this.game.time < flies;
  }

  hands(v: Vehicle, c: Controls): Controls {
    const r = this.of(v);
    if (!r) return c;
    const gas = { ...c, gas: 1, brake: false, boost: false, jump: false };
    return this.darting(r) ? { ...gas, want: r.a } : gas;
  }

  protected goes(r: Stings): void {
    const { game } = this;
    const { v } = r;
    if (this.darting(r)) {
      // a wall has stopped it
      if (v.speed < DARTS.fast * 0.45) r.flies = game.time;
      stings(game.fx, game.shown(v), this.n);
    } else if (game.time < r.flies + DARTS.rests) return;
    else if (r.n >= DARTS.all) r.till = game.time;
    else this.darts(r);
  }

  private darts(r: Stings): void {
    const { game } = this;
    const { v } = r;
    const way = game.bout!.tricks.way(v);
    const { fast, lasts } = DARTS;
    r.on = seeks(game, v, way, DARTS);
    const [a, far] = r.on ? leads(v, r.on, fast) : [way, Infinity];
    r.n++;
    r.a = v.a = a;
    r.flies = game.time + Math.min(lasts, Math.max(lasts * 0.6, (far + BEYOND) / fast));
    r.met.clear();
    v.spin = 0;
    v.reels = 0;
    [v.vx, v.vy] = [Math.cos(a) * fast, Math.sin(a) * fast];
    const s = game.shown(v);
    const back = s.spec.hull.long;
    const [x, y] = [s.x - Math.cos(a) * back, s.y - Math.sin(a) * back];
    clap(game.fx, x, y, s.z + 12, a, v.vx, v.vy);
    game.noise('boost', v.x, v.y, v === game.me ? 1 : 0.7);
    game.fx.jolt(v.x, v.y, 2);
  }

  /** It goes through all who are against it, whether that does anything to them or not. */
  meets(a: Vehicle, b: Vehicle): boolean {
    if (!this.all.length || !this.game.foes(a, b)) return false;
    const [p, q] = [this.of(a), this.of(b)];
    if (p) this.pierces(p, b);
    if (q) this.pierces(q, a);
    return p !== undefined || q !== undefined;
  }

  private pierces(r: Stings, o: Vehicle): void {
    const { game } = this;
    const { v, met } = r;
    if (!this.darting(r) || met.has(o) || !open(game, v, o)) return;
    if (!bump(v, o, TAKES.higher, TAKES.more)) return;
    met.add(o);
    // to the side of its way they are on
    const side = turn(r.a, Math.atan2(o.y - v.y, o.x - v.x)) < 0 ? -1 : 1;
    const { vx, vy } = v;
    blow(game, v, o, BLOW, r.a + side * ASIDE);
    [v.vx, v.vy] = [vx, vy];
    game.noise('cut', o.x, o.y, v === game.me || o === game.me ? 0.9 : 0.5);
  }

  /** It is about to be there: where from, and in how many seconds. */
  comes(v: Vehicle): Coming | null {
    for (const r of this.all) {
      if (r.on !== v || r.met.has(v) || !open(this.game, r.v, v)) continue;
      const { x, y } = r.v;
      const waits = Math.max(0, r.flies + DARTS.rests - this.game.time);
      const far = Math.max(0, Math.hypot(v.x - x, v.y - y) - 50) / DARTS.fast;
      return { x, y, in: far + (this.darting(r) ? 0 : waits) };
    }
    return null;
  }

  draw(r: Renderer): void {
    const { game } = this;
    for (const { v } of this.all) {
      const is = game.shown(v);
      this.gear.wears(r, 'darts', is, game.time);
      flares(r, is, [is.spec.hull.long + 40, 0, 12], M.petalYellow, game.time);
    }
  }

  override *print(): Generator<number> {
    yield* super.print();
    for (const { n, flies, a } of this.all) {
      yield n;
      yield flies;
      yield a;
    }
  }
}
