import { splash, stars } from '../fx/cats';
import { turn } from '../world/course';
import { Big } from './boss';
import type { Game } from './game';
import { lights } from './minds';
import type { Sight } from './rival';
import { idle, type Controls, type Vehicle } from './vehicle';

/** What he does, one after another and round again. Each can be seen coming, and after his run at
 * somebody he stands there for a while: that is the time to shoot. */
const ACTS = [
  'claws',
  'coughs',
  'charges',
  'claws',
  'calls',
  'coughs',
  'claws',
  'charges',
  'coughs',
  'calls',
] as const;

/** Seconds he walks between two of them, and how much less that is once he is angry; how much of him
 * is gone by then. */
const WALKS = { for: 1.25, angry: 0.6, from: 0.5 } as const;
/** How near he comes, how fast he walks, and how far from where he slept he goes at the most. */
const KEEPS = { far: 190, fast: 76, home: 560 } as const;
const CLAWS = { warns: 0.6, for: 1.8, rests: 0.35 } as const;
/** Hairballs: how long he retches, how many, how far apart, how long one flies and how big it is. */
const COUGHS = { warns: 0.8, n: 5, more: 3, every: 0.17, takes: 1.25, r: 15, wild: 210 } as const;
/** His run: how long he scratches the ground first, how fast he gets, how long it lasts, and for how
 * long he sees stars after. */
const CHARGE = { warns: 1, help: 2.5, for: 1.6, past: 150, dazed: 2.5 } as const;
/** Mice he calls, and how far beside him they come out. */
const MICE = { n: 2, more: 1, off: 74 } as const;
/** His tail: how near behind him one must be, how long it is held up first, how long it swings, how
 * far it reaches and how long he leaves it alone after. */
const TAIL = { near: 150, warns: 0.45, swings: 0.28, reach: 128, rests: 2.6 } as const;

type Act = Generator<Controls, void, void>;

/** King Mittens, in the biggest cat there is. */
export class King extends Big {
  private on!: Sight;
  private life: Act = this.lives();
  private jaw = 0;
  private angry = false;
  private tail = TAIL.rests;
  private readonly home: readonly [number, number];

  constructor(game: Game, v: Vehicle) {
    super(game, v);
    this.home = [v.x, v.y];
  }

  /** Out of the hangar, right through its roof. */
  override comes(): void {
    this.game.mission?.razes('shed');
    super.comes();
  }

  protected falls(): void {
    this.life = this.dies();
    this.dazed = true;
  }

  protected override bursts(): void {
    const { v, game } = this;
    splash(game.fx, v.x, v.y, v.z + 40, 2.2);
    game.noise('splash', v.x, v.y);
  }

  drive(v: Vehicle, on: Sight): Controls {
    this.on = on;
    const c = this.life.next().value ?? idle();
    v.gape += (this.jaw - v.gape) * Math.min(1, on.dt * 9);
    return c;
  }

  // ---- what he does

  private *lives(): Act {
    yield* this.wakes();
    for (let i = 0; ; i++) {
      if (!this.angry && this.v.strain > WALKS.from) {
        this.angry = true;
        this.game.news.push({ text: 'HE IS ANGRY NOW!', tone: 'bad' });
        yield* this.roars(0.9);
      }
      yield* this[ACTS[i % ACTS.length]!]();
      yield* this.walks(WALKS.for * (this.angry ? WALKS.angry : 1));
    }
  }

  /** Somebody blew up the shed he slept in. */
  private *wakes(): Act {
    yield* this.waits(0.5);
    yield* this.roars(1.5);
  }

  private *roars(long: number): Act {
    this.game.noise('roar', this.v.x, this.v.y);
    this.game.fx.jolt(this.v.x, this.v.y, 7);
    this.jaw = 1;
    yield* this.waits(long);
    this.jaw = 0;
  }

  private *waits(long: number): Act {
    for (let t = long; t > 0; t -= this.on.dt) yield idle();
  }

