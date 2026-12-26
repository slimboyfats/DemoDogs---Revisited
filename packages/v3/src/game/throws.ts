import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { bang } from '../fx/arena';
import { trails } from '../fx/arsenal';
import { catches, great, line } from '../fx/throws';
import { turn } from '../world/course';
import type { Home } from '../world/pitch';
import type { Solid } from '../world/solid';
import type { Bout, Hit } from './bout';
import type { Game } from './game';
import { FULL, type Away } from './load';
import type { Planet } from './planet';
import { EDGE } from './scrap';
import type { Vehicle } from './vehicle';
import type { Coming } from './wonder';

/** With fewer cubes than that on it a flip is only a flip. More of them: one throws less often. */
export const LEAST = 60;
/** How it flies: so fast and so far with hardly anything in it, and with `heavy` cubes and more. The
 * further it goes, the safer the way home is: turn that down before anything else. As it is, all of
 * them get home from the white line about a dome (`lined` in world/pitch.ts), and few from beyond. */
export const FLIES = { fast: 1000, far: 700, heavy: 900, slow: 800, near: 480 } as const;
/** Whom it is for: whoever is no further beside the way of the flip than that, in radians; and by how
 * much it comes round after them on its way, in radians a second. More of that: harder to get away from. */
const AIMS = { off: 0.5, turns: 1.5 } as const;
/** How high over the ground its lower side is, how fast it gets down there or up to what hangs in a dome,
 * and how fast it goes over and over. */
const HIGH = { over: 3, climbs: 420, rolls: 8.5 } as const;
/** What it does to whoever it strikes: as many come off them as it is of, but no more than such a part
 * of theirs, and so many more; how hard those fly, and what part of them is for whoever let it go. */
const HITS = { most: 0.6, least: 20, hard: 300, spoils: 0.85 } as const;
/** How hard they are thrown on and up, and what their frame has of it: by a small one, and how much more by
 * one of `heavy` cubes. */
const BLOWS = { on: 330, up: 105, harm: 0.1, more: 0.7, heavy: 700 } as const;
/** Whoever is that far off the ground has it go by under them. */
const JUMPED = 22;
/** How big a lump it has out of what stands there, in parts of its own size, what is left of its speed
 * after that, or after something that only lay about, and how slow it gets at the most; and for how many
 * seconds it has no more of the same. */
const LUMP = {
  ...{ part: 0.62, least: 14, most: 26 },
  ...{ slows: 0.86, light: 0.96, still: 540, again: 0.13 },
} as const;
/** How many it has out of what others have brought home: such a part of what it is of, up to `most`; how
 * deep it goes in there, and how wide a hole that makes, in parts of its own size. */
const RAIDS = { part: 0.8, most: 260, deep: 1.1, wide: 1.5 } as const;
/** Back to whoever it is of: so fast, but within so many seconds; how far to the side and up it swings on its
 * way, by how far it is. The longer that takes the sooner somebody else has hold of it, and the longer one
 * is bare; up no higher than somebody on the ground gets at it. */
const BACK = { fast: 600, least: 0.55, most: 1.3, side: 0.2, up: 0.04 } as const;
/** Whoever is against that one and gets hold of it on its way back has such a part of it. That is what one
 * risks with a throw: less of it, and one throws at any time. */
const GRABS: Hit = { part: 0.45, least: 15, hard: 120, spoils: 1 };
/** Seconds it takes until they have all come together, as they are let go. */
const GATHERS = 0.13;
/** How much bigger than on a vehicle its cubes are, and how big the whole of it gets at the most. */
const SWELLS = { much: 1.7, most: 74 } as const;
/** How closely the way back is looked at, in seconds. */
const PASS = { step: 0.07 } as const;
/** Nobody who drives has two of those thrown at them by those nobody drives within so many seconds; each for
 * themselves all the others would. Fewer: one is thrown about for more of a round. */
const SPARES = { teams: 6, alone: 9 } as const;
/** Its blocks go on so fast at the most towards what hangs in the dome once it is in there. */
const HOMES = 240;
/** Told of as one that came from afar, from so many on. */
const LONG = 100;

const clamp = (v: number, by: number): number => Math.max(-by, Math.min(by, v));

