import { splash } from '../fx/cats';
import { HALF } from '../world/track';
import { Big, type Act } from './boss';
import type { Wagon } from './cats';
import type { Game } from './game';
import { Lash } from './lash';
import { lights, Paw, type Manner, type Mind } from './minds';
import type { Sight } from './rival';
import { idle, type Controls, type Vehicle } from './vehicle';

/** What it pulls, from the front, and how far from its middle each is hooked on to the next. */
const WAGONS: readonly Wagon[] = ['cat-wagon', 'cat-tanker', 'cat-woolly', 'cat-wagon', 'cat-rear'];
const HOOKS = { rig: 56.5, wagon: 47.5 } as const;
/** How it comes: along the road from so far behind the driver, thundering by so much faster than they
 * go, and at least so fast; it slows down once all of it is so far ahead. */
const PASSES = { behind: 480, faster: 140, least: 350, ahead: 60, most: 9 } as const;
/** How fast it goes, against the driver's own top speed, by how far off its tail is up the road:
 * slow enough to be shot at all along its side, and it waits for one who has been left behind. */
const FLEES: readonly (readonly [far: number, fast: number])[] = [
  [0, 0.7],
  [100, 0.7],
  [260, 0.6],
  [420, 0.4],
  [800, 0.2],
];
/** The same for a driver who has got in front of it, and how much less for one who is away from the
 * road. */
const CHASES = { fast: 0.94, off: 0.45, least: 45 } as const;
/** It winds along the road, so far to either side; and now and then it leans on whoever is beside it:
 * how long it lets that be seen, how long it leans, and how long it does not after. */
const WINDS = { wide: 13, slow: 0.45 } as const;
const LEANS = { warns: 0.7, for: 1.5, rests: 5, far: 38 } as const;
/** How much of what it could the rig feels while it still has something to hide behind. */
const SHIELD = 0.3;
/** What hangs behind one that is gone rolls on by itself, and goes up: the first of them after so
 * many seconds, the next so many later. */
const LOOSE = { first: 0.9, each: 0.4 } as const;
/** With nothing left to pull it turns on whoever did that: seconds it sees stars after each run. */
const ALONE = { dazed: 2.6, circles: 1.5 } as const;

const NECK: Manner = { sees: 0.4, warms: 0.45, bursts: 0.8, rests: 1.8 };
const GUN: Manner = { sees: 0.3, warms: 0.5, bursts: 0.9, rests: 1.25 };

/** Balls of wool: seconds between volleys, how long one can see it coming, how many, how far apart,
 * how long one flies, how big it is, and how far off they come down from where one will be. */
const WOOL = {
  every: 3.6,
  warns: 0.6,
  n: 3,
  apart: 0.24,
  takes: 1.2,
  r: 15,
  wild: 90,
  far: 620,
} as const;
/** Mice out of the hatch behind: seconds between two, how many may be about, how near one must be. */
const MICE = { every: 3.8, most: 3, near: 460 } as const;

/** What one of the wagons does while it is pulled along; let go, it only rolls. */
class Wagoner implements Mind {
  private readonly paw: Paw;
  private readonly tail: Lash;
  private next: number;
  private warm = 0;
  private left = 0;
  private mice: Vehicle[] = [];

  constructor(
    private readonly game: Game,
    private readonly own: number,
  ) {
    this.paw = new Paw(game, GUN, own);
    this.tail = new Lash(game);
    this.next = 2 + own;
  }

  reset(): void {}

  drive(v: Vehicle, on: Sight): Controls {
    const c = idle();
    if (!v.hook) {
      // it swings off to one side, wheels locked
      c.steer = this.own < 0.5 ? 0.5 : -0.5;
      return c;
    }
    if (v.name === 'cat-wagon' || v.name === 'cat-rear') c.fire = this.paw.pull(v, on);
    if (v.name === 'cat-woolly') this.throws(v, on);
    if (v.name === 'cat-rear') {
      this.tail.step(v, on.dt);
      this.lets(v, on);
    }
    return c;
  }

  /** A volley to where one will be, a ring on the ground for each. */
  private throws(v: Vehicle, on: Sight): void {
    const { game } = this;
    this.next -= on.dt;
    if (this.warm > 0) {
      this.warm -= on.dt;
      lights(game, v, v.spec.gun, 1 - this.warm / WOOL.warns, 6);
      if (this.warm > 0) return;
      this.left = WOOL.n;
      this.next = 0;
    }
    if (this.next > 0) return;
    const o = game.mission?.nearest(v, WOOL.far);
    if (!o || !v.has('gun')) {
      this.next = 0.4;
      return;
    }
    if (!this.left) {
      this.warm = WOOL.warns;
      return;
    }
    const first = this.left-- === WOOL.n;
    this.next = this.left ? WOOL.apart : WOOL.every * (0.8 + game.roll() * 0.4);
    const wild = (): number => (first ? 30 : WOOL.wild) * (game.roll() - 0.5) * 2;
    const [x, y] = [o.x + o.vx * WOOL.takes + wild(), o.y + o.vy * WOOL.takes + wild()];
    game.lobs.throw(v, v.muzzle(v.spec.gun), x, y, WOOL.takes, WOOL.r, 'wool');
    game.noise('thump', v.x, v.y, 0.8);
  }