  private *walks(long: number): Act {
    for (let t = long; t > 0; t -= this.on.dt) {
      yield this.stroll();
      yield* this.whips();
    }
  }

  private *claws(): Act {
    const { game, v } = this;
    for (let t = CLAWS.warns; t > 0; t -= this.on.dt) {
      lights(game, v, v.spec.gun, 1 - t / CLAWS.warns, 5);
      yield this.stroll(0.4);
    }
    const long = CLAWS.for * (this.angry ? 1.35 : 1);
    for (let t = long; t > 0; t -= this.on.dt) yield { ...this.stroll(0.55), fire: true };
    yield* this.waits(CLAWS.rests);
  }

  private *coughs(): Act {
    const { game, v } = this;
    this.jaw = 0.9;
    game.noise('roar', v.x, v.y, 0.45);
    for (let t = COUGHS.warns; t > 0; t -= this.on.dt) {
      lights(game, v, v.spec.big, 1 - t / COUGHS.warns, 8);
      yield this.stroll(0.2);
    }
    const n = COUGHS.n + (this.angry ? COUGHS.more : 0);
    for (let i = 0; i < n; i++) {
      this.throws(i);
      yield* this.waits(COUGHS.every);
    }
    this.jaw = 0;
    yield* this.waits(0.4);
  }

  /** One of them, the first at whoever he is after, the others about there. */
  private throws(i: number): void {
    const { game, v } = this;
    const o = this.prey();
    if (!o) return;
    const takes = COUGHS.takes + game.roll() * 0.4;
    const wild = (): number => (i ? (game.roll() - 0.5) * COUGHS.wild : 0);
    const lead = takes * (i ? game.roll() : 0.8);
    game.lobs.throw(
      v,
      v.muzzle(v.spec.big),
      o.x + o.vx * lead + wild(),
      o.y + o.vy * lead + wild(),
      takes,
      COUGHS.r,
    );
    game.noise('thump', v.x, v.y, 0.9);
  }

  private *charges(): Act {
    const { game, v } = this;
    const o = this.prey();
    if (!o) return;
    game.noise('alarm', v.x, v.y);
    this.jaw = 0.5;
    let a = v.a;
    for (let t = CHARGE.warns; t > 0; t -= this.on.dt) {
      // he scratches the ground, and turns to where they will be
      const soon = 0.35;
      a = Math.atan2(o.y + o.vy * soon - v.y, o.x + o.vx * soon - v.x);
      v.lash = Math.sin(t * 22) * 0.7;
      this.scratches();
      yield { ...idle(), want: a, gas: 0.35 };
    }
    v.help = CHARGE.help;
    let fastest = 0;
    for (let t = CHARGE.for; t > 0; t -= this.on.dt) {
      v.boost = 1;
      yield { ...idle(), want: a, gas: 1, boost: true };
      fastest = Math.max(fastest, v.ahead);
      if (fastest > 150 && v.ahead < fastest * 0.6) break;
      const past = (v.x - o.x) * Math.cos(a) + (v.y - o.y) * Math.sin(a);
      if (past > CHARGE.past) break;
    }
    v.help = 1;
    v.lash = 0;
    this.jaw = 0.35;
    this.dazed = true;
    game.fx.jolt(v.x, v.y, 6);
    game.mission?.warns('dazed', { text: 'HE SEES STARS: SHOOT!', tone: 'good' });
    for (let t: number = CHARGE.dazed; t > 0; t -= this.on.dt) {
      const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
      stars(game.fx, v.x + c * 66, v.y + s * 66, v.z + 96, 24, t);
      yield { ...idle(), brake: v.ahead > 20 };
    }
    this.dazed = false;
    this.jaw = 0;
  }

  private *calls(): Act {
    const { game, v } = this;
    yield* this.roars(0.7);
    const n = MICE.n + (this.angry ? MICE.more : 0);
    for (let i = 0; i < n; i++) {
      const a = v.a + (i % 2 ? 1.2 : -1.2) + (i > 1 ? Math.PI : 0);
      const [x, y] = [v.x + Math.cos(a) * MICE.off, v.y + Math.sin(a) * MICE.off];
      game.mission?.adds('cat-mouse', x, y, a);
      yield* this.waits(0.25);
    }
  }

