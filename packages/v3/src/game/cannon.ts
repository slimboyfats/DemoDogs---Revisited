import { sq } from '../engine/exact';
import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { fires, leaves, lit, rumbles } from '../fx/cannon';
import { bang } from '../fx/arena';
import { M } from '../engine/materials';
import { CANNON } from '../models/cannon';
import { turn } from '../world/course';
import { Solid } from '../world/solid';
import type { Bout, Hit } from './bout';
import { Look } from './cannon-look';
import { crushes } from './crushes';
import type { Game } from './game';
import type { Planet } from './planet';
import type { Controls, Taker, Vehicle } from './vehicle';
import { ownerOf } from './wheel-look';
import type { Coming, Mark, Offer, WayOut, Wonder } from './wonder';

/** Whoever comes so near to its middle is in its mouth, and has gone down it so many seconds later;
 * from `sees` on it bows and opens that for them. */
const TAKES = { near: 106, for: 0.34, sees: 520 } as const;
/** It goes off so many seconds after that: as a rule, at the soonest if whoever is in it asks for it,
 * and for those whom nobody drives. */
const FUSE = { for: 1.3, least: 0.2, others: 0.95 } as const;
/** How fast it turns, in radians a second: as hands turn it, after whatever it points at, and as it
 * looks round after whoever is near. */
const TURNS = { hands: 2, points: 11, looks: 5 } as const;
/** How far up its barrel is: as it waits, before whoever comes, and as it goes off. */
const LEANS = { waits: 0.2, bows: -0.1, fires: 0.5 } as const;
/** How far beside what there is one may point and still mean it, in radians: more, and it is easier
 * to hit. Of nobody with less on them than `has`, and of nothing that is worth less than `worth`. */
const MEANS = { planet: 0.26, home: 0.2, foe: 0.2, has: 60, thing: 230, worth: 90 } as const;
/** A shot: how far one flies at the least, and out over the lawn with nothing there; for how many
 * seconds, and one more for each so many blocks; how hard it pulls one down again, which makes the
 * way up as high as that takes; and how near to the edge one may come down. */
const FLIES = { least: 420, lawn: 1500, takes: 0.8, fast: 1800, falls: 640, edge: 130 } as const;
/** In the air one still steers: how far beside the way one goes a thumb has to point for it, how many
 * blocks a second the place where one comes down is moved by it, to the side and back; and whoever is
 * so near to that place draws it to them that fast, less so for those whom nobody drives. */
const STEERS = { from: 0.45, side: 430, back: 320, near: 170, pulls: 340, other: 0.5 } as const;
/** Down again: who is so near to the middle of that is blown to bits, by one who drives and by the
 * others; who is no further off than `shakes` is thrown and `SHAKEN`, and loses some; how big a bite
 * it is out of a house, and how hard; and what is left of the speed, on the lawn and in a dome. */
const LANDS = {
  ...{ driver: 44, other: 30, shakes: 150, throws: 300 },
  ...{ bite: 40, high: 26, hard: 3, stomps: 17, pressed: 0.42 },
  ...{ keeps: 0.4, dome: 0.24 },
} as const;
const SHAKEN: Hit = { part: 0.22, least: 6, hard: 160, spoils: 0.8 };
/** For how many seconds it is seen after a shot, sinks into the ground, and is gone; for how many the
 * ground shakes before the next one comes up, and how long that takes; and how far down it goes. */
const AWAY = { stays: 1, sinks: 0.7, for: 6.5, warns: 1.1, rises: 0.7, deep: 190 } as const;
/** Whoever stands where it comes up is pushed off, that hard and out to there. */
const PUSHES = { reach: 118, hard: 900, throws: 330 } as const;
/** For how many seconds those whom nobody drives leave it alone: at first, after somebody had it who
 * drives, after one of another side did, and after one of their own. In teams nobody with more on them
 * than `full` wants to be over there. How much of what they would get they see in it, and how much that
 * is at the most. */
const RESTS = {
  first: 13,
  driver: 4,
  others: 9,
  own: 26,
  full: 160,
  seems: 0.8,
  most: 420,
} as const;
/** So much less it is worth to a side for each turn it had at it more than the other, and at the most
 * so many times as much for one it had less: without that it went to whoever was the keener on it,
 * and whoever drives well won half as often. */
