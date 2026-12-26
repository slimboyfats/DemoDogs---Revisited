import { sq } from '../engine/exact';
import { M } from '../engine/materials';
import { bang, clap, ribbon } from '../fx/arena';
import { turn } from '../world/course';
import type { Solid } from '../world/solid';
import type { Bout } from './bout';
import type { Game } from './game';
import type { Piece } from './pieces';
import { LIGHTS } from './planet';
import { bump, type Touch } from './touching';
import { SLAM, type Controls, type Vehicle } from './vehicle';

/** From how fast on things give way to whoever drives into them. */
const LEAST = 60;
/** What part of the speed its weight would cost one that something small or a tree does, and what a
 * tree weighs. */
const COSTS = 0.16;
const TREE = 0.7;
/** How hard one must come at a wall to go through it, and how much of its way each block of it takes
 * from it. */
export const WALLS = { breach: 60, each: 1.7 } as const;
/** The golden bone stands up to whoever drives into it, for so many rams by those who come faster than
 * `from`: one who is flat out counts for more, two by the same one come so many seconds after one
 * another. With each a bite of `r` is out of it and so many cubes fly. Whoever touches it is thrown
 * back that fast: so one who only keeps going at it rams it time and again. */
const RAMS = { all: 8, flat: 2, from: 110, every: 0.5, gives: 14, r: 10, back: 250 } as const;
/** What is felt of how big a thing is that one smashes, from so many cubes in it up to so many: time
 * stands still for so long at the most, no sooner than `every` seconds after it last did; so much of
 * its speed it costs a vehicle that weighs as much as a car, at the most, the first time it drives
 * into that; and from how big on a star bursts out of the place. */
const HEFT = { from: 45, all: 300, stalls: 0.07, every: 0.6, costs: 0.14, star: 0.25 } as const;
/** How much of its speed what is run into gets, and so all that comes of it. */
const BLOWS = 0.85;
/** One that goes this much faster than it can without a boost is a rocket itself: whoever it hits
 * with its nose, so far to the side of that at the most, is blown to bits, and it goes on with so
 * much of its speed. It need not quite touch them: `wide` blocks off will do, and so much higher up
 * or lower down. A rival has to touch those who drive themselves. */
const HOT = { from: 1.2, side: 0.9, keeps: 0.9, wide: 14, higher: 22 } as const;
/** One that goes over in a flip hits as hard, whichever way its nose is, if it goes that fast (of what
 * it does without a boost); it is up there a little, so it need not come as low. And it is led to
 * somebody who is no further off than that. */
const FLIPS = { from: 0.8, higher: 44, far: 340 } as const;
/** Whoever goes for somebody on a boost is helped to: if that is no more than so far beside the way
 * they point, or so many blocks, or beside their nose if they do not point; and so many blocks off
 * at the most. */
const AIMS = { points: 0.45, wide: 120, nose: 0.2, far: 640 } as const;
/** Whoever points the way with a thumb means something, and points no better than beside it: a
 * vehicle is led to what lies there, `near` blocks beside that way or `wide` ones if it is on the
 * side they want to turn to, by more than `from` and wholly so by `over` more. No further off than
 * `far`; of two it is the one that lies nearer to that way, how far off it is counting for so much.
 * One that drifts to the side aims from where that takes it in so many seconds. Keys that nobody holds
 * mean only what is less than `keys` off the nose, or it turned round and round by itself. */
const MEANS = {
  near: 36,
  wide: 90,
  from: 0.05,
  over: 0.2,
  far: 330,
  off: 0.12,
  drifts: 0.25,
  keys: 0.5,
} as const;
/** And to somebody who carries as many cubes, if that is no further off, and rather than to anything
 * else by so much for each of them, up to `most`. */
const LOOT = { least: 25, far: 460, each: 0.16, most: 70 } as const;
/** Something one goes for: where it is or will be, and which way to go for that. */
interface Goal {
  readonly x: number;
  readonly y: number;
  readonly a: number;
}
/** Where one comes straight down, and on whom if it is on somebody. */
interface Under {
  readonly x: number;
  readonly y: number;
  readonly who: Vehicle | undefined;
}
/** Straight down out of the sky: how far beside the place under it one that does so is led to
 * somebody (less so if nobody drives it), or to something; how big a blow it is where it comes down,
 * from low and from high up; how near to the middle of that one is blown to bits; how much higher up
 * or lower down one may be to be under it at all; and how flat a bowl it leaves. */
