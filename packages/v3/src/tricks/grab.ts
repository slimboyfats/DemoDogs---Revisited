import type { Renderer } from '../engine/renderer';
import { bang } from '../fx/arena';
import { jets } from '../fx/tricks';
import type { Game } from '../game/game';
import { bump } from '../game/touching';
import type { Controls, Vehicle } from '../game/vehicle';
import type { Coming } from '../game/wonder';
import { turn } from '../world/course';
import { blow, open, type Blow } from './blow';
import type { Gear } from './gear';
import { leads, seeks } from './seeks';
import { Lasting, type Run } from './trick';

/** Its jets take it to somebody: for so many seconds at the most, that fast; no further off than that and no
 * further beside the way a thumb points. */
const GOES = { lasts: 0.65, fast: 660, far: 400, off: 1.1, up: 80 } as const;
/** How near it has to get to have hold of them: so much more than touching, and so much higher or lower. */
const TAKES = { more: 20, higher: 60 } as const;
/** Up they go, in so many seconds and that high over the ground; it turns with them to where a thumb points,
 * and lets go after so many. A jump frees them, no sooner than so. */
const HOLDS = { lasts: 0.85, lifts: 0.22, up: 86, frees: 0.2 } as const;
/** What comes of it for them, and for whoever they are thrown at. */
const THROWS: Blow = {
  part: 0.35,
  least: 28,
  hard: 340,
  spoils: 0.8,
  off: 590,
  up: 215,
  harm: 0.35,
};
const BOWLS: Blow = { part: 0.26, least: 18, hard: 300, spoils: 0.8, off: 380, up: 150, harm: 0.2 };
/** For how many seconds whoever was thrown knocks others over. */
const FLIES = 0.8;
/** How much of it is there again at once if it got hold of nobody. */
const BACK = 0.5;

interface Grabs extends Run {
  /** Whom it goes for; and whom it has, since when, and where from. */
  readonly to: Vehicle | null;
  on: {
    readonly o: Vehicle;
    readonly at: number;
    readonly from: readonly [number, number, number];
  } | null;
}

interface Thrown {
  readonly o: Vehicle;
  readonly by: Vehicle;
  readonly a: number;
  readonly till: number;
  readonly met: Set<Vehicle>;
}

/** A mech has arms: it leaps at somebody, lifts them over its head, and throws them where it is pointed;
 * whoever stands there is knocked over. */
export class Grab extends Lasting<Grabs> {
  private thrown: Thrown[] = [];

  constructor(
    game: Game,
    private readonly gear: Gear,
  ) {
    super(game);
  }

  lets(v: Vehicle): void {
    const { game } = this;
    const { time } = game;
    const way = game.bout!.tricks.way(v);
    this.all.push({
      v,
      at: time,
      till: time + GOES.lasts,
      to: seeks(game, v, way, GOES),
      on: null,
    });
    v.vz = Math.max(v.vz, GOES.up);
    v.z += 2;
    game.noise('jump', v.x, v.y, v === game.me ? 1 : 0.8);
    game.noise('boost', v.x, v.y, v === game.me ? 1 : 0.7);
  }

  /** On its way it goes where that one is; and with somebody up there as fast as ever, wherever a thumb
   * points. */
  hands(v: Vehicle, c: Controls): Controls {
    const r = this.of(v);
    if (!r) return c;
    const own = { ...c, gas: 1, brake: false, jump: false, boost: false };
    if (r.on || !r.to) return own;
    return { ...own, want: leads(v, r.to, GOES.fast)[0] };
  }

  has(v: Vehicle): boolean {
    return this.all.some(({ on }) => on?.o === v);
  }

  override step(dt: number): void {
    this.thrown = this.thrown.filter(({ o, till }) => this.game.time < till && o.alive);
    super.step(dt);
  }

  protected goes(r: Grabs): void {
    if (r.on) this.holds(r, r.on);
    else this.flies(r);
  }

  private flies(r: Grabs): void {
    const { game } = this;
    const { v, to } = r;
    const [a, far] = to?.alive ? leads(v, to, GOES.fast) : [v.a, Infinity];
    const fast = Math.min(GOES.fast, Math.max(200, far * 9));
    [v.vx, v.vy] = [Math.cos(a) * fast, Math.sin(a) * fast];
    if (game.fx.seen(v.x, v.y)) jets(game.fx, game.shown(v));
  }