  /** Out of its hatch, at whoever comes up behind it. */
  private lets(v: Vehicle, on: Sight): void {
    const { game } = this;
    this.next -= on.dt;
    if (this.next > 0) return;
    this.next = 0.5;
    const o = game.mission?.nearest(v, MICE.near);
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    if (!o || (o.x - v.x) * c + (o.y - v.y) * s > -40) return;
    this.mice = this.mice.filter((m) => m.alive);
    if (this.mice.length >= MICE.most) return;
    this.next = MICE.every * (0.8 + game.roll() * 0.4);
    const m = game.mission!.adds('cat-mouse', v.x - c * 72, v.y - s * 72, v.a + Math.PI);
    m.vx = v.vx * 0.5;
    m.vy = v.vy * 0.5;
    this.mice.push(m);
  }
}

/** LONG TOM, and all he pulls: he drives round and round, and is shot apart from behind. */
export class Train extends Big {
  /** What is still hooked on, from the front. */
  private readonly wagons: Vehicle[] = [];
  private readonly all: Vehicle[] = [];
  private readonly loose: {
    readonly v: Vehicle;
    readonly at: number;
    readonly by: Vehicle | null;
  }[] = [];
  private readonly paw: Paw;
  /** How far to the side of the road's middle he drives. */
  private lane = 0;
  private leans: number = LEANS.rests;
  private side = 0;

  constructor(game: Game, v: Vehicle) {
    super(game, v);
    this.paw = new Paw(game, NECK, 0.4);
  }

  // ---- what there is of him

  override brings(): void {
    const { game, v } = this;
    let to = v;
    for (const [i, name] of WAGONS.entries()) {
      const w = game.build(name, v.x, v.y, v.a);
      w.tag = v.tag;
      w.hook = { to, back: to === v ? HOOKS.rig : HOOKS.wagon, front: HOOKS.wagon };
      game.mission?.hides(w);
      game.enlist(w, new Wagoner(game, (i * 0.37) % 1));
      this.wagons.push(w);
      this.all.push(w);
      to = w;
    }
  }

  override get stands(): null {
    return null;
  }

  override owns(v: Vehicle): boolean {
    return v === this.v || this.all.includes(v);
  }

  protected override get whole(): number {
    const { wagons, v, all } = this;
    const l = [v, ...wagons];
    return l.reduce((n, { strain }) => n + Math.max(0, 1 - strain), 0) / (all.length + 1);
  }

  /** The end of his tail. */
  private get last(): Vehicle {
    return this.wagons.at(-1) ?? this.v;
  }

  /** From behind whoever is the last of those who drive, as long as he is. */
  override comes(): void {
    const { game, v } = this;
    const { course } = game.world;
    const at = (o: Vehicle): number => game.entry(o).s;
    const last = game.people.reduce((a, b) => (course.gap(at(a), at(b)) < 0 ? b : a));
    const from = at(last) - PASSES.behind;
    const fast = PASSES.least;
    // on the side of the road where that one is not
    this.lane = this.free(last);
    let back = 0;
    for (const w of [v, ...this.wagons]) {
      back += w === v ? 0 : w.hook!.back + w.hook!.front;
      const p = course.stand(from - back, this.lane);
      Object.assign(w, { x: p.x, y: p.y, a: p.a, z: game.world.height(p.x, p.y) });
      Object.assign(w, { vx: Math.cos(p.a) * fast, vy: Math.sin(p.a) * fast, ahead: fast });
      this.appears(w);
    }
  }

  /** The side of the road that somebody is not on. */
  private free({ near, spot }: Vehicle): number {
    if (!near || Math.abs(spot.d) > HALF + 30) return 0;
    return spot.d > 0 ? -LEANS.far : LEANS.far;
  }

  override feels(v: Vehicle, by: Vehicle): number {
    const much = super.feels(v, by);
    if (v !== this.v || !this.wagons.length) return much;
    if (!by.cat && this.game.now(by) === this.game.me)
      this.game.mission?.warns('shield', { text: 'SHOOT THE WAGONS OFF FIRST' });
    return much * SHIELD;
  }