/** Where one that comes back goes by, and in how many seconds. */
export interface Pass {
  readonly t: Throw;
  readonly at: Vec3;
  readonly in: number;
}

/** One that nobody drives is up there and means somebody who does: since when, and when it lets go. */
interface Winds {
  readonly on: Vehicle;
  readonly from: number;
  readonly at: number;
}

/** Whom or what one of them is for: somebody, what others have at home, or one's own. */
type For = Vehicle | Planet | Home;
const drives = (on: For): on is Vehicle => 'load' in on;

/**
 * All that one carried, as one great cube on its way: so many small ones side by side, in layers. It is
 * still theirs, so it counts as it did, and what is done to them is done to this.
 */
export class Throw implements Away {
  n = 0;
  readonly m: Uint8Array;
  readonly own: Uint8Array;
  x = 0;
  y = 0;
  z = 0;
  /** Seconds since it was let go, and how far over it has gone. */
  t = 0;
  spin = 0;
  /** How far it goes yet. */
  left: number;
  /** How much of its way back is behind it, 0 to 1, or -1 as long as it flies out; how many seconds
   * that takes, where it turned, and to which side it swings. */
  back = -1;
  takes = 1;
  from: Vec3 = [0, 0, 0];
  side = 1;
  /** Those it is done with: whoever it struck, whoever has had some of it, and when it may have
   * more of what stands there. */
  readonly past = new Set<Vehicle>();
  readonly spares = new Map<Solid, number>();
  /** How far beside its place it is shown, less and less: it leaves a vehicle that is shown where
   * it will be. */
  offX = 0;
  offY = 0;
  /** Where each of them was on the vehicle, seen from the middle of this. */
  readonly was: Float32Array;

  constructor(
    readonly by: Vehicle,
    /** How many they were. */
    readonly big: number,
    public a: number,
    public fast: number,
    far: number,
    readonly on: For | null,
  ) {
    [this.m, this.own] = [new Uint8Array(big), new Uint8Array(big)];
    this.was = new Float32Array(Math.min(FULL, big) * 3);
    this.left = far;
  }

  /** How many of them there are to a side: as much like a cube as so many can be. */
  get sides(): readonly [long: number, wide: number, high: number] {
    const n = Math.max(1, Math.min(FULL, this.n));
    let s = 1;
    while (s * s * s < n) s++;
    if (s * (s - 1) * (s - 1) >= n) return [s, s - 1, s - 1];
    return s * s * (s - 1) >= n ? [s, s, s - 1] : [s, s, s];
  }

  /** How big each of them is to be seen now. */
  get each(): number {
    const [long] = this.sides;
    return Math.min(EDGE * SWELLS.much, SWELLS.most / long);
  }

  /** How far it reaches from its middle. */
  get r(): number {
    return (this.sides[0] * this.each) / 2;
  }

  /** Where in the world one of them is: `great` in fx/throws.ts is the same sum for all of them. */
  at(n: number): [number, number, number] {
    const { sides, each } = this;
    const [long, wide, high] = sides;
    const k = n % FULL;
    const u = ((k % long) - (long - 1) / 2) * each;
    const v = ((Math.floor(k / long) % wide) - (wide - 1) / 2) * each;
    const w = (Math.floor(k / long / wide) - (high - 1) / 2) * each;
    const [c, s] = [Math.cos(this.a), Math.sin(this.a)];
    const [d, e] = [Math.cos(this.spin), Math.sin(this.spin)];
    const on = d * u + e * w;
    return [this.x + c * on - s * v, this.y + s * on + c * v, this.z - e * u + d * w];
  }
}

/**
 * Whoever carries a pile and flips turns their magnet over as well: all of it flies off that way, as one
 * great cube, and they are bare and light. It strikes whoever is in its way, goes through what stands
 * there, knocks pieces out of what others have at home, or is home itself; and then the magnet has it back.
 * On its way out it is a blow, on its way back it can be had: whoever is against that one and gets hold of
 * it has a good part of it, and whatever strikes that one or goes off beside it breaks some off.
 */