  /** Whoever sneaks up from behind has his tail to deal with. */
  private *whips(): Act {
    const { game, v } = this;
    this.tail -= this.on.dt;
    if (this.tail > 0) return;
    const behind = (o: Vehicle, reach: number): boolean =>
      o.alive &&
      !o.cat &&
      Math.hypot(o.x - v.x, o.y - v.y) < reach &&
      Math.abs(turn(v.a, Math.atan2(o.y - v.y, o.x - v.x))) > 1.9;
    if (!game.vehicles.some((o) => behind(o, TAIL.near))) return;
    this.tail = TAIL.rests;
    for (let t = TAIL.warns; t > 0; t -= this.on.dt) {
      v.lash += (-1 - v.lash) * Math.min(1, this.on.dt * 12);
      yield this.stroll(0.3);
    }
    game.noise('jump', v.x, v.y);
    for (let t = TAIL.swings; t > 0; t -= this.on.dt) {
      v.lash = 1 - (2 * t) / TAIL.swings;
      yield idle();
    }
    for (const o of game.vehicles) {
      if (!behind(o, TAIL.reach + 40)) continue;
      const [dx, dy] = [o.x - v.x, o.y - v.y];
      const far = Math.hypot(dx, dy) || 1;
      o.knock(o.x + dy * 0.1, o.y - dx * 0.1, (dx / far) * 250, (dy / far) * 250);
      o.toss(110 / o.spec.mass, 0, 2.5);
      game.scrape(o, o.x - dx * 0.2, o.y - dy * 0.2, o.z + 12, 6, dx, dy, v);
      game.fx.jolt(o.x, o.y, 6);
      game.noise('crash', o.x, o.y);
    }
    while (Math.abs(v.lash) > 0.05) {
      v.lash *= Math.exp(-6 * this.on.dt);
      yield this.stroll(0.5);
    }
    v.lash = 0;
  }

  private *dies(): Act {
    this.jaw = 1;
    this.v.help = 1;
    for (;;) {
      this.v.lash = Math.sin(this.game.time * 17) * 0.8;
      yield idle();
    }
  }

  // ---- how he does it

  /** Whom he is after: the driver, unless another is much nearer. */
  private prey(): Vehicle | null {
    return this.game.mission?.nearest(this.v, 1200) ?? null;
  }

  /** He walks up to them, through whatever stands in between. */
  private stroll(part = 1): Controls {
    const { v } = this;
    const c = idle();
    const o = this.prey();
    if (!o) return c;
    const [hx, hy] = this.home;
    const out = Math.hypot(o.x - hx, o.y - hy);
    // no further than he likes to go from home
    const k = Math.min(1, KEEPS.home / out);
    const [x, y] = [hx + (o.x - hx) * k, hy + (o.y - hy) * k];
    c.want = Math.atan2(y - v.y, x - v.x);
    const far = Math.hypot(x - v.x, y - v.y);
    const fast = KEEPS.fast * part * (this.angry ? 1.3 : 1);
    // near enough he only turns to them
    c.gas = far > KEEPS.far ? (v.ahead < fast ? 1 : 0) : v.ahead < 12 ? 0.3 : 0;
    c.brake = far < KEEPS.far && v.ahead > 25;
    return c;
  }

  private scratches(): void {
    const { v, game } = this;
    const { fx } = game;
    if (!fx.seen(v.x, v.y)) return;
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const m = game.world.land.top(v.x, v.y);
    for (const [x, y] of [
      [-40, -33],
      [-40, 33],
      [40, 33],
    ] as const) {
      fx.dust(v.x + c * x - s * y, v.y + s * x + c * y, v.z + 2, m, 14, 0.5);
      fx.chip(v.x + c * x - s * y, v.y + s * x + c * y, v.z + 3, m, -c * 130, -s * 130, 1, 2);
    }
  }
}