const SLAMS = {
  leads: { driver: 125, other: 60, thing: 70 },
  r: { least: 15, more: 12, from: 150 },
  on: { driver: 22, other: 12 },
  higher: 34,
  pressed: 0.34,
} as const;
/** The boards lead one round, as if their foot were a curve: of the speed that goes at them so much
 * comes back and so much goes on along them, and the nose comes round with it at once if that was
 * more than `from`; else by and by, so soon. */
const BOARDS = { back: 0.16, on: 0.62, from: 110, turns: 7 } as const;

/**
 * There is no gun in an arena: what one has is the vehicle itself. Nothing there stops anybody who
 * comes with some speed. What is small or grows goes to cubes at once, what bursts goes up, and
 * through what is big one drives, and it comes down behind; and somebody who is flat out on a boost
 * blows up whoever is in the way.
 */
export class Smash {
  /** Those who are that fast now: for the clap as one gets there. */
  private readonly lit = new WeakSet<Vehicle>();
  /** Until when it does not count that somebody rams the golden bone once more. */
  private readonly rests = new WeakMap<Vehicle, number>();
  /** When time last stood still for something that broke. */
  private stood = -9;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {}

  /** A vehicle drives into something: whether that gave way. */
  through(v: Vehicle, s: Solid, t: Touch): boolean {
    const { hold, bursts, snaps, tough, launches } = s.model.kind;
    if (launches) {
      const { great, stage } = this.bout;
      return stage.yields(v, launches) && (great?.rammed(v, t.v, s) ?? false);
    }
    s.by = this.game.who(v);
    if (tough) return this.rams(v, s, t, tough);
    if (hold === 'soft' || (t.v < LEAST && !v.slams)) return false;
    if (!bursts && hold !== 'loose' && !snaps) return false;
    this.breaks(v, s, t);
    if (bursts) this.sets(v, s, t);
    else this.strews(v, s, t);
    return true;
  }

  /** Somebody drives into something that does not stop them: once for each thing it counts for their
   * chain, and is the harder a blow the more there is of it. */
  breaks(v: Vehicle, s: Solid, { x, y, z }: Pick<Touch, 'x' | 'y' | 'z'>): void {
    const { game, bout } = this;
    const worth = bout.chains.thing(v, s);
    const heft = Math.min(1, (worth - HEFT.from) / (HEFT.all - HEFT.from));
    if (heft <= 0) return;
    const keep = 1 - (HEFT.costs * heft) / Math.max(1, bout.weighs(v));
    v.vx *= keep;
    v.vy *= keep;
    game.fx.jolt(x, y, 1 + heft * 4);
    if (heft > HEFT.star && game.fx.seen(x, y)) bang(game.fx, x, y, z + 6, 0.35 + heft * 0.45);
    if (v !== game.me) return;
    game.felt = Math.max(game.felt, 0.4 + heft * 0.6);
    if (game.time < this.stood + HEFT.every) return;
    this.stood = game.time;
    game.stalls(HEFT.stalls * (0.3 + 0.7 * heft));
  }

  /** Into the golden bone: one bounces off it, with a handful out of it, until it bursts. */
  private rams(v: Vehicle, s: Solid, { x, y, z, nx, ny, v: speed }: Touch, tough: number): boolean {
    const { game, rests, bout } = this;
    const { fx, ruins } = game;
    if (game.time < (rests.get(v) ?? 0)) return false;
    rests.set(v, game.time + RAMS.every);
    const much = this.hot(v) || v.slams ? RAMS.flat : 1;
    const [ox, oy] = [v.vx * 0.3 + nx * 120, v.vy * 0.3 + ny * 120];
    const back = RAMS.back - (v.vx * nx + v.vy * ny);
    v.vx += nx * back;
    v.vy += ny * back;
    if (speed < RAMS.from && !v.slams) return true;
    const fly = fx.seen(x, y) ? ruins.crumbs(s, 12, ox, oy) : undefined;
    // of the blocks that go now the first few are a cube each
    s.due += s.per * RAMS.gives * much;
    const told = bout.scrap.along(s, ox, oy, fly);
    if (s.bite(x - nx * 4, y - ny * 4, z + 8, RAMS.r, told)) game.mender.mend(s, 'floor');
    fx.jolt(x, y, 4);
    if (fx.seen(x, y)) fx.sparks(x, y, z + 6, 10, ox, oy);
    game.noise('punch', x, y, v === game.me ? 1 : 0.6);
    if (v === game.me) game.felt = Math.max(game.felt, 0.8);
    ruins.batter(s, (tough / RAMS.all) * much, v);
    return true;
  }