export class Throws {
  readonly all: Throw[] = [];
  /** How often whoever drives here did it: only to be read. */
  mine = 0;
  /** When somebody who drives last had one thrown at them by one whom nobody does. */
  private readonly at = new WeakMap<Vehicle, number>();
  /** Those who are about to do that, who are seen to do it. */
  private readonly winding = new Map<Vehicle, Winds>();

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {}

  /** `?throws=none` is for whoever plays by themselves: friends have to have one and the same round. */
  private get none(): boolean {
    const { game } = this;
    return (!game.flings || game.lacks('throw')) && !game.party;
  }

  /** Whether one would let go of what it has if it flipped now, and it would flip: where JUMP slams, as
   * on the moon or on a big bounce (tricks/spring.ts), it does not. */
  may(v: Vehicle): boolean {
    const { load } = v;
    // whatever has hold of one says what the button does then
    if (this.none || !load || load.out || load.on < LEAST || v.taken) return false;
    const slams = v.springs || this.game.world.air.slams;
    return v.strong && !slams && !this.bout.domed(v, v.x, v.y);
  }

  /** Whether one that nobody drives may throw at somebody now. */
  spares(v: Vehicle): boolean {
    const rests = this.bout.teams ? SPARES.teams : SPARES.alone;
    return !v.driven || this.game.time > (this.at.get(v) ?? -rests) + rests;
  }

  /** One that nobody drives is about to throw at somebody who does, in so many seconds. */
  winds(by: Vehicle, on: Vehicle, secs: number): void {
    const { time, me } = this.game;
    this.winding.set(by, { on, from: time, at: time + secs });
    this.at.set(on, time);
    this.game.noise('winds', by.x, by.y, on === me ? 1 : 0.4);
  }

  /** How far one flies that so many are in. */
  static far(n: number): number {
    return FLIES.far + (FLIES.near - FLIES.far) * Math.min(1, n / FLIES.heavy);
  }

  /** One flips: all it has on it goes that way. */
  lets(by: Vehicle): void {
    const { game, bout } = this;
    const load = by.load!;
    if (this.none || load.out || load.on < LEAST || !by.fierce || bout.domed(by, by.x, by.y))
      return;
    const n = load.on;
    const fast = FLIES.fast + (FLIES.slow - FLIES.fast) * Math.min(1, n / FLIES.heavy);
    const far = Throws.far(n);
    const { a, on } = this.aims(by, by.turnsOver, far, fast);
    const t = new Throw(by, n, a, fast, far, on);
    [t.x, t.y, t.z] = [by.x, by.y, by.z + by.spec.mid + load.box[3] * 0.4];
    for (let k = 0; k < t.was.length; k += 3) {
      const [x, y, z] = load.place(by, k / 3);
      [t.was[k], t.was[k + 1], t.was[k + 2]] = [x - t.x, y - t.y, z - t.z];
    }
    load.lets(t);
    if (by === game.me) {
      const [px, py] = game.ahead.at(by.x, by.y);
      [t.offX, t.offY] = [px - by.x, py - by.y];
    }
    this.all.push(t);
    if (on && drives(on) && !by.driven) this.at.set(on, game.time);
    game.noise('throw', by.x, by.y, by === game.me ? 1 : 0.6, 1 - Math.min(1, n / FLIES.heavy));
    if (by !== game.me) return;
    this.mine++;
    [game.fx.shake, game.felt] = [game.fx.shake + 2.5, Math.max(game.felt, 0.6)];
  }

  /** Where one goes that is let go that way: to whoever is about there and will be as it gets there, home,
   * or to what the others have there; else straight on. */
  private aims(
    by: Vehicle,
    way: number,
    far: number,
    fast: number,
  ): { readonly a: number; readonly on: For | null } {
    const { game, bout } = this;
    let best: { a: number; on: For | null } = { a: way, on: null };
    let least: number = AIMS.off;
    const weigh = (on: For, x: number, y: number, room: number): void => {
      const [dx, dy] = [x - by.x, y - by.y];
      if (Math.hypot(dx, dy) > far + room) return;
      const a = Math.atan2(dy, dx);
      const off = Math.abs(turn(way, a));
      if (off < least) [least, best] = [off, { a, on }];
    };
    const h = bout.home(by);
    if (h) weigh(h, h.x, h.y, h.r * 0.7);
    for (const p of bout.planets) if (p.k !== by.team && p.alive) weigh(p, p.x, p.y, p.r);
    for (const o of game.vehicles) {
      if (!bout.foes(by, o) || !o.alive || o.safe > 0 || bout.housed(o, o.x, o.y)) continue;
      const t = Math.hypot(o.x - by.x, o.y - by.y) / fast;
      weigh(o, o.x + o.vx * t, o.y + o.vy * t, o.spec.hull.long);
    }
    return best;
  }

