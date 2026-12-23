import { splash } from '../fx/cats';
import { Big, type Act } from './boss';
import type { Game } from './game';
import { Lash } from './lash';
import { lights } from './minds';
import { idle, type Controls, type Vehicle } from './vehicle';

/** What he does, one after another and round again. Each can be seen coming, and after his run at
 * somebody he stands there for a while: that is the time to shoot. */
const ACTS = [
  'claws',
  'coughs',
  'runs',
  'claws',
  'calls',
  'coughs',
  'claws',
  'runs',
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
/** For how long he sees stars after his run. */
const DAZED = 2.5;
/** Mice he calls, and how far beside him they come out. */
const MICE = { n: 2, more: 1, off: 74 } as const;

/** King Mittens, in the biggest cat there is. */
export class King extends Big {
  private angry = false;
  private readonly tail: Lash;
  private readonly home: readonly [number, number];

  constructor(game: Game, v: Vehicle) {
    super(game, v);
    this.home = [v.x, v.y];
    this.tail = new Lash(game);
  }

  /** Out of the hangar, right through its roof. */
  override comes(): void {
    this.game.mission?.razes('shed');
    super.comes();
  }

  protected override bursts(): void {
    const { v, game } = this;
    splash(game.fx, v.x, v.y, v.z + 40, 2.2);
    game.noise('splash', v.x, v.y);
  }

  // ---- what he does

  protected *lives(): Act {
    // somebody blew up the shed he slept in
    yield* this.waits(0.5);
    yield* this.roars(1.5);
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

  private *walks(long: number): Act {
    for (let t = long; t > 0 || this.tail.busy; t -= this.on.dt) {
      this.tail.step(this.v, this.on.dt);
      yield this.stroll(this.tail.busy ? 0.3 : 1);
    }
  }

  private *runs(): Act {
    yield* this.charges(DAZED);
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
}