  /** It goes up right away. */
  private sets(v: Vehicle, s: Solid, { x, y }: Touch): void {
    const { game } = this;
    if ('fuse' in s) (s as Piece).fuse = Math.min((s as Piece).fuse, 0.03);
    else game.goUp(s, 0.02, v);
    this.slows(v, 1);
    if (v === game.me) game.felt = Math.max(game.felt, 0.7);
    game.fx.jolt(x, y, 3);
  }

  /** It goes to cubes, and those fly on ahead. */
  private strews(v: Vehicle, s: Solid, { x, y, z, v: speed }: Touch): void {
    const { game } = this;
    const { fx } = game;
    const tree = s.model.kind.snaps !== undefined;
    const mass = tree ? TREE : ((s as Partial<Piece>).mass ?? Math.min(1.4, s.bulk / 30000));
    [s.blowX, s.blowY] = [v.vx * BLOWS, v.vy * BLOWS];
    this.slows(v, mass);
    fx.jolt(x, y, 0.8 + mass * 2);
    game.noise('crash', x, y, Math.min(1, 0.3 + mass * 0.7));
    if (tree) {
      game.noise('leaves', x, y, 0.8);
      game.world.scare(x, y, 60);
      game.world.gust(x, y, Math.min(9, 3 + speed / 60), game.time);
    }
    if (fx.seen(x, y)) fx.sparks(x, y, z, 3, v.vx * 0.5, v.vy * 0.5);
    if (v === game.me) game.felt = Math.max(game.felt, Math.min(0.6, 0.2 + mass * 0.4));
    game.ruins.crumble(s);
  }

  private slows(v: Vehicle, mass: number): void {
    const keep = 1 - (COSTS * mass) / (mass + this.bout.weighs(v));
    v.vx *= keep;
    v.vy *= keep;
  }

  // ---- into one another

  /** Whether one goes so fast that it blows up whoever it hits. */
  hot(v: Vehicle): boolean {
    // what one throws that nobody drives is its blow, and it does not come after that with another
    if (!v.driven && v.load?.out) return false;
    const top = v.spec.top * (v.tuned?.zip ?? 1);
    return v.flips > 0 && v.fierce ? v.speed > top * FLIPS.from : v.ahead > top * HOT.from;
  }

  /** What hands mean that point about at something, or hold the boost and point about at somebody:
   * right at it, or at where that one will be. Thumbs are not that exact. */
  aims(v: Vehicle, c: Controls): Controls {
    const to = v.driven && !c.brake ? this.goal(v, c) : null;
    return to ? { ...c, want: to.a } : c;
  }

  /** What hands mean: whom they go for on a boost, or the thing they point at. Nothing of which
   * `but` says so. */
  goal(v: Vehicle, c: Controls, but?: (x: number, y: number) => boolean): Goal | null {
    if (v.taken) return null;
    const flips = c.jump && v.aloof && v.hops > 0 && !this.game.world.air.slams;
    // over their heads on a road of one's own one goes where one points
    if (!flips && v.road && c.boost) return null;
    if (!flips && (!c.boost || v.boost <= 0)) {
      if (c.want !== null) return this.thing(v, c.want, but);
      // whoever lets go of the keys means what is before the nose as it comes to rest
      const rests = v.a + v.spin / v.spec.nimble;
      return c.steer || !c.gas ? null : this.thing(v, rests, but, MEANS.keys);
    }
    if (c.want === null && c.steer) return null;
    const to = c.want ?? v.a;
    let least: number = c.want === null ? AIMS.nose : AIMS.points;
    let is: Goal | null = null;
    for (const o of this.game.vehicles) {
      if (!o.alive || o.safe > 0 || !this.bout.foes(v, o)) continue;
      const far = Math.hypot(o.x - v.x, o.y - v.y);
      if (far > (flips ? FLIPS.far : AIMS.far)) continue;
      const t = far / Math.max(260, v.speed);
      const [x, y] = [o.x + o.vx * t, o.y + o.vy * t];
      const a = Math.atan2(y - v.y, x - v.x);
      let off = Math.abs(turn(to, a));
      // of somebody near a thumb is far beside
      if (c.want !== null && off < 1.3)
        off = Math.min(off, (Math.sin(off) * far * AIMS.points) / AIMS.wide);
      if (off < least) [is, least] = [{ x, y, a }, off];
    }
    return is;
  }