  /** The one that is on its way to a vehicle, or will be: where it is, and in how many seconds it is there. */
  comes(v: Vehicle): Coming | null {
    let [x, y, soon] = [0, 0, Infinity];
    const { hull } = v.spec;
    for (const t of this.all) {
      if (t.back >= 0 || t.on !== v || t.past.has(v)) continue;
      const far = Math.hypot(v.x - t.x, v.y - t.y) - hull.long - t.r;
      const s = Math.max(0, far) / t.fast;
      if (s < soon) [x, y, soon] = [t.x, t.y, s];
    }
    for (const [by, { on, at }] of this.winding) {
      if (on !== v) continue;
      const far = Math.hypot(v.x - by.x, v.y - by.y) - hull.long;
      const s = at - this.game.time + Math.max(0, far) / FLIES.fast;
      if (s < soon) [x, y, soon] = [by.x, by.y, s];
    }
    return soon < Infinity ? { x, y, in: soon } : null;
  }

  step(dt: number): void {
    const { all, winding, game } = this;
    for (const t of [...all]) if (!this.goes(t, dt)) all.splice(all.indexOf(t), 1);
    // it has let go, or will not any more
    for (const [by, { at }] of winding)
      if (!by.alive || by.load!.out || by.reels > 0 || game.time > at + 0.1) winding.delete(by);
  }

  /** So many seconds on for one of them; whether it still is one after that. */
  private goes(t: Throw, dt: number): boolean {
    // nothing is left of it, or whoever it is of was blown up: what is left then goes on with them
    if (!t.by.alive || t.by.load?.out !== t) return false;
    t.t += dt;
    t.spin = (t.spin + HIGH.rolls * dt) % (Math.PI * 2);
    // the time is up: it only comes back
    if (this.bout.over && t.back < 0) this.turns(t);
    return t.back < 0 ? this.out(t, dt) : this.comesBack(t, dt);
  }

  // ---- out it strikes

  private out(t: Throw, dt: number): boolean {
    const { game, bout } = this;
    const { on } = t;
    let high = game.world.surface(t.x, t.y) + HIGH.over + t.r;
    if (on) {
      const far = Math.hypot(on.x - t.x, on.y - t.y);
      if (drives(on)) {
        const s = far / t.fast;
        const off = turn(t.a, Math.atan2(on.y + on.vy * s - t.y, on.x + on.vx * s - t.x));
        if (on.alive && !t.past.has(on) && Math.abs(off) < 1) t.a += clamp(off, AIMS.turns * dt);
      } else if (far > t.r) t.a = Math.atan2(on.y - t.y, on.x - t.x);
      // what hangs in a dome is higher up
      if (!drives(on)) high = Math.max(high, this.hangs(t.by, on));
    }
    const go = Math.min(t.left, t.fast * dt);
    const [c, s] = [Math.cos(t.a), Math.sin(t.a)];
    t.x += c * go;
    t.y += s * go;
    t.z += clamp(high - t.z, HIGH.climbs * dt);
    t.left -= go;
    [t.offX, t.offY] = [t.offX * 0.86, t.offY * 0.86];
    if (this.home(t)) return false;
    const met = this.meets(t, c, s);
    if (t.by.load?.out !== t) return false;
    if (met || t.left <= 0 || bout.arena.inside(t.x, t.y) < t.r) this.turns(t);
    return true;
  }

  /** How high up the middle of that is which a side has at home. */
  private hangs(by: Vehicle, on: Planet | Home): number {
    return 'high' in on ? on.high : this.bout.planets[by.team]!.high;
  }

