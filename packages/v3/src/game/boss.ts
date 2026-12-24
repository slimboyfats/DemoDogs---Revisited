import { stars } from '../fx/cats';
import type { Game } from './game';
import { GARAGE } from './garage';
import type { Mind } from './minds';
import type { Sight } from './rival';
import { idle, type Controls, type Vehicle } from './vehicle';

/** How much more one of them feels while it sees stars, and how much of the harm a mate does: it is
 * for those who drive to bring it down. */
export const FEELS = { dazed: 1.9, mates: 0.35 } as const;
/** Seconds one takes to come apart, and those nothing hurts it yet when it has just come. */
const FALLS = 2.7;
const COMES = 1.6;
/** Its run at somebody: how long it scratches the ground first, how much faster it is then, how long
 * the run lasts and how far past them it goes. */
const RUN = { warns: 1, help: 2.5, for: 1.6, past: 150 } as const;

/** Something it does, from its beginning to its end: what its hands do at each moment of it. */
export type Act = Generator<Controls, void, void>;

/**
 * The big one a mission ends with. What it does is up to each of them (king.ts, train.ts,
 * boots.ts); that it is not there until its turn has come, that it takes many hits, that whoever
 * makes it run into something gets to shoot at it while it sees stars, and that it takes its time to
 * go is the same for all.
 */
export abstract class Big implements Mind {
  /** Whether it sees stars: it takes more harm then. */
  dazed = false;
  protected on!: Sight;
  /** How far its mouth is to be open. */
  protected jaw = 0;
  private life: Act | null = null;
  /** Seconds until all of it goes, once it has had enough; below 0 when it is gone. */
  private falling = 0;
  private felledBy: Vehicle | null = null;

  constructor(
    protected readonly game: Game,
    readonly v: Vehicle,
  ) {}

  /** All it does, as long as it can. */
  protected abstract lives(): Act;

  drive(v: Vehicle, on: Sight): Controls {
    this.on = on;
    this.life ??= this.lives();
    const c = this.life.next().value ?? idle();
    v.gape += (this.jaw - v.gape) * Math.min(1, on.dt * 9);
    return c;
  }

  reset(): void {}

  // ---- what it is to the mission

  /** What else belongs to it is enlisted now, after it. */
  brings(): void {}

  /** Whether that is a part of it. */
  owns(v: Vehicle): boolean {
    return v === this.v;
  }

  get name(): string {
    return GARAGE[this.v.name].name;
  }

  /** How much is left of it, 0 to 1; null for as long as it is not there. */
  get left(): number | null {
    if (this.v.away) return null;
    return this.gone ? 0 : this.whole;
  }

  /** Who is to be in the picture beside the driver; nobody where it drives along with them. */
  get stands(): Vehicle | null {
    return this.v.away || !this.v.alive ? null : this.v;
  }

  protected get whole(): number {
    return Math.max(0, 1 - this.v.strain);
  }

  /** Whether it has had enough: it comes apart, or has done so. */
  get gone(): boolean {
    return this.falling !== 0 || !this.v.alive;
  }

  /** There it is. */
  comes(): void {
    this.appears(this.v);
  }

  protected appears(v: Vehicle): void {
    v.away = v.asleep = false;
    v.dead = -1;
    v.safe = COMES;
  }

  /** How much more than another in its place a part of it feels what it is hit by. */
  feels(_v: Vehicle, by: Vehicle): number {
    const theirs = by.cat || by.driven ? 1 : FEELS.mates;
    return theirs * (this.dazed ? FEELS.dazed : 1) * (this.game.mission?.share ?? 1);
  }

  /** One of theirs was blown up, maybe a part of it. */
  loses?(v: Vehicle, by: Vehicle | null): void;

  /** Whether one that has had enough does not go up yet. */
  holds(v: Vehicle, by: Vehicle | null): boolean {
    if (v !== this.v || this.falling < 0) return false;
    if (!this.falling) {
      this.falling = FALLS;
      this.felledBy = by;
      this.life = this.dies();
      this.dazed = true;
      this.game.noise('roar', v.x, v.y);
      this.game.behold(0.7);
    }
    return true;
  }