  /** Whoever points that `way` is led to the thing they mean, if it is no more than `most` off their
   * nose. */
  private thing(
    v: Vehicle,
    way: number,
    but?: (x: number, y: number) => boolean,
    most = Math.PI,
  ): Goal | null {
    const [cw, sw] = [Math.cos(way), Math.sin(way)];
    const off = turn(v.a, way);
    const turns = Math.max(0, Math.min(1, (Math.abs(off) - MEANS.from) / MEANS.over));
    const wide = MEANS.near + (MEANS.wide - MEANS.near) * turns;
    let least = Infinity;
    let is: Goal | null = null;
    const weigh = (x: number, y: number, far: number, more = 0): void => {
      const [dx, dy] = [x - v.x, y - v.y];
      const across = Math.abs(dx * sw - dy * cw);
      const much = across + far * MEANS.off - more;
      if (much >= least || across > wide || dx * cw + dy * sw < 0 || but?.(x, y)) return;
      const t = Math.min(MEANS.drifts, (0.45 * far) / Math.max(60, v.speed));
      const a = Math.atan2(dy - v.vy * t, dx - v.vx * t);
      const by = turn(v.a, a);
      if (Math.abs(by) > most) return;
      if (across < MEANS.near || off * by > 0) [least, is] = [much, { x, y, a }];
    };
    this.lies(v.x, v.y, MEANS.far, weigh);
    const { bout, game } = this;
    for (const o of bout.great?.moving?.() ?? []) {
      const far = Math.hypot(o.x - v.x, o.y - v.y);
      const t = Math.min(0.5, far / Math.max(300, v.speed));
      if (far < MEANS.far) weigh(o.x + o.vx * t, o.y + o.vy * t, far);
    }
    for (const o of game.vehicles) {
      const n = o.load?.n ?? 0;
      if (n < LOOT.least || !o.alive || o.safe > 0 || !bout.foes(v, o)) continue;
      const far = Math.hypot(o.x - v.x, o.y - v.y);
      if (far > LOOT.far || bout.housed(o, o.x, o.y)) continue;
      // at where that one will be
      const t = Math.min(0.5, far / Math.max(300, v.speed));
      weigh(o.x + o.vx * t, o.y + o.vy * t, far, Math.min(LOOT.most, n * LOOT.each));
    }
    return is;
  }

  /** Where there is something to get within `r` of a place, and how far off. */
  private lies(
    x: number,
    y: number,
    r: number,
    tell: (x: number, y: number, far: number) => void,
  ): void {
    const { world, crates } = this.game;
    const is = (o: { readonly x: number; readonly y: number }): void => {
      const far = Math.hypot(o.x - x, o.y - y);
      if (far < r) tell(o.x, o.y, far);
    };
    world.near(x, y, r, (s) => {
      if (s.model.kind.hold !== 'none' && !this.bout.rim(s)) is(s);
    });
    for (const o of crates.all) if (crates.there(o)) is(o);
  }

  /** What there is to see of one that is that fast: a clap as it gets there, and then two bright
   * ribbons behind it. `v`: it as it is shown. */
  trails(is: Vehicle, v: Vehicle): void {
    const { fx } = this.game;
    if (!this.hot(is)) {
      this.lit.delete(is);
      return;
    }
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const { long, wide } = v.spec.hull;
    if (!this.lit.has(is)) {
      this.lit.add(is);
      clap(fx, v.x - c * long, v.y - s * long, v.z + 12, v.a, v.vx, v.vy);
      const { me } = this.game;
      // (a mate on one's line is off when one is oneself, and two claps in a row are one too many)
      if (is === me || this.bout.wings.of(this.game.who(is)) !== me)
        this.game.noise('boost', v.x, v.y, is === me ? 1 : 0.6);
    }
    const m = this.bout.teams ? LIGHTS[v.team]! : M.fireGold;
    for (const side of [-wide, wide])
      ribbon(fx, v.x - c * long * 0.8 - s * side, v.y - s * long * 0.8 + c * side, v.z + 4, m);
  }