  /** It is in the dome of whoever threw it: all of it is home. */
  private home(t: Throw): boolean {
    const { game, bout } = this;
    const { by, n } = t;
    if (!bout.domed(by, t.x, t.y, t.r + 20)) return false;
    bout.crossed(by.team, t.x, t.y, t.z);
    const goes = Math.min(t.fast, HOMES);
    bout.stores(by, game.who(by), n, n, Math.cos(t.a) * goes, Math.sin(t.a) * goes);
    bout.bone?.thrown(t);
    if (game.fx.seen(t.x, t.y)) bang(game.fx, t.x, t.y, t.z, 1);
    if (by === game.me && n >= LONG)
      game.news.push({ text: 'LONG SHOT!', big: true, tone: 'good', extra: true });
    return true;
  }

  /** Whether it has struck something that sends it back. */
  private meets(t: Throw, c: number, s: number): boolean {
    const { game, bout } = this;
    const { by, x, y, z, r } = t;
    for (const v of game.vehicles) {
      if (!bout.foes(by, v) || !v.alive || v.safe > 0 || t.past.has(v)) continue;
      if (v.up > JUMPED || !this.touches(t, v)) continue;
      t.past.add(v);
      if (bout.housed(v, v.x, v.y)) continue;
      // off a bubble it only bounces (tricks/bubble.ts)
      if (!bout.tricks.shields(v)) this.strikes(t, v, c, s);
      return true;
    }
    game.arms.missiles.shaken(x, y, z, r + 10);
    // what runs on rails or sails about is nothing that stands there: that feels it as it does a blast
    bout.great?.blown?.(x, y, z, r, by);
    let stops = false;
    game.world.near(x, y, r * 0.8, (o) => {
      if (this.breaks(t, o, c, s)) stops = true;
    });
    return this.raids(t) || stops;
  }

  /** What others have brought home is in its way: it goes in as deep as it is big, and a piece of that
   * is out. */
  private raids(t: Throw): boolean {
    const { x, y, z, r, by } = t;
    const most = Math.min(RAIDS.most, Math.ceil(t.n * RAIDS.part));
    for (const p of this.bout.planets) {
      if (p.k === by.team || !p.alive) continue;
      const [dx, dy, dz] = [p.x - x, p.y - y, p.high - z];
      const far = Math.hypot(dx, dy, dz) || 1;
      if (far > p.r + r * 0.6) continue;
      const k = Math.min(1, (r * RAIDS.deep) / far);
      this.bout.scrap.grabs(x + dx * k, y + dy * k, z + dz * k, r * RAIDS.wide, most, by);
      this.thuds(t, 1);
      return true;
    }
    return false;
  }

  private touches(t: Throw, v: Vehicle): boolean {
    const { long, wide, high } = v.spec.hull;
    if (t.z + t.r < v.z || t.z - t.r > v.z + Math.max(high, v.load!.box[3])) return false;
    const [dx, dy] = [t.x - v.x, t.y - v.y];
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const [u, w] = [Math.abs(dx * c + dy * s) - long, Math.abs(dy * c - dx * s) - wide];
    return Math.max(u, w) < t.r * 0.9 + v.load!.reach * 0.4;
  }

  private strikes(t: Throw, v: Vehicle, c: number, s: number): void {
    const { game, bout } = this;
    const { by, x, y, z } = t;
    const had = Math.max(1, v.load!.n);
    const part = Math.min(HITS.most, t.n / had) * bout.debts.settles(by, v);
    bout.hits(v, by, { ...HITS, part }, x, y, z);
    bout.pays(by, v, Math.floor(had * part));
    const much = Math.sqrt(v.spec.mass);
    const hard = 1 + BLOWS.more * Math.min(1, t.n / BLOWS.heavy);
    v.knock(x, y, c * BLOWS.on * hard * much, s * BLOWS.on * hard * much);
    v.toss((BLOWS.up * hard) / much, (game.roll() - 0.5) * 4, (game.roll() - 0.5) * 6);
    game.scrape(v, x, y, v.z + v.spec.mid, 6, c * 120, s * 120);
    this.thuds(t, 1);
    if (game.fx.seen(x, y)) bang(game.fx, v.x, v.y, v.z + 14, 0.8 + 0.5 * hard);
    if (v === game.me || by === game.me) {
      game.felt = 1;
      game.stalls(0.07);
    }
    if (v === game.me) game.fx.shake += 7;
    game.harm(v, BLOWS.harm * hard, by);
  }

