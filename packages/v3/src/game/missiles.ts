import { chain, rotation, translation, type Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { burns, pops } from '../fx/arsenal';
import { MISSILE } from '../models/arsenal';
import { turn } from '../world/course';
import type { Hit } from './bout';
import type { Game } from './game';
import type { Looks } from './sides';
import type { Prey, Vehicle } from './vehicle';
import type { Coming } from './wonder';

/** How one flies: so fast as it sets out, on top of how fast that goes that has let it go, and at its
 * fastest after so many seconds; how hard it comes round after whoever it is for, in radians a
 * second; how high over the ground; how fast it gets up to somebody who was higher than that before
 * they had to jump for it, or over what is in its way; and for how many seconds there is fuel in it. */
const FLIES = {
  from: 360,
  fast: 840,
  within: 0.45,
  turns: 3.1,
  high: 17,
  climbs: 190,
  rises: 430,
  for: 3.2,
} as const;
/** It gets over what stands in its way: how soon it would be there as it looks, in seconds, how far to
 * the side; so far over the top it goes, and nothing higher than that is in its reach. */
const CLEARS = { sees: [0.08, 0.17, 0.26, 0.36], wide: 24, over: 17, most: 150 } as const;
/** So near to a vehicle's hull it goes off, if that is no more than so much higher up than it: who
 * jumps just before it is there has it go by under them. And so far beside its nose, in radians,
 * somebody it was for is past it: it does not come back. */
const FUSE = { near: 11, under: 9, past: 1.35 } as const;
/** What part of what one carries comes off, and how many cubes more, if one of them strikes; how hard
 * they fly, and what part of them is for whoever let it go. */
const HIT: Hit = { part: 0.5, least: 40, hard: 290, spoils: 0.8 };
/** What it does to the vehicle itself: to its frame, how hard it is thrown on and up, and how big a
 * bite is out of it. */
const BLOWS = { harm: 0.42, on: 330, up: 175, bite: 6 } as const;
/** How big a blast it is where it strikes the ground, or something that stands there. */
const BLAST = 18;

/** What one of them is like: how big it is to be seen, what comes off whoever it strikes, what part of
 * a great one's blows it has, how big a blast it is, how hard it comes round, how high it flies, and
 * how many seconds it goes the way it was let go before it does. */
interface Sort {
  readonly size: number;
  readonly hit: Hit;
  readonly blows: number;
  readonly blast: number;
  readonly turns: number;
  readonly high: number;
  readonly straight: number;
}
const GREAT: Sort = {
  size: 1.12,
  hit: HIT,
  blows: 1,
  blast: BLAST,
  turns: FLIES.turns,
  high: FLIES.high,
  straight: 0,
};
/** One of the six out of a rack: they fan out, and come together again on whoever they are for. */
export const SMALL: Sort = {
  size: 0.72,
  hit: { part: 0.13, least: 12, hard: 280, spoils: 0.8 },
  blows: 0.3,
  blast: 11,
  turns: 4.4,
  high: 20,
  straight: 0.16,
};
/** Seconds between two beeps for whoever it is for, by how soon it is there; and how soon that is as
 * they are told to jump. */
const BEEPS = { part: 0.26, least: 0.07, most: 0.34, tells: 1 } as const;
/** Nobody who is driven has two of the others' at the same time, nor the next one within so many
 * seconds after the last. */
const SPARES = 5;

interface Missile {
  readonly by: Vehicle;
  readonly sort: Sort;
  /** Whom it is for, or whose planet; and whether it still is. */
  readonly on: Prey | null;
  lost: boolean;
  x: number;
  y: number;
  z: number;
  a: number;
  /** How fast it goes on, and up. */
  fast: number;
  up: number;
  age: number;
  /** Whether it goes up to whoever it is for: they were up there before there was a need to. */
  goes: boolean;
  /** Until the next beep, and whether whoever it is for was told. */
  beep: number;
  told: boolean;
  /** How far beside its way it is shown, less and less: it leaves a vehicle that is shown where it
   * will be. */
  offX: number;
  offY: number;
}

const clamp = (v: number, by: number): number => Math.max(-by, Math.min(by, v));

/**
 * Missiles that go after whoever they were let go at, low over the ground. They are seen and heard
 * to come, and there is something to be done about it: jump as one is about to be there, get
 * something between it and oneself, or be at home. Whoever one strikes loses half of what they
 * carry, and that flies over to whoever let it go.
 */
export class Missiles {
  private readonly all: Missile[] = [];
  /** When somebody who drives was last shot at by one whom nobody does. */
  private readonly shot = new WeakMap<Prey, number>();
  /** From when on whoever they are for is told of the next one. */
  private tells = 0;

  constructor(
    private readonly game: Game,
    private readonly looks: Looks,
  ) {}

  clear(): void {
    this.all.length = 0;
    this.tells = 0;
  }

  /** One leaves the rail of a vehicle, that way, after somebody. */
  lets(by: Vehicle, [x, y, z]: Vec3, a: number, on: Prey | null, sort = GREAT): void {
    const { game } = this;
    const [px, py] = by === game.me ? game.ahead.at(x, y) : [x, y];
    const fast = FLIES.from + Math.max(0, by.ahead);
    this.all.push({
      by,
      sort,
      on,
      lost: false,
      x,
      y,
      z,
      a,
      fast,
      up: 0,
      age: 0,
      goes: on !== null && 'aloof' in on && (on as Vehicle).aloof,
      beep: 0,
      told: false,
      offX: px - x,
      offY: py - y,
    });
    if (on && !by.driven) this.shot.set(on, game.time);
    game.noise('missile', x, y, by === game.me ? 1 : 0.8);
  }

  /** Whether one that nobody drives may let one go at somebody now. */
  may(on: Prey): boolean {
    return this.game.time > (this.shot.get(on) ?? -SPARES) + SPARES;
  }

  /** The one that is at a vehicle first, or of those alone that go up after it: where it is, and in how
   * many seconds it is there. */
  comes(v: Vehicle, up = false): Coming | null {
    let first: Coming | null = null;
    for (const m of this.all) {
      if (m.on !== v || m.lost || (up && !m.goes)) continue;
      const t = this.soon(m, v);
      if (!first || t < first.in) first = { x: m.x, y: m.y, in: t };
    }
    return first;
  }

  /** In how many seconds one is there, as fast as both go now. */
  private soon(m: Missile, v: Vehicle): number {
    const [dx, dy] = [v.x - m.x, v.y - m.y];
    const far = Math.hypot(dx, dy) || 1;
    const away = (v.vx * dx + v.vy * dy) / far;
    return Math.max(0, far - v.spec.hull.long) / Math.max(180, m.fast - away);
  }

  /** Something goes off, or by, `r` about a place: what flies there goes up in the air. */
  shaken(x: number, y: number, z: number, r: number): void {
    for (let i = this.all.length - 1; i >= 0; i--) {
      const m = this.all[i]!;
      if (m.age < 0.05 || Math.hypot(m.x - x, m.y - y, m.z - z) > r) continue;
      this.all.splice(i, 1);
      this.pops(m);
    }
  }

  private pops({ x, y, z }: Missile): void {
    pops(this.game.fx, x, y, z);
    this.game.noise('blast', x, y, 0.5);
  }

  step(dt: number): void {
    // what one of them does may set off others
    for (const m of [...this.all]) if (this.all.includes(m)) this.flies(m, dt);
  }

  /** One is no more: what comes of that does not set it off as well. */
  private ends(m: Missile): void {
    this.all.splice(this.all.indexOf(m), 1);
  }

  /** So many seconds on for one of them. */
  private flies(m: Missile, dt: number): void {
    const { game } = this;
    m.age += dt;
    m.fast = Math.max(m.fast, Math.min(FLIES.fast, m.fast + (FLIES.fast / FLIES.within) * dt));
    this.steers(m, dt);
    const [c, s] = [Math.cos(m.a), Math.sin(m.a)];
    const [ax, ay, az] = [m.x, m.y, m.z];
    m.x += c * m.fast * dt;
    m.y += s * m.fast * dt;
    m.z += m.up * dt;
    [m.offX, m.offY] = [m.offX * 0.86, m.offY * 0.86];
    if (this.home(m)) return;
    const met = game.meet(ax, ay, az, m.x, m.y, m.z, m.by);
    if (met) {
      const [x, y, z] = [ax + (m.x - ax) * met.t, ay + (m.y - ay) * met.t, az + (m.z - az) * met.t];
      this.ends(m);
      if (met.kind === 'load' || met.kind === 'part') this.strikes(m, met.v, x, y, z);
      else game.blast(x, y, z, m.sort.blast, m.by);
      return;
    }
    const near = this.near(m);
    if (near || m.age > FLIES.for || game.bout!.arena.inside(m.x, m.y) < 4) {
      this.ends(m);
      if (near) this.strikes(m, near, m.x, m.y, m.z);
      else this.pops(m);
      return;
    }
    const { fx } = game;
    if (fx.seen(m.x, m.y)) {
      const back = MISSILE.long / 2;
      const at: Vec3 = [m.x + m.offX - c * back, m.y + m.offY - s * back, m.z];
      const [hue, flame] = [game.bout!.colour(m.by), game.sides.flame(m.by)];
      burns(fx, at, c, s, m.fast * dt, hue, flame, Math.min(1, m.sort.size));
    }
    this.beeps(m, dt);
  }

  /** It comes round after whoever it is for, and up to them if they are about up there anyway: who
   * jumps as it is about to be there has it go by under them. */
  private steers(m: Missile, dt: number): void {
    const { world } = this.game;
    const floor = world.surface(m.x, m.y) + m.sort.high;
    const o = m.lost ? null : m.on;
    const far = o?.alive ? Math.hypot(o.x - m.x, o.y - m.y) : Infinity;
    let [to, most]: [number, number] = [Math.max(floor, this.over(m, far)), FLIES.rises];
    if (o?.alive) {
      const [dx, dy] = [o.x - m.x, o.y - m.y];
      const t = Math.min(0.7, far / m.fast);
      const off = turn(m.a, Math.atan2(dy + o.vy * t, dx + o.vx * t));
      if (Math.abs(off) > FUSE.past && m.age > 0.3) m.lost = true;
      else m.a += clamp(off, this.turns(m) * dt);
      const high = o.z + o.spec.mid;
      // what hangs in a dome is aimed at from the start: that does not jump
      if (!('load' in o))
        [to, most] = [high, (Math.abs(high - m.z) / Math.max(0.1, far / m.fast)) * 1.2];
      else if (o.z > floor && to === floor) {
        m.goes ||= this.soon(m, o as Vehicle) > BEEPS.tells * world.air.slow;
        if (m.goes) [to, most] = [high, FLIES.climbs];
      }
    }
    m.up = clamp((to - m.z) / dt, most);
  }

  /** How hard it comes round now: hardly yet as it sets out. */
  private turns({ sort, age }: Missile): number {
    return age < sort.straight ? 0 : sort.turns * Math.min(1, 0.35 + (age - sort.straight) * 3);
  }

  /** How high it has to be to get over what stands in its way, this side of whoever it is for. */
  private over(m: Missile, far: number): number {
    const { world } = this.game;
    const [c, s] = [Math.cos(m.a), Math.sin(m.a)];
    let high = 0;
    for (const t of CLEARS.sees) {
      const on = m.fast * t;
      if (on > far - 50) break;
      const [x, y] = [m.x + c * on, m.y + s * on];
      const foot = world.surface(x, y);
      world.near(x, y, CLEARS.wide, ({ top, model }) => {
        if (model.kind.hold !== 'none' && top - foot < CLEARS.most)
          high = Math.max(high, top + CLEARS.over);
      });
    }
    return high;
  }

  /** Whoever it is for is at home: it goes off on the skin of their dome. */
  private home(m: Missile): boolean {
    const { game } = this;
    const bout = game.bout!;
    const o = m.on;
    if (!o || !('load' in o) || !bout.teams) return false;
    const v = o as Vehicle;
    const h = bout.home(v)!;
    if (!bout.housed(v, v.x, v.y) || Math.hypot(m.x - h.x, m.y - h.y, m.z) > h.r) return false;
    bout.crossed(v.team, m.x, m.y, m.z);
    this.ends(m);
    this.pops(m);
    return true;
  }

  /** Whoever it is near enough to. */
  private near(m: Missile): Vehicle | null {
    const { game } = this;
    for (const v of game.vehicles) {
      if (!v.alive || v.safe > 0 || !game.foes(m.by, v)) continue;
      const { long, wide, high } = v.spec.hull;
      if (m.z < v.z - FUSE.under || m.z > v.z + Math.max(high, v.load!.box[3]) + FUSE.under)
        continue;
      const [dx, dy] = [m.x - v.x, m.y - v.y];
      const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
      const [u, w] = [Math.abs(dx * c + dy * s) - long, Math.abs(dy * c - dx * s) - wide];
      if (Math.max(u, w) < FUSE.near) return v;
    }
    return null;
  }

  private strikes(m: Missile, v: Vehicle, x: number, y: number, z: number): void {
    const { game } = this;
    const { by, sort } = m;
    game.blast(x, y, z, sort.blast, by, v);
    game.bout!.hits(v, by, sort.hit, x, y, z);
    const much = Math.sqrt(v.spec.mass);
    const on = BLOWS.on * sort.blows * much;
    v.knock(x, y, Math.cos(m.a) * on, Math.sin(m.a) * on);
    v.toss((BLOWS.up * sort.blows) / much, (game.roll() - 0.5) * 4, (game.roll() - 0.5) * 5);
    game.scrape(v, x, y, z, BLOWS.bite, Math.cos(m.a) * 120, Math.sin(m.a) * 120);
    if (v === game.me) game.felt = 1;
    else if (by === game.me) game.felt = Math.max(game.felt, 0.5);
    game.harm(v, BLOWS.harm * sort.blows, by);
  }

  /** Whoever it is for hears it come, the faster the nearer it is; and is told when to jump. */
  private beeps(m: Missile, dt: number): void {
    const { game } = this;
    const { me } = game;
    if (m.on !== me || m.lost || !me.alive) return;
    // of several that come together only the first is heard
    if (this.all.find((o) => o.on === me && o.sort === m.sort && !o.lost) !== m) return;
    const t = this.soon(m, me);
    if (!m.told && game.time > this.tells && t < BEEPS.tells * game.world.air.slow) {
      m.told = true;
      this.tells = game.time + 1;
      // as soon as one knows what a bark means there is nothing to read
      const extra = me.aloof || !game.ears.says;
      game.news.push({ text: extra ? 'MISSILE!' : 'MISSILE! JUMP!', tone: 'bad', extra });
      if (!extra) game.ears.warned++;
    }
    if (game.ears.on) return;
    m.beep -= dt;
    if (m.beep > 0) return;
    m.beep = Math.max(BEEPS.least, Math.min(BEEPS.most, t * BEEPS.part));
    game.noise('lock', me.x, me.y, 0.9, Math.max(0.01, 1 - t));
  }

  draw(r: Renderer): void {
    const { game } = this;
    for (const { by, x, y, z, a, up, fast, offX, offY, age, sort } of this.all) {
      const k = sort.size;
      const m = chain(
        translation(x + offX, y + offY, z),
        rotation(2, a),
        rotation(1, -Math.atan2(up, fast)),
        rotation(0, age * 5),
        translation((-MISSILE.long / 2) * k, (-MISSILE.wide / 2) * k, (-MISSILE.wide / 2) * k),
      );
      for (let i = 0; i < 12; i++) m[i]! *= k;
      r.draw(game.sides.look(this.looks, by), m);
      // the fire at its tail lights up what is about it, and the rest of it is to be seen
      const [tx, ty] = [x + offX - Math.cos(a) * 32, y + offY - Math.sin(a) * 32];
      r.halos.add(tx, ty, z, 48 * k, 0, 0, game.sides.flame(by)[1], 0.6);
    }
  }

  *print(): Generator<number> {
    for (const { x, y, z, a } of this.all) for (const n of [x, y, z, a]) yield n;
  }
}