  // ---- straight down

  /** Where one that comes straight down now is led to: somebody who is about under it (`who`), or
   * something. Null if there is only the ground. */
  below(v: Vehicle): Under | null {
    const { game, bout } = this;
    if (!game.world.air.slams && !v.springs) return null;
    const { leads } = SLAMS;
    const t = Math.max(0.05, v.up / SLAM.down);
    let least: number = v.driven ? leads.driver : leads.other;
    let to: Under | null = null;
    const near = (x: number, y: number, who?: Vehicle): void => {
      const far = Math.hypot(x - v.x, y - v.y);
      if (far < least) [least, to] = [far, { x, y, who }];
    };
    for (const o of game.vehicles)
      if (o.alive && o.safe <= 0 && bout.foes(v, o) && o.up < v.up)
        near(o.x + o.vx * t, o.y + o.vy * t, o);
    if (!to && bout.teams)
      for (const p of bout.planets) if (p.k !== v.team && p.alive) near(p.x, p.y);
    if (!to) {
      least = leads.thing;
      this.lies(v.x, v.y, leads.thing, (x, y) => near(x, y));
    }
    return to;
  }

  /** One begins to come straight down. */
  dives(v: Vehicle): void {
    v.dives = false;
    const { game } = this;
    const to = this.below(v);
    const t = Math.max(0.05, v.up / SLAM.down);
    if (to) [v.vx, v.vy] = [(to.x - v.x) / t, (to.y - v.y) / t];
    game.noise('dive', v.x, v.y, v === game.me ? 1 : 0.6);
  }

  /** It is down, from so high up: whoever is under it is blown to bits, what is small goes to cubes,
   * and all about it is thrown up. */
  lands(v: Vehicle, high: number): void {
    const { game, bout } = this;
    const { r: size, on, higher, pressed } = SLAMS;
    const r = size.least + size.more * Math.min(1, high / size.from);
    for (const o of game.vehicles) {
      if (!o.alive || o.safe > 0 || !bout.foes(v, o) || Math.abs(o.z - v.z) > higher) continue;
      const near = (v.driven || !o.driven ? on.driver : on.other) + o.spec.hull.wide;
      if (Math.hypot(o.x - v.x, o.y - v.y) < near) this.flattens(v, o);
    }
    const under: Solid[] = [];
    game.world.near(v.x, v.y, r, (s) => {
      const { hold, bursts, snaps } = s.model.kind;
      if ((hold === 'loose' || snaps || bursts) && !bout.rim(s)) under.push(s);
    });
    for (const s of under) {
      s.by = game.who(v);
      [s.blowX, s.blowY] = [(s.x - v.x) * 2, (s.y - v.y) * 2];
      if (s.model.kind.bursts) game.goUp(s, 0.06 + game.roll() * 0.1, v);
      else game.ruins.crumble(s);
    }
    game.stomp(v.x, v.y, r, v, pressed);
    if (v === game.me) game.felt = 1;
  }

  /** One came down on another out of the sky. */
  private flattens(by: Vehicle, o: Vehicle): void {
    const { game } = this;
    if (this.bout.tricks.lands(by, o)) return;
    if (game.fx.seen(o.x, o.y)) bang(game.fx, o.x, o.y, o.z + 10, 1.3);
    game.noise('punch', o.x, o.y, by === game.me || o === game.me ? 1 : 0.6);
    game.did(by, 'slam');
    this.ends(o, by);
  }

  /** Whether one that comes straight down is on another now. */
  private under(v: Vehicle, o: Vehicle): boolean {
    if (!v.slams || o.safe > 0 || o.z > v.z || !this.bout.foes(v, o)) return false;
    return bump(v, o, SLAMS.higher) !== null;
  }