  /** Something that stands in its way: it goes through, unless that is too much for it. */
  private breaks(t: Throw, o: Solid, c: number, s: number): boolean {
    const { game, bout } = this;
    const { x, y, z, r, by } = t;
    const { hold, bursts, snaps, tough, launches } = o.model.kind;
    if (hold === 'none' || o.gone || bout.rim(o) || o.top < z - r) return false;
    if ((t.spares.get(o) ?? 0) > game.time) return false;
    t.spares.set(o, game.time + (tough || launches ? 1 : LUMP.again));
    o.by = game.who(by);
    [o.blowX, o.blowY] = [c * 420, s * 420];
    this.thuds(t, 0.45);
    if (launches || tough) {
      game.ruins.batter(o, launches ? 1 : tough! / 8, by);
      return true;
    }
    const light = bursts || hold === 'loose' || hold === 'soft';
    t.fast = Math.max(LUMP.still, t.fast * (light ? LUMP.light : LUMP.slows));
    if (bursts) game.goUp(o, 0.03, by);
    else if (light || snaps) game.ruins.crumble(o);
    else {
      const lump = Math.max(LUMP.least, Math.min(LUMP.most, r * LUMP.part));
      const told = bout.scrap.from(o, x - c * 14, y - s * 14, z, 240);
      if (o.bite(x, y, Math.min(z, o.top), lump, told)) game.mender.mend(o, 'floor');
    }
    return false;
  }

  private thuds({ x, y, z, by }: Throw, loud: number): void {
    const { game } = this;
    game.noise('punch', x, y, by === game.me ? loud : loud * 0.6);
    if (game.fx.seen(x, y)) bang(game.fx, x, y, z, 0.5 + loud * 0.5);
    game.fx.jolt(x, y, 5 * loud);
  }

  // ---- and back it can be had

  private turns(t: Throw): void {
    const { by, x, y, z } = t;
    const far = Math.hypot(by.x - x, by.y - y);
    t.back = 0;
    t.takes = Throws.takes(far);
    t.from = [x, y, z];
    // round the outside of the way it goes, so that it comes in from the side where it is seen
    t.side = turn(by.a, Math.atan2(y - by.y, x - by.x)) < 0 ? -1 : 1;
  }

  /** How many seconds it takes back from so far off. */
  private static takes(far: number): number {
    return Math.max(BACK.least, Math.min(BACK.most, far / BACK.fast));
  }

  /** Where one that turned at `from` is with so much of its way back behind it, if whoever it is of is there
   * by then. */
  private way({ by, side, r }: Throw, from: Vec3, back: number, x: number, y: number): Vec3 {
    // the nearer the faster, as magnets do
    const k = back * (0.35 + 0.65 * back);
    const swings = Math.sin(back * Math.PI);
    const [dx, dy] = [x - from[0], y - from[1]];
    const off = swings * BACK.side * side;
    const to = by.z + by.spec.mid + 10;
    const at = [from[0] + dx * k + dy * off, from[1] + dy * k - dx * off] as const;
    const floor = this.game.world.surface(...at) + HIGH.over + r;
    const up = swings * BACK.up * Math.hypot(dx, dy);
    return [...at, Math.max(Math.min(floor, to + r), from[2] + (to - from[2]) * k) + up];
  }

  /** Where somebody who goes that fast gets hold of what comes back to one of the others, or will in a
   * moment, and how soon: of the one that is there first. */
  passes(v: Vehicle, fast: number): Pass | null {
    let first: Pass | null = null;
    for (const t of this.all) {
      if (!this.bout.foes(v, t.by) || t.past.has(v)) continue;
      const { by, a } = t;
      // as long as nothing is in its way it turns where its way is over
      const out = t.back < 0 ? t.left / t.fast : 0;
      const from: Vec3 = out
        ? [t.x + Math.cos(a) * t.left, t.y + Math.sin(a) * t.left, t.z]
        : t.from;
      const [x, y] = [by.x + by.vx * out, by.y + by.vy * out];
      const takes = out ? Throws.takes(Math.hypot(x - from[0], y - from[1])) : t.takes;
      const [begun, till] = [Math.max(0, t.back), first?.in ?? Infinity];
      for (let s = out + PASS.step; s < Math.min(till, out + (1 - begun) * takes); s += PASS.step) {
        const back = begun + (s - out) / takes;
        const at = this.way(t, from, back, by.x + by.vx * s, by.y + by.vy * s);
        if (Math.hypot(at[0] - v.x, at[1] - v.y) > fast * s + t.r) continue;
        first = { t, at, in: s };
        break;
      }
    }
    return first;
  }