const EVEN = { by: 0.45, most: 1.35 } as const;
/** How far off its place one of them comes down that nobody drives, if somebody does whom that is
 * for: they can get away, and it is not after them. */
const MISSES = 70;

/** The colour of what somebody leaves behind them as they fly (`ownerOf`). */
const MINE = [M.blue, M.orange, M.yellow, M.kerbRed] as const;

const DOES = ['waits', 'holds', 'fired', 'sinks', 'away', 'shakes', 'rises'] as const;

/** What one is shot at, and where that is. */
export interface Goal {
  readonly is: 'planet' | 'home' | 'foe' | 'thing' | 'lawn';
  readonly x: number;
  readonly y: number;
  readonly p?: Planet;
  readonly v?: Vehicle;
}

/** One who flies: since when that was, by how long it has had hold of them, for how many seconds, and
 * where they come down. */
interface Shot {
  readonly v: Vehicle;
  readonly who: number;
  readonly at: number;
  readonly takes: number;
  readonly goal: Goal;
  x: number;
  y: number;
  readonly z: number;
  /** For how many steps more they fly though they are there: what they fly into is to feel it. */
  into: number;
}

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/**
 * The great cannon in the middle of the stadium, a bulldog of iron. Whoever drives into its mouth is
 * in it: it turns to where they point, and a moment later it fires them over half the pitch, right
 * into the others' planet, down on somebody, or on to a house. Then it sinks into the ground, and some
 * seconds later the next one comes up.
 */