  /** Two of them meet: whether that was the end of one. */
  strikes(a: Vehicle, b: Vehicle): boolean {
    if (a.slams || b.slams) {
      const by = this.under(a, b) ? a : this.under(b, a) ? b : null;
      if (by) this.flattens(by, by === a ? b : a);
      // it goes through whoever is on its own side
      return true;
    }
    const p = this.at(a, b);
    const q = this.at(b, a);
    if (!p && !q) return false;
    // of two that come at each other like that the faster one has it
    const [by, hit] = p && (!q || a.speed >= b.speed) ? [a, b] : [b, a];
    const t = bump(
      by,
      hit,
      by.flips > 0 ? FLIPS.higher : HOT.higher,
      by.driven || !hit.driven ? HOT.wide : 0,
    );
    if (!t) return false;
    const { x, y, z } = t;
    const { game } = this;
    if (game.fx.seen(x, y)) {
      bang(game.fx, x, y, z + 8, 1.3);
      game.fx.blast(x, y, z + 6, 16, M.puff);
    }
    game.noise('punch', x, y, by === game.me || hit === game.me ? 1 : 0.6);
    // all of it flies on the way it was hit
    [hit.vx, hit.vy] = [hit.vx * 0.3 + by.vx * 0.8, hit.vy * 0.3 + by.vy * 0.8];
    this.ends(hit, by);
    by.vx *= HOT.keeps;
    by.vy *= HOT.keeps;
    return true;
  }

  /** One is blown to bits by another that ran into it: that counts for a chain, too. */
  private ends(o: Vehicle, by: Vehicle): void {
    const n = this.bout.housed(o, o.x, o.y) ? 0 : (o.load?.n ?? 0);
    this.bout.pays(by, o, n);
    this.game.wreck(o, by);
  }

  /** Whether one is that fast and has the other before its nose. */
  private at(v: Vehicle, o: Vehicle): boolean {
    if (!this.hot(v) || o.safe > 0 || v.safe > 0 || !this.bout.foes(v, o)) return false;
    if (this.bout.tricks.minds(v)) return false;
    const way = v.flips > 0 ? Math.atan2(v.vy, v.vx) : v.a;
    return Math.abs(turn(way, Math.atan2(o.y - v.y, o.x - v.x))) < HOT.side;
  }

  // ---- against the boards

  /** Nobody gets out: one slides along the edge, and its nose comes round to go along it. */
  keeps(v: Vehicle, dt: number): void {
    const { inside } = this.bout.arena;
    const { long, wide } = v.spec.hull;
    if (inside(v.x, v.y) > long + wide) return;
    const [dx, dy] = [
      inside(v.x + 1, v.y) - inside(v.x - 1, v.y),
      inside(v.x, v.y + 1) - inside(v.x, v.y - 1),
    ];
    const l = Math.hypot(dx, dy) || 1;
    const [c, s] = [dx / l, dy / l];
    // how far its hull reaches that way
    const [fx, fy] = [Math.cos(v.a), Math.sin(v.a)];
    const nose = fx * c + fy * s;
    const deep = inside(v.x, v.y) - Math.abs(nose) * long - Math.sqrt(1 - sq(nose)) * wide;
    if (deep > 0) return;
    v.x -= c * deep * 0.3;
    v.y -= s * deep * 0.3;
    // the way along them that is nearer to where one was going
    const one = turn(v.a, Math.atan2(c, -s));
    const more = v.spin * 0.12;
    const on = Math.abs(one - more) < Math.PI / 2 ? 1 : -1;
    const along = on > 0 ? one : turn(v.a, Math.atan2(-c, s));
    const out = v.vx * c + v.vy * s;
    if (out < 0) {
      const goes = out < -BOARDS.from && nose < 0 ? -out * BOARDS.on * on : 0;
      v.vx -= c * out * (1 + BOARDS.back) + s * goes;
      v.vy -= s * out * (1 + BOARDS.back) - c * goes;
      if (goes) v.spin = along * v.spec.nimble;
      if (out < -120) {
        this.game.noise('crash', v.x, v.y, Math.min(1, -out / 500));
        this.game.fx.jolt(v.x, v.y, Math.min(4, -out * 0.01));
      }
    }
    if (nose < 0) v.a += along * Math.min(1, dt * BOARDS.turns);
  }
}