  /** So many seconds on; once it has had enough blast after blast, and then all of it. */
  step(dt: number, tick: number): void {
    if (this.falling <= 0) return;
    const { game, v } = this;
    this.falling -= dt;
    if (tick % 26 === 0) {
      const { long, high } = v.spec.hull;
      const [a, far] = [game.roll() * Math.PI * 2, 14 + game.roll() * long * 0.67];
      const [x, y] = [v.x + Math.cos(a) * far, v.y + Math.sin(a) * far];
      game.blast(x, y, v.z + 14 + game.roll() * high * 1.25, 11 + game.roll() * 5, v);
    }
    if (this.falling > 0) return;
    this.falling = -1;
    game.wreck(v, this.felledBy);
    game.behold(1.1);
    for (const [i, r] of [34, 26, 26].entries())
      game.later(0.1 + i * 0.22, v.x + (i - 1) * 40, v.y + i * 14, v.z + 20, r, v);
    this.bursts();
  }

  /** What comes out of it when all of it goes. */
  protected bursts(): void {}

  // ---- what all of them can do

  /** Whoever of those who drive is nearest to it. */
  protected get driver(): Vehicle {
    return this.game.nearest(this.v.x, this.v.y);
  }

  /** Whom it is after: somebody who drives, unless another is much nearer. */
  protected prey(): Vehicle | null {
    return this.game.mission?.nearest(this.v, 1200) ?? null;
  }

  protected *waits(long: number, c = idle()): Act {
    for (let t = long; t > 0; t -= this.on.dt) yield c;
  }

  protected *roars(long: number): Act {
    this.game.noise('roar', this.v.x, this.v.y);
    this.game.fx.jolt(this.v.x, this.v.y, 7);
    this.jaw = 1;
    yield* this.waits(long);
    this.jaw = 0;
  }

  /** It scratches the ground, and runs: straight at where they were, and past them if they got out
   * of its way. */
  protected *charges(dazed: number): Act {
    const { game, v } = this;
    const o = this.prey();
    if (!o) return;
    game.noise('alarm', v.x, v.y);
    this.jaw = 0.5;
    let a = v.a;
    for (let t = RUN.warns; t > 0; t -= this.on.dt) {
      const soon = 0.35;
      a = Math.atan2(o.y + o.vy * soon - v.y, o.x + o.vx * soon - v.x);
      v.lash = Math.sin(t * 22) * 0.7;
      this.scratches();
      yield { ...idle(), want: a, gas: 0.35 };
    }
    v.help = RUN.help;
    let fastest = 0;
    for (let t = RUN.for; t > 0; t -= this.on.dt) {
      v.boost = 1;
      yield { ...idle(), want: a, gas: 1, boost: true };
      fastest = Math.max(fastest, v.ahead);
      if (fastest > 150 && v.ahead < fastest * 0.6) break;
      const past = (v.x - o.x) * Math.cos(a) + (v.y - o.y) * Math.sin(a);
      if (past > RUN.past) break;
    }
    v.help = 1;
    v.lash = 0;
    this.jaw = 0.35;
    game.fx.jolt(v.x, v.y, 6);
    yield* this.sees(dazed);
    this.jaw = 0;
  }

  /** Stars, for so many seconds: that is the time to shoot. */
  protected *sees(long: number): Act {
    const { game, v } = this;
    this.dazed = true;
    game.mission?.warns('dazed', { text: 'HE SEES STARS: SHOOT!', tone: 'good' });
    const { hull, mid } = v.spec;
    for (let t = long; t > 0; t -= this.on.dt) {
      const [c, s] = [Math.cos(v.a) * hull.long, Math.sin(v.a) * hull.long];
      stars(game.fx, v.x + c, v.y + s, v.z + Math.max(mid + 44, v.high - 14), 24, t);
      yield { ...idle(), brake: v.ahead > 20 };
    }
    this.dazed = false;
  }

  /** Earth flies from under its feet, or its wheels. */
  private scratches(): void {
    const { v, game } = this;
    const { fx } = game;
    if (!fx.seen(v.x, v.y)) return;
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const m = game.world.land.top(v.x, v.y);
    for (const { x, y } of v.spec.feet) {
      if (x > 0 && y < 0) continue;
      const [px, py] = [v.x + c * x - s * y, v.y + s * x + c * y];
      fx.dust(px, py, v.z + 2, m, 14, 0.5);
      fx.chip(px, py, v.z + 3, m, -c * 130, -s * 130, 1, 2);
    }
  }

  protected *dies(): Act {
    this.jaw = 1;
    this.v.help = 1;
    for (;;) {
      this.v.lash = Math.sin(this.game.time * 17) * 0.8;
      yield { ...idle(), brake: this.v.ahead > 60 };
    }
  }
}