  /** One of them is gone: whatever hung behind it is on its own now, and not for long. */
  override loses(v: Vehicle, by: Vehicle | null): void {
    const { wagons, game } = this;
    if (v.name === 'cat-tanker') {
      splash(game.fx, v.x, v.y, v.z + 34, 1.3);
      game.noise('splash', v.x, v.y);
    }
    const at = v === this.v ? 0 : wagons.indexOf(v);
    if (at < 0) return;
    const rest = wagons.splice(at).filter((w) => w !== v);
    v.hook = null;
    for (const [i, w] of rest.entries()) {
      w.hook = null;
      this.loose.push({ v: w, at: game.time + LOOSE.first + i * LOOSE.each, by });
    }
    if (v === this.v || wagons.length) return;
    game.behold(0.5);
    game.news.push({ text: 'ONLY THE HEAD IS LEFT!', tone: 'good' });
  }

  override holds(v: Vehicle, by: Vehicle | null): boolean {
    const before = this.gone;
    const held = super.holds(v, by);
    // all of him goes with his head
    if (held && !before) this.loses(v, by);
    return held;
  }

  override step(dt: number, tick: number): void {
    super.step(dt, tick);
    const { loose, game } = this;
    for (let i = loose.length - 1; i >= 0; i--) {
      const { v, at, by } = loose[i]!;
      if (game.time < at) continue;
      loose.splice(i, 1);
      game.wreck(v, by);
    }
  }

  // ---- what he does

  protected *lives(): Act {
    yield* this.passes();
    while (this.wagons.length) yield this.pulls();
    yield* this.roars(0.8);
    this.game.news.push({ text: 'NOW HE COMES FOR YOU!', tone: 'bad' });
    for (;;) {
      yield* this.charges(ALONE.dazed);
      for (let t: number = ALONE.circles; t > 0; t -= this.on.dt) {
        const c = this.pulls();
        c.fire = this.paw.pull(this.v, this.on);
        yield c;
      }
    }
  }

  /** Past all who drive, until the whole of him is ahead. */
  private *passes(): Act {
    const { game, v } = this;
    const { course } = game.world;
    game.noise('roar', game.me.x, game.me.y);
    for (let t: number = PASSES.most; t > 0; t -= this.on.dt) {
      let past = true;
      let along = 0;
      for (const o of game.people) {
        const s = o.near ? o.spot.s : game.entry(o).s;
        if (course.gap(s, this.last.spot.s) <= PASSES.ahead) past = false;
        if (o.near) along = Math.max(along, o.vx * Math.cos(v.a) + o.vy * Math.sin(v.a));
      }
      if (past) return;
      yield this.goes(Math.max(PASSES.least, along + PASSES.faster));
    }
  }

  /** Along the road at so many blocks a second. */
  private goes(fast: number): Controls {
    const { v, game } = this;
    const { course } = game.world;
    const c = idle();
    const to = course.stand(v.spot.s + 90 + Math.max(0, v.ahead) * 0.3, this.lane);
    c.want = Math.atan2(to.y - v.y, to.x - v.x);
    v.help = (fast * 1.08) / v.spec.top;
    c.gas = v.ahead < fast ? 1 : 0;
    c.brake = v.ahead > fast * 1.15 + 20;
    return c;
  }

  /** With whoever is after him behind him, beside him or before him. */
  private pulls(): Controls {
    const { game, v, on } = this;
    const { time } = game;
    const { course } = game.world;
    const it = game.nearest(this.last.x, this.last.y);
    const { top } = it.spec;
    let much: number = FLEES.at(-1)![1];
    let beside = false;
    if (it.alive && it.near) {
      const far = course.gap(it.spot.s, this.last.spot.s);
      const past = course.gap(v.spot.s, it.spot.s);
      const off = Math.abs(it.spot.d) > HALF * 2.4;
      beside = !off && far < 40 && past < 60;
      much = past > 60 && !off ? CHASES.fast : by(far) * (off && far > 100 ? CHASES.off : 1);
    }
    this.leans -= on.dt;
    if (this.leans < 0 && beside) {
      this.leans = LEANS.warns + LEANS.for + LEANS.rests * (0.7 + game.roll() * 0.6);
      this.side = Math.sign(it.spot.d - v.spot.d) || 1;
      game.noise('alarm', it.x, it.y, 0.8);
      if (it === game.me) game.mission?.warns('leans', { text: 'HE LEANS ON YOU!', tone: 'bad' });
    }
    const left = this.leans - LEANS.rests * 1.3;
    const want =
      this.side && this.leans > LEANS.rests && left < LEANS.for
        ? this.side * LEANS.far
        : Math.sin(time * WINDS.slow) * WINDS.wide;
    this.lane += (want - this.lane) * Math.min(1, on.dt * 2.6);
    const c = this.goes(Math.max(CHASES.least, top * much));
    c.fire = this.paw.pull(v, on);
    return c;
  }
}

/** How fast he goes when his tail is so far up the road. */
function by(far: number): number {
  let [x0, y0] = FLEES[0]!;
  for (const [x, y] of FLEES) {
    if (far <= x) return y0 + ((y - y0) * (far - x0)) / (x - x0 || 1);
    [x0, y0] = [x, y];
  }
  return y0;
}