  private comesBack(t: Throw, dt: number): boolean {
    const { game } = this;
    const { by } = t;
    const was = [t.x, t.y] as const;
    t.back = Math.min(1, t.back + dt / t.takes);
    [t.x, t.y, t.z] = this.way(t, t.from, t.back, by.x, by.y);
    const go = Math.hypot(t.x - was[0], t.y - was[1]);
    if (go > 1) t.a = Math.atan2(t.y - was[1], t.x - was[0]);
    if (game.fx.seen(t.x, t.y)) trails(game.fx, t.x, t.y, t.z, this.bout.colour(by));
    this.taken(t);
    if (by.load?.out !== t) return false;
    if (t.back < 1) return true;
    this.lands(t);
    return false;
  }

  /** Whoever is against the one it is of and is where it comes by has a part of it. */
  private taken(t: Throw): void {
    const { game, bout } = this;
    const { by, x, y, z } = t;
    if (by.safe > 0 || bout.over || bout.tricks.shields(by)) return;
    for (const v of game.vehicles) {
      if (!bout.foes(by, v) || !v.alive || v.reels > 0 || t.past.has(v) || !this.touches(t, v))
        continue;
      t.past.add(v);
      bout.hits(by, v, GRABS, x, y, z);
      game.noise('snatch', x, y, 1);
      if (game.fx.seen(x, y)) bang(game.fx, x, y, z, 0.8);
      if (by.load?.out !== t) return;
    }
  }

  /** It is on its vehicle again. */
  private lands(t: Throw): void {
    const { game, bout } = this;
    const { by, n } = t;
    by.load!.lands(by);
    const mine = by === game.me;
    game.noise('catch', by.x, by.y, mine ? 1 : 0.5, 1 - Math.min(1, n / FLIES.heavy));
    if (mine) [game.fx.shake, game.felt] = [game.fx.shake + 1.5, Math.max(game.felt, 0.35)];
    const { x, y, z, vx, vy } = game.shown(by);
    if (game.fx.seen(x, y)) catches(game.fx, x, y, z + 20, vx, vy, bout.colour(by));
  }

  draw(r: Renderer): void {
    const { game, bout } = this;
    for (const t of this.all) {
      const v = game.shown(t.by);
      const light = bout.colour(t.by);
      // on its way back it comes to where that one is shown
      const [ox, oy] =
        t.back < 0 ? [t.offX, t.offY] : [(v.x - t.by.x) * t.back, (v.y - t.by.y) * t.back];
      great(r, t, ox, oy, Math.min(1, t.t / GATHERS), light, game.sides.of(t.by));
      const roof = v.z + v.spec.hull.high * 0.7;
      line(r, [v.x, v.y, roof], [t.x + ox, t.y + oy, t.z], t.r, game.time, light);
      const floor = game.world.surface(t.x, t.y) + 0.15;
      r.pools.shade(t.x + ox, t.y + oy, floor, t.a, t.r, t.r, 10, 0.5);
    }
    // the line is there before what flies along it: it reaches out for whoever that is for
    for (const [by, { on, from, at }] of this.winding) {
      const [a, b] = [game.shown(by), game.shown(on)];
      const k = Math.min(1, (game.time - from) / (at - from));
      const goes = k * (2 - k);
      const roof = a.z + a.spec.hull.high * 0.7;
      const to = b.z + b.spec.mid - roof;
      const end: Vec3 = [a.x + (b.x - a.x) * goes, a.y + (b.y - a.y) * goes, roof + to * goes];
      line(r, [a.x, a.y, roof], end, 0, game.time, bout.colour(by));
    }
  }

  *print(): Generator<number> {
    for (const { x, y, z, a, n, back } of this.all) for (const k of [x, y, z, a, n, back]) yield k;
  }
}