export class Cannon implements Wonder, Taker {
  /** One goes a good deal deeper into a planet out of it. */
  readonly deep = 1.5;
  /** What it is doing, and for how many seconds. */
  does: (typeof DOES)[number] = 'waits';
  t = 0;
  /** Which way its barrel points and how far up, how wide its mouth is open, 0 to 1, and how far out of
   * the ground it is, 0 or less. */
  a = 0;
  lean: number = LEANS.waits;
  open = 0;
  high = 0;
  readonly x: number;
  readonly y: number;
  /** Who is in it, since when they are out of sight, and from where they came. */
  private in: { readonly v: Vehicle; readonly who: number; readonly from: Vec3 } | null = null;
  shot: Shot | null = null;
  /** What it points at. */
  goal: Goal | null = null;
  /** What whoever it has does with their hands: to which side they steer, how much back, and whether
   * they have let go of the buttons since and pressed one again. */
  private readonly hands = { side: 0, back: 0, free: false, asks: false };
  /** Which of those whom nobody drives want to be fired, and at what; and until when each side of them
   * leaves it alone. */
  private readonly means: (Goal | null)[] = [];
  private readonly rests: number[] = Array.from({ length: 8 }, () => RESTS.first);
  /** How many turns each side has had. */
  private readonly turns: number[] = Array.from({ length: 8 }, () => 0);
  private s: Solid;
  private tick = 0;
  private readonly look: Look;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
    s: Solid,
  ) {
    [this.s, this.x, this.y] = [s, s.x, s.y];
    this.look = new Look(game, this, s.m.slice());
  }

  readonly tips = ['Drive into the cannon: it fires you where you point'] as const;

  get urges(): string | null {
    const { me, deeds } = this.game;
    if (this.in?.v !== me || deeds.of('shot') > 2) return null;
    return 'Point at what you want to hit';
  }

  readonly rain = null;

  /** Whether one can be fired by it now. */
  get ready(): boolean {
    return this.does === 'waits';
  }

  /** Nothing is to be seen of whoever is in it. */
  get hides(): boolean {
    const { in: is, shot, x, y } = this;
    if (shot) return Math.hypot(shot.v.x - x, shot.v.y - y) < CANNON.mouth + 18;
    return is !== null && is.v.held > TAKES.for * 0.8;
  }

  /** It is what sets it off. */
  get says(): 'FIRE' | null {
    return this.hides ? 'FIRE' : null;
  }

  /** How far into its fuse it is, 0 to 1. */
  get burnt(): number {
    const { in: is } = this;
    if (!is) return 0;
    return clamp((is.v.held - TAKES.for) / (is.v.driven ? FUSE.for : FUSE.others), 0, 1);
  }

  /** Who is in it, or flies. */
  get who(): number {
    return this.in?.who ?? this.shot?.who ?? -1;
  }

  /** How many seconds it is until whoever flies is down again. */
  get left(): number {
    const { shot } = this;
    return shot ? Math.max(0, shot.takes - (shot.v.held - shot.at)) : 0;
  }

  get bound(): number | null {
    const { shot } = this;
    if (!shot) return null;
    return shot.goal.p?.k ?? -1;
  }

  *marks(): Generator<Mark> {
    const { x, y, shot } = this;
    if (this.ready || this.does === 'holds')
      yield { x, y, r: 3, whose: this.who, does: this.who < 0 ? 'waits' : 'next' };
    if (shot) yield { x: shot.x, y: shot.y, r: 3.4, whose: shot.who, does: 'next' };
  }

  /** It is worth to them what they would get where it takes them. */
  offers(v: Vehicle): Offer | null {
    const { x, y, game, bout } = this;
    const who = game.vehicles.indexOf(v);
    this.means[who] = null;
    if (!this.ready || game.race.clock < this.rests[v.team]!) return null;
    if (bout.teams && v.load!.n > RESTS.full) return null;
    const fair = bout.teams ? this.fair(v.team) : 1;
    const best = fair > 0 && this.best(v);
    if (!best) return null;
    this.means[who] = best[0];
    return { x, y, cubes: best[1] * RESTS.seems * fair, lit: false };
  }

  /** How much of what it is worth it is to a side, so that each has about as many turns at it. */
  private fair(team: number): number {
    const more = this.turns[team]! - this.turns[1 - team]!;
    return clamp(1 - EVEN.by * more, 0, EVEN.most);
  }

  /** What one of those whom nobody drives had best be fired at, and how many cubes there are in it. */
  private best(v: Vehicle): readonly [Goal, number] | null {
    let is: readonly [Goal, number] | null = null;
    for (const g of this.goals(v)) {
      const n = Math.min(RESTS.most, g.p ? g.p.n * 0.2 : g.v ? g.v.load!.n + 60 : 0);
      if (n > (is?.[1] ?? MEANS.has * 2)) is = [g, n];
    }
    return is;
  }

  still(): boolean {
    return this.ready;
  }

  /** Somebody comes down where one is. */
  comes(v: Vehicle): Coming | null {
    const { shot, bout } = this;
    if (!shot || !bout.foes(shot.v, v)) return null;
    if (Math.hypot(v.x - shot.x, v.y - shot.y) > LANDS.shakes + 40) return null;
    return { x: shot.v.x, y: shot.v.y, in: this.left };
  }

  dodges(v: Vehicle): WayOut | null {
    if (!this.comes(v)) return null;
    const { x, y, goal } = this.shot!;
    const a = Math.hypot(v.x - x, v.y - y) > 12 ? Math.atan2(v.y - y, v.x - x) : v.a;
    return { a, knows: goal.v === v };
  }

  /** Whether its barrel or what that hangs in is in the way from one place to another. */
  bars([x, y, z]: Vec3, [tx, ty, tz]: Vec3): boolean {
    if (this.high < -80 || this.in?.v === this.game.me) return false;
    const [c, s] = [Math.cos(this.a), Math.sin(this.a)];
    const up = Math.sin(this.lean);
    for (let i = 1; i <= 12; i++) {
      const [dx, dy] = [x + ((tx - x) * i) / 12 - this.x, y + ((ty - y) * i) / 12 - this.y];
      const dz = z + ((tz - z) * i) / 12;
      const on = dx * c + dy * s;
      const side = Math.abs(dy * c - dx * s);
      if (Math.hypot(dx, dy) < 46 && dz < CANNON.hangs) return true;
      const off = dz - CANNON.hangs - on * up;
      if (on > -56 && on < CANNON.nose && Math.hypot(side, off) < (on > 40 ? 44 : 32)) return true;
    }
    return false;
  }

  // ---- who is fired, and at what

  /** All there is that somebody can be fired at. */
  private *goals(v: Vehicle): Generator<Goal> {
    const { game, bout } = this;
    for (const p of bout.planets) {
      if (p.k !== v.team) {
        if (p.n >= MEANS.has) yield { is: 'planet', x: p.x, y: p.y, p };
      } else if (v.load!.n >= MEANS.has) yield { is: 'home', x: p.x, y: p.y };
    }
    for (const o of game.vehicles) {
      if (!o.alive || o.taken || o.safe > 0 || !bout.foes(v, o) || o.load!.n < MEANS.has) continue;
      // where they are by the time one is there
      const t = this.flies(o.x, o.y) * 0.85;
      const [x, y] = [o.x + o.vx * t, o.y + o.vy * t];
      if (bout.housed(o, x, y) || bout.arena.inside(x, y) < FLIES.edge * 0.6) continue;
      if (Math.hypot(x - this.x, y - this.y) > FLIES.least) yield { is: 'foe', x, y, v: o };
    }
  }

  /** How many seconds it is to a place. */
  private flies(x: number, y: number): number {
    return FLIES.takes + Math.hypot(x - this.x, y - this.y) / FLIES.fast;
  }

  /** How high one is over the straight way half way there. */
  arc(far: number): number {
    return (FLIES.falls * sq(FLIES.takes + far / FLIES.fast)) / 8;
  }

  /** What there is the way somebody points: that of all there is which is nearest to it; or what stands
   * there out on the lawn, or a place on it. */
  private seeks(v: Vehicle, a: number): Goal {
    const { bout, x, y, game } = this;
    let best: Goal | null = null;
    let least = 1;
    for (const g of this.goals(v)) {
      const off = Math.abs(turn(a, Math.atan2(g.y - y, g.x - x)));
      const k = off / MEANS[g.is as 'planet' | 'home' | 'foe'];
      if (k < least) [best, least] = [g, k];
    }
    if (best) return best;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    let far: number = FLIES.lawn;
    const fits = (): boolean => bout.arena.inside(x + c * far, y + s * far) > FLIES.edge;
    while (far > FLIES.least && !fits()) far -= 40;
    const at = { x: x + c * far, y: y + s * far };
    let is: Solid | null = null;
    let most: number = MEANS.worth;
    game.world.near(at.x, at.y, MEANS.thing, (o) => {
      const { hold, launches } = o.model.kind;
      if (o.gone || hold !== 'fixed' || launches || bout.rim(o)) return;
      if (bout.arena.inside(o.x, o.y) < FLIES.edge * 0.6) return;
      const worth = bout.scrap.worth(o);
      if (worth > most) [is, most] = [o, worth];
    });
    const o = is as Solid | null;
    return o ? { is: 'thing', x: o.x, y: o.y } : { is: 'lawn', ...at };
  }

  rammed(v: Vehicle): boolean {
    const who = this.game.vehicles.indexOf(v);
    if (!this.may(v, who)) return false;
    this.takes(v, who);
    return true;
  }

  hit(): void {
    // it is of iron
  }

  /** Whether somebody means to be fired. */
  private may(v: Vehicle, who: number): boolean {
    if (!this.ready || this.bout.over || !v.alive || v.taken) return false;
    return v.driven || (this.means[who] ?? null) !== null;
  }

  /** Down its throat. */
  private takes(v: Vehicle, who: number): void {
    const { game } = this;
    this.to('holds');
    this.in = { v, who, from: [v.x, v.y, v.z] };
    v.taken = this;
    Object.assign(v, { held: 0, spin: 0, reels: 0, flips: 0, slams: 0, boosting: false });
    Object.assign(v, { braking: false, whips: false, gas: 0, pitch: 0, roll: 0, prey: null });
    Object.assign(this.hands, { side: 0, back: 0, free: false, asks: false });
    game.noise('gulp', this.x, this.y);
    game.fx.jolt(this.x, this.y, 3);
    if (v === game.me) game.felt = Math.max(game.felt, 0.6);
  }

  /** It is fired now. */
  private fires(): void {
    const { game, x, y } = this;
    const { v, who } = this.in!;
    const goal = this.goal!;
    this.in = null;
    this.to('fired');
    let [tx, ty] = [goal.x, goal.y];
    if (goal.p) {
      // at its skin, and not through its middle
      const a = Math.atan2(ty - y, tx - x);
      tx -= Math.cos(a) * goal.p.r * 0.5;
      ty -= Math.sin(a) * goal.p.r * 0.5;
    } else if (goal.v?.driven && !v.driven) {
      const a = game.roll() * Math.PI * 2;
      tx += Math.cos(a) * MISSES * game.roll();
      ty += Math.sin(a) * MISSES * game.roll();
    }
    const z = goal.p ? goal.p.high : game.world.height(tx, ty);
    const takes = this.flies(tx, ty);
    this.shot = { v, who, at: v.held, takes, goal, x: tx, y: ty, z, into: 3 };
    v.a = Math.atan2(ty - y, tx - x);
    [v.x, v.y, v.z] = [x, y, CANNON.hangs];
    const mine = v === game.me;
    for (const [k, until] of this.rests.entries()) {
      const rests = v.driven ? RESTS.driver : k === v.team ? RESTS.own : RESTS.others;
      this.rests[k] = Math.max(until, game.race.clock + rests);
    }
    this.turns[v.team]!++;
    game.did(v, 'shot');
    game.noise('woof', x, y);
    game.world.gust(x, y, 30, game.time);
    game.world.scare(x, y, 420);
    const on = CANNON.nose * 0.8;
    const [c, s] = [Math.cos(this.lean), Math.sin(this.lean)];
    const [dx, dy] = [Math.cos(this.a) * c, Math.sin(this.a) * c];
    fires(game.fx, x + dx * on, y + dy * on, CANNON.hangs + s * on, [dx, dy, s]);
    game.fx.jolt(x, y, 9);
    if (mine) game.felt = 1;
  }

  /** One is let go again. */
  private frees(v: Vehicle): void {
    v.taken = null;
    v.held = 0;
    v.pitch = v.roll = 0;
  }

  // ---- where whoever it has is

  carries(v: Vehicle, dt: number, c: Controls): void {
    v.held += dt;
    const { shot, in: is, hands } = this;
    const off = c.want === null ? 0 : turn(v.a, c.want);
    const keys = c.want === null;
    if (shot ? v === shot.v : v === is?.v) {
      const out = Math.max(0, Math.abs(off) - STEERS.from) / 0.5;
      hands.side = keys ? c.steer : Math.sign(off) * Math.min(1, out);
      hands.back = keys ? Number(c.brake) : Math.max(0, -Math.cos(off));
      const down = c.jump || c.boost;
      if (!down) hands.free = true;
      else if (hands.free) hands.asks = true;
    }
    if (shot) {
      this.flown(v, shot, dt);
      return;
    }
    if (!is) return;
    // in at its mouth, and down to its middle
    const k = Math.min(1, v.held / TAKES.for);
    const [x, y, z] = is.from;
    [v.vx, v.vy, v.vz] = [(this.x - x) / TAKES.for, (this.y - y) / TAKES.for, 0];
    if (k >= 1) v.vx = v.vy = 0;
    v.x = x + (this.x - x) * k;
    v.y = y + (this.y - y) * k;
    v.z = z + (CANNON.hangs - z) * k;
    v.up = v.z;
    v.flying = true;
    if (k < 1) return;
    if (v.driven) v.a += clamp(keys ? c.steer : off * 5, -1, 1) * TURNS.hands * dt;
    else if (this.goal) {
      const to = turn(v.a, Math.atan2(this.goal.y - this.y, this.goal.x - this.x));
      v.a += clamp(to, -TURNS.hands * 2 * dt, TURNS.hands * 2 * dt);
    }
  }

  /** One flies a step further: always so that they are down where they are to be when their time is
   * up, wherever that has moved to by now. */
  private flown(v: Vehicle, shot: Shot, dt: number): void {
    const left = shot.takes - (v.held - shot.at) + dt;
    if (left <= dt) {
      // there; it still flies on for as long as what it flies into takes
      [v.x, v.y, v.z] = [shot.x, shot.y, shot.z];
      return;
    }
    v.vx = (shot.x - v.x) / left;
    v.vy = (shot.y - v.y) / left;
    v.vz = (shot.z - v.z) / left + (FLIES.falls * left) / 2;
    v.x += v.vx * dt;
    v.y += v.vy * dt;
    v.z += v.vz * dt - (FLIES.falls * dt * dt) / 2;
    v.vz -= FLIES.falls * dt;
    v.a += turn(v.a, Math.atan2(v.vy, v.vx)) * Math.min(1, dt * 9);
    v.pitch = Math.atan2(v.vz, v.speed) * 0.8;
    v.up = v.z;
    v.flying = true;
  }

  // ---- so many seconds on

  private to(does: Cannon['does']): void {
    [this.does, this.t] = [does, 0];
  }

  step(dt: number): void {
    this.t += dt;
    this.tick++;
    const { does, t, game } = this;
    if (does === 'waits') this.waits(dt);
    else if (does === 'holds') this.holds(dt);
    else if (does === 'fired') {
      this.holdsUp(dt, LEANS.fires, 1);
      if (t > AWAY.stays) this.sinks();
    } else if (does === 'sinks') {
      this.high = -AWAY.deep * Math.min(1, t / AWAY.sinks);
      this.holdsUp(dt, LEANS.waits, 0);
      if (t > AWAY.sinks) this.to('away');
    } else if (does === 'away') {
      if (t > AWAY.for) {
        this.to('shakes');
        game.noise('rumble', this.x, this.y);
      }
    } else if (does === 'shakes') {
      this.pushes(dt, t / AWAY.warns);
      if (t > AWAY.warns) this.breaks();
    } else if (does === 'rises') {
      this.high = -AWAY.deep * Math.max(0, 1 - t / AWAY.rises);
      this.pushes(dt, 1);
      if (t > AWAY.rises) this.stands();
    }
    if (this.shot) this.sees(this.shot, dt);
  }

  /** It moves its barrel and its mouth there. */
  private holdsUp(dt: number, lean: number, open: number): void {
    this.lean += (lean - this.lean) * Math.min(1, dt * 9);
    this.open += (open - this.open) * Math.min(1, dt * 14);
  }

  /** It looks at whoever is near, and bows before those who mean to be fired. */
  private waits(dt: number): void {
    const { game, x, y } = this;
    let near: Vehicle | null = null;
    let least: number = TAKES.sees;
    let bows = false;
    for (const [i, v] of game.vehicles.entries()) {
      if (!v.alive || v.away || v.up > 70) continue;
      const [dx, dy] = [x - v.x, y - v.y];
      const far = Math.hypot(dx, dy);
      const may = this.may(v, i);
      const comes = v.vx * dx + v.vy * dy > 0;
      // those who come to be fired before those who only go by
      const off = may && comes ? far * 0.4 : far;
      if (off < least) [near, least, bows] = [v, off, may && comes];
      if (!may || !comes || far > TAKES.near) continue;
      this.takes(v, i);
      return;
    }
    if (near) {
      const to = turn(this.a, Math.atan2(near.y - y, near.x - x));
      this.a += to * Math.min(1, dt * TURNS.looks);
    }
    this.holdsUp(dt, bows ? LEANS.bows : LEANS.waits, Number(bows));
  }

  /** Somebody is in it: it points at what they do. */
  private holds(dt: number): void {
    const { game, x, y } = this;
    const { v, who } = this.in!;
    // nothing gets at them in there
    v.safe = Math.max(v.safe, 0.05);
    const means = this.means[who];
    this.goal = v.driven || !means ? this.seeks(v, v.a) : this.again(means);
    const { goal } = this;
    const to = turn(this.a, Math.atan2(goal.y - y, goal.x - x));
    this.a += clamp(to, -TURNS.points * dt, TURNS.points * dt);
    const burns = v.held - TAKES.for;
    const { asks } = this.hands;
    const for_ = v.driven ? (asks ? FUSE.least : FUSE.for) : FUSE.others;
    this.holdsUp(dt, LEANS.fires, Number(burns > for_ - 0.12));
    if (this.tick % 3 === 0 && burns > 0) lit(game.fx, this.look.fuse(), this.burnt);
    if (burns >= for_ && Math.abs(turn(this.a, Math.atan2(goal.y - y, goal.x - x))) < 0.1)
      this.fires();
  }

  /** The same goal, where it is by now; and another one if there is nothing to be had of it any more. */
  private again(g: Goal): Goal {
    const { v } = g;
    if (!v) return g;
    const { in: is, bout } = this;
    if (!v.alive || v.safe > 0 || bout.housed(v, v.x, v.y)) {
      const next = this.best(is!.v)?.[0] ?? this.about(is!.v);
      this.means[is!.who] = next;
      return next;
    }
    const t = this.flies(v.x, v.y) * 0.85;
    const [x, y] = [v.x + v.vx * t, v.y + v.vy * t];
    return bout.arena.inside(x, y) < FLIES.edge * 0.6 ? { ...g, x: v.x, y: v.y } : { ...g, x, y };
  }

  /** Something to come down on, whichever way that is. */
  private about(v: Vehicle): Goal {
    for (let i = 0; i < 8; i++) {
      const g = this.seeks(v, this.a + (i * Math.PI) / 4);
      if (g.is !== 'lawn') return g;
    }
    return this.seeks(v, this.a);
  }

  /** One is in the air: where they come down moves with what they want, and with who is there. */
  private sees(shot: Shot, dt: number): void {
    const { game, bout, hands, left } = this;
    const { v, goal } = shot;
    if (!v.alive) {
      this.frees(v);
      this.shot = null;
      return;
    }
    if (this.tick % 2) leaves(game.fx, v, 1 - left / shot.takes, MINE[ownerOf(game, shot.who)]!);
    if (!goal.p && left > 0.1) {
      const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
      let [mx, my] = [0, 0];
      if (v.driven) {
        mx = -s * hands.side * STEERS.side - c * hands.back * STEERS.back;
        my = c * hands.side * STEERS.side - s * hands.back * STEERS.back;
      }
      const at = this.under(shot, left);
      if (at) {
        const [dx, dy] = [at[0] - shot.x, at[1] - shot.y];
        const far = Math.hypot(dx, dy) || 1;
        const pulls = Math.min(STEERS.pulls * (v.driven ? 1 : STEERS.other), far / dt);
        mx += (dx / far) * pulls;
        my += (dy / far) * pulls;
      }
      const [nx, ny] = [shot.x + mx * dt, shot.y + my * dt];
      if (bout.arena.inside(nx, ny) > FLIES.edge * 0.5) [shot.x, shot.y] = [nx, ny];
    }
    const p = goal.p;
    const into = p !== undefined && Math.hypot(v.x - p.x, v.y - p.y, v.z - p.high) < p.r + 8;
    if (into ? --shot.into <= 0 : left <= 0) this.lands(shot);
  }

  /** Who is about where one comes down, as they will be by then. */
  private under({ v, x, y }: Shot, left: number): readonly [number, number] | null {
    let least: number = STEERS.near;
    let is: readonly [number, number] | null = null;
    for (const o of this.game.vehicles) {
      if (!o.alive || o.taken || o.safe > 0 || !this.bout.foes(v, o)) continue;
      // one who drives is given the chance to get away
      if (o.driven && !v.driven) continue;
      const at = [o.x + o.vx * left, o.y + o.vy * left] as const;
      const far = Math.hypot(at[0] - x, at[1] - y);
      if (far < least && !this.bout.housed(o, ...at)) [is, least] = [at, far];
    }
    return is;
  }

  /** Down, and on. */
  private lands({ v, who, goal }: Shot): void {
    const { game, bout } = this;
    const { fx, world } = game;
    this.shot = null;
    const { x, y } = v;
    const [vx, vy] = [v.vx, v.vy];
    this.frees(v);
    const keeps = goal.p || goal.is === 'home' ? LANDS.dome : LANDS.keeps;
    [v.vx, v.vy, v.vz] = [vx * keeps, vy * keeps, 0];
    if (v === game.me) game.felt = 1;
    if (goal.p) {
      if (fx.seen(x, y)) bang(fx, x, y, v.z, 2.2);
      fx.jolt(x, y, 8);
      game.noise('blast', x, y);
      if (v === game.me) game.behold(0.5);
      return;
    }
    v.z = world.height(x, y);
    v.up = 0;
    if (goal.is === 'home') return;
    const near = v.driven ? LANDS.driver : LANDS.other;
    let hit = false;
    for (const o of game.vehicles) {
      if (!o.alive || o.taken || o.safe > 0 || !bout.foes(v, o) || o.up > 60) continue;
      const [dx, dy] = [o.x - x, o.y - y];
      const far = Math.hypot(dx, dy) || 1;
      if (far > LANDS.shakes) continue;
      const housed = bout.housed(o, o.x, o.y);
      if (far < near + o.spec.hull.wide) {
        hit = true;
        [o.vx, o.vy] = [vx * 0.5, vy * 0.5];
        bout.pays(v, o, housed ? 0 : o.load!.n);
        game.wreck(o, v, 'FLATTENED');
        continue;
      }
      const hard = LANDS.throws * (1.2 - far / LANDS.shakes) * Math.sqrt(o.spec.mass);
      o.knock(o.x, o.y, (dx / far) * hard, (dy / far) * hard);
      o.toss(110, 0, 0);
      bout.hits(o, v, SHAKEN, x, y, 20);
      if (o === game.me) game.felt = 1;
    }
    const is = (ox: number, oy: number, half: number): boolean =>
      Math.hypot(ox - x, oy - y) < LANDS.driver + half;
    const { bite: r, high, hard } = LANDS;
    crushes(game, who, { x, y, r: 130, is }, { r, high, hard }, [vx * 0.6, vy * 0.6]);
    game.stomp(x, y, LANDS.stomps, v, LANDS.pressed);
    if (hit) {
      if (fx.seen(x, y)) bang(fx, x, y, 14, 1.8);
      game.noise('punch', x, y);
    }
  }

  // ---- down it goes, and the next one comes up

  private sinks(): void {
    this.to('sinks');
    this.game.world.remove(this.s);
    this.game.noise('rumble', this.x, this.y, 0.6);
  }

  /** Whoever is where it comes up had better not be. */
  private pushes(dt: number, much: number): void {
    const { game, x, y } = this;
    if (this.tick % 3 === 0) rumbles(game.fx, x, y, CANNON.r, much);
    for (const v of game.vehicles) {
      if (!v.alive || v.away || v.up > 60) continue;
      const [dx, dy] = [v.x - x || 0.01, v.y - y || 0.01];
      const far = Math.hypot(dx, dy);
      if (far > PUSHES.reach) continue;
      const hard = PUSHES.hard * much * dt;
      v.vx += (dx / far) * hard;
      v.vy += (dy / far) * hard;
    }
  }

  /** The ground opens: who is still there is thrown off, and what lies there goes to bits. */
  private breaks(): void {
    const { game, bout, x, y } = this;
    const { world } = game;
    this.to('rises');
    for (const v of game.vehicles) {
      if (!v.alive || v.away || v.up > 60) continue;
      const [dx, dy] = [v.x - x || 0.01, v.y - y || 0.01];
      const far = Math.hypot(dx, dy);
      if (far > CANNON.r + 24) continue;
      const hard = PUSHES.throws * Math.sqrt(v.spec.mass);
      v.knock(v.x, v.y, (dx / far) * hard, (dy / far) * hard);
      v.toss(130, 0, 0);
      if (v === game.me) game.felt = 1;
    }
    const under: Solid[] = [];
    world.near(x, y, CANNON.r, (o) => {
      if (o.model.kind.hold !== 'none') under.push(o);
    });
    for (const o of game.pieces.all)
      if (!o.gone && Math.hypot(o.px - x, o.py - y) < CANNON.r + 16) under.push(o);
    for (const o of under) game.ruins.crumble(o);
    world.land.fill(x, y, CANNON.r + 16);
    bout.scrap.blast(x, y, 0, 30, null);
    this.a = Math.PI / 2;
    [this.lean, this.open] = [LEANS.fires, 0];
    game.fx.jolt(x, y, 5);
    game.noise('landing', x, y, 0.7);
  }

  private stands(): void {
    const { game, x, y } = this;
    this.high = 0;
    this.to('waits');
    this.s = new Solid(game.world.model('cannon-base'), this.look.m.slice());
    game.world.adds(this.s);
    game.fx.jolt(x, y, 4);
    game.noise('land', x, y);
  }

  draw(r: Renderer): void {
    this.look.draw(r);
  }

  *print(): Generator<number> {
    yield this.t + this.a + this.lean + this.high;
    yield this.rests[0]! + this.turns[0]! - this.turns[1]!;
    yield DOES.indexOf(this.does);
    if (this.shot) yield this.shot.x + this.shot.y;
  }
}