  private holds(r: Grabs, { o, at, from }: NonNullable<Grabs['on']>): void {
    const { game } = this;
    const { v } = r;
    const age = game.time - at;
    if (!o.alive || o.taken) {
      this.drops(r);
      return;
    }
    if (o.vz > 100 && age > HOLDS.frees) {
      this.drops(r);
      return;
    }
    const k = Math.min(1, age / HOLDS.lifts);
    const up = v.z + HOLDS.up * k * (2 - k);
    const s = 1 - k * k;
    [o.x, o.y] = [v.x + from[0] * s, v.y + from[1] * s];
    o.z = up + from[2] * s;
    o.a = v.a + turn(v.a, o.a);
    // round it goes up there, faster and faster
    o.a += 0.02 + 0.05 * k;
    [o.vx, o.vy, o.vz, o.spin] = [v.vx, v.vy, 0, 0];
    o.reels = Math.max(o.reels, 0.1);
    [o.hops, o.flying] = [2, false];
    v.heaves = k;
  }

  /** Whoever it had is gone. */
  private drops(r: Grabs): void {
    this.thrown.push(this.sent(r, r.on!.o, 0.5));
    r.on = null;
    r.till = this.game.time;
  }

  private sent({ v }: Grabs, o: Vehicle, secs: number): Thrown {
    const { game } = this;
    const a = game.bout!.tricks.way(v);
    return { o, by: v, a, till: game.time + secs, met: new Set([v]) };
  }

  protected override ends(r: Grabs): void {
    const { game } = this;
    const { v, on } = r;
    super.ends(r);
    v.heaves = 0;
    if (!on) {
      if (v.alive && r.to !== null) game.bout!.tricks.gives(v, BACK);
      return;
    }
    if (!v.alive || !on.o.alive) return;
    const sent = this.sent(r, on.o, FLIES);
    this.thrown.push(sent);
    v.heaves = -0.6;
    blow(game, v, on.o, THROWS, sent.a);
    game.noise('swing', v.x, v.y, v === game.me || on.o === game.me ? 1 : 0.7);
  }

  meets(a: Vehicle, b: Vehicle): boolean {
    if (this.thrown.some((t) => this.bowls(t, a, b) || this.bowls(t, b, a))) return true;
    return this.all.length > 0 && (this.takes(a, b) || this.takes(b, a));
  }

  /** Whoever was thrown knocks over whom they meet, and nothing of it is done to them or to who threw
   * them. */
  private bowls({ o, by, a, met }: Thrown, v: Vehicle, other: Vehicle): boolean {
    if (v !== o) return false;
    if (met.has(other)) return other === by;
    const { game } = this;
    if (!open(game, by, other) || !bump(v, other, TAKES.higher, TAKES.more)) return false;
    met.add(other);
    blow(game, by, other, BOWLS, a);
    game.noise('pins', other.x, other.y, by === game.me ? 1 : 0.6);
    return true;
  }

  private takes(v: Vehicle, o: Vehicle): boolean {
    const r = this.of(v);
    if (!r) return false;
    const { game } = this;
    if (r.on) return r.on.o === o;
    if (!open(game, v, o)) return false;
    const t = bump(v, o, TAKES.higher, TAKES.more);
    if (!t) return false;
    r.on = { o, at: game.time, from: [o.x - v.x, o.y - v.y, o.z - v.z] };
    r.till = game.time + HOLDS.lasts;
    const mine = v === game.me || o === game.me;
    game.noise('clang', t.x, t.y, mine ? 1 : 0.6);
    game.noise('punch', t.x, t.y, mine ? 1 : 0.6);
    game.fx.jolt(t.x, t.y, 5);
    if (game.fx.seen(t.x, t.y)) bang(game.fx, t.x, t.y, t.z + 10, 0.8);
    if (mine) {
      game.felt = 1;
      game.stalls(0.06);
    }
    return true;
  }

  /** It is about to have hold of one, or one can still get off. */
  comes(v: Vehicle): Coming | null {
    for (const { v: by, to, on } of this.all) {
      const { x, y } = by;
      if (on?.o === v) return { x, y, in: this.game.world.air.slams ? 9 : 0.3 };
      if (!on && to === v)
        return { x, y, in: Math.hypot(v.x - x, v.y - y) / GOES.fast, stays: true };
    }
    return null;
  }

  draw(r: Renderer): void {
    const { game, gear } = this;
    for (const { v } of this.all) gear.wears(r, 'throw', game.shown(v), game.time);
  }

  override *print(): Generator<number> {
    yield* super.print();
    for (const { on } of this.all) yield on ? this.game.who(on.o) : -1;
  }
}
