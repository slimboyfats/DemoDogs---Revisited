import { pow, sq } from '../engine/exact';
import { quake } from '../fx/cats';
import { M } from '../engine/materials';
import { turn } from '../world/course';
import { Big, type Act } from './boss';
import type { Game } from './game';
import { lights, Paw, type Manner } from './minds';
import type { Sight } from './rival';
import { FALL, idle, type Controls, type Vehicle } from './vehicle';

/** What he does, one after another and round again. */
const ACTS = ['jumps', 'marches', 'throws', 'jumps', 'marches', 'jumps', 'throws'] as const;
/** How much of him is gone when he loses his temper, and his cap. */
const ANGRY = 0.5;

/** His jump: how long he is down on his knees first, how fast he goes up, how far he gets at the
 * most, how much of the way they will have gone by then he reckons with, what it does to the ground,
 * and for how long he sees stars after. Once he is angry he jumps so many times before that. */
const LEAPS = { warns: 0.62, again: 0.28, up: 290, far: 620, leads: 0.8, r: 30, dazed: 2.4 };
const ANGRY_LEAPS = 3;
/** How far round the place he comes down on everybody is thrown, how high and how far; and how fast
 * at the most, for whoever is right under him: out of the way, but not out of the fight. */
const WAVE = { far: 185, up: 135, out: 210, most: { up: 270, out: 340 } } as const;
/** How he comes: from so high above the road, so fast, and so far ahead of the driver; from how far
 * off he comes after them that way, and how fast he goes up for it. */
const COMES = { high: 560, fast: 240, ahead: 165, far: 660, leaves: 560 } as const;

const GUNS: Manner = { sees: 0.2, warms: 0.45, bursts: 1.1, rests: 0.85 };
/** Seconds he marches at a time, and how near he wants to be. */
const MARCHES = { for: 3, near: 105 } as const;
/** Whoever is right in front of him is kicked: how near, how long he draws his leg back, how far
 * they fly, and how soon he may do it again. */
const KICKS = { near: 98, warns: 0.34, swings: 0.16, out: 330, up: 170, rests: 2.6 } as const;
/** What he throws comes down in a row, one after another, from before whoever he is after to well
 * past them: get out of the row. */
const THROWS = { warns: 0.7, n: 6, every: 0.13, takes: 1.15, r: 15, from: 0.55, to: 1.65 } as const;

const near = (dt: number, fast: number): number => Math.min(1, dt * fast);

/** General Boots. He is slow on his feet, but he need not walk: he jumps. */
export class General extends Big {
  private angry = false;
  private readonly guns: Paw;
  /** How far down on his knees he wants to be. */
  private knees = 0;
  /** Seconds until he may kick again. */
  private rests = 1;

  constructor(game: Game, v: Vehicle) {
    super(game, v);
    this.guns = new Paw(game, GUNS, 0.3);
  }

  override comes(): void {
    super.comes();
    this.drops();
  }

  /** Down out of the sky, on to the road ahead of whoever drives and is nearest. */
  private drops(): void {
    const { game, v, driver: o } = this;
    const { world } = game;
    const { fast, high, ahead } = COMES;
    const takes = (Math.sqrt(sq(fast) + 2 * FALL * high) - fast) / FALL;
    const go = Math.max(0, o.ahead) * takes + ahead;
    const { x, y } = o.near
      ? world.course.stand(o.spot.s + go)
      : { x: o.x + Math.cos(o.a) * go, y: o.y + Math.sin(o.a) * go };
    Object.assign(v, { x, y, z: world.height(x, y) + high, vx: 0, vy: 0, vz: -fast });
    v.a = Math.atan2(o.y - y, o.x - x);
    v.safe = takes + 0.4;
    game.lobs.marks(x, y, takes, LEAPS.r * 1.5);
    game.noise('whistle', x, y);
  }

  override drive(v: Vehicle, on: Sight): Controls {
    const c = super.drive(v, on);
    const { dt } = on;
    v.bend += (this.knees - v.bend) * near(dt, v.flying ? 7 : 11);
    v.giddy += (Number(this.dazed) - v.giddy) * near(dt, 4);
    this.rests -= dt;
    return c;
  }

  protected override bursts(): void {
    const { game, v } = this;
    game.fx.confetti(v.x, v.y, v.z + 90, 60);
  }

  // ---- what he does

  protected *lives(): Act {
    yield* this.falls();
    yield* this.roars(1.3);
    for (let i = 0; ; i++) {
      if (!this.angry && this.v.strain > ANGRY) yield* this.fumes();
      if (this.alone) yield* this.follows();
      yield* this[ACTS[i % ACTS.length]!]();
    }
  }

  /** Whether all who drive have gone off and left him. */
  private get alone(): boolean {
    const { alive, x, y } = this.driver;
    return alive && Math.hypot(x - this.v.x, y - this.v.y) > COMES.far;
  }

  /** Nobody gets rid of him like that: up he goes, out of the picture, and there he is again. */
  private *follows(): Act {
    const { game, v } = this;
    this.knees = 1;
    yield* this.waits(LEAPS.again);
    v.vz = COMES.leaves;
    v.z += 2;
    game.noise('jump', v.x, v.y);
    while (v.vz > 60) yield idle();
    this.drops();
    game.mission?.warns('follows', { text: 'HE COMES AFTER YOU!', tone: 'bad' });
    yield* this.falls();
  }

  /** Half of him is gone: his cap flies off, and he stamps his feet. */
  private *fumes(): Act {
    const { game, v } = this;
    this.angry = true;
    const cap = v.rig.part('cap');
    if (!cap.gone) game.tear(v, cap, 2);
    game.news.push({ text: 'NOW HE STAMPS HIS FEET!', tone: 'bad' });
    game.noise('roar', v.x, v.y);
    this.jaw = 1;
    for (let i = 0; i < 4; i++) {
      this.knees = 0.7;
      yield* this.waits(0.16);
      this.knees = 0;
      yield* this.waits(0.12);
      quake(game.fx, v.x, v.y, v.z, 14, M.puffDark);
      game.fx.jolt(v.x, v.y, 5);
      game.noise('land', v.x, v.y);
    }
    this.jaw = 0;
  }

  /** Up he goes, and down on whoever it is: there is a ring where that will be. */
  private *jumps(): Act {
    const { game, v } = this;
    const air = (2 * LEAPS.up) / FALL;
    let done = 0;
    for (; done < (this.angry ? ANGRY_LEAPS : 1); done++) {
      const o = this.prey();
      if (!o) break;
      const warns = done ? LEAPS.again : LEAPS.warns;
      const lead = (warns + air) * LEAPS.leads;
      const [dx, dy] = [o.x + o.vx * lead - v.x, o.y + o.vy * lead - v.y];
      const k = Math.min(1, LEAPS.far / (Math.hypot(dx, dy) || 1));
      const [x, y] = [v.x + dx * k, v.y + dy * k];
      game.lobs.marks(x, y, warns + air, LEAPS.r * 1.5);
      this.knees = 1;
      yield* this.waits(warns, { ...idle(), want: Math.atan2(dy, dx), gas: 0.3 });
      v.vx = (x - v.x) / air;
      v.vy = (y - v.y) / air;
      v.vz = LEAPS.up;
      v.z += 2;
      game.noise('jump', v.x, v.y);
      game.fx.thump(v.x, v.y, v.z, 200);
      game.fx.jolt(v.x, v.y, 4);
      yield* this.falls();
    }
    if (!done) {
      yield* this.waits(0.5);
      return;
    }
    this.knees = 0.35;
    yield* this.sees(LEAPS.dazed);
    this.knees = 0;
  }

  /** Until he is on the ground: his boots drawn up, and out again just before. */
  private *falls(): Act {
    const { game, v } = this;
    do {
      const high = v.z - game.world.height(v.x, v.y);
      const soon = (Math.sqrt(Math.max(0, sq(v.vz) + 2 * FALL * high)) + v.vz) / FALL;
      this.knees = soon > 0.3 ? 0.7 : 0.1;
      yield idle();
    } while (v.flying);
    this.lands();
  }

  /** So many tons on two boots: a hole in the road, and everybody about is thrown. */
  private lands(): void {
    const { game, v } = this;
    v.bend = 1;
    this.knees = 0;
    v.vx = v.vy = 0;
    game.stomp(v.x, v.y, LEAPS.r, v);
    for (const o of game.vehicles) {
      if (o === v || !o.alive || o.away || o.z - v.z > 40) continue;
      const [dx, dy] = [o.x - v.x, o.y - v.y];
      const far = Math.hypot(dx, dy) || 1;
      const k = (1 - far / WAVE.far) / Math.sqrt(o.spec.mass);
      if (k <= 0) continue;
      const push = WAVE.out * k * o.spec.mass;
      o.toss(WAVE.up * k, (game.roll() - 0.5) * 3 * k, (game.roll() - 0.5) * 3 * k);
      o.knock(o.x, o.y, (dx / far) * push, (dy / far) * push);
      const slow = Math.min(1, WAVE.most.out / (o.speed || 1));
      o.vx *= slow;
      o.vy *= slow;
      o.vz = Math.min(o.vz, WAVE.most.up);
    }
  }

  /** He walks up to them, both guns at work, and kicks whoever comes too near. */
  private *marches(): Act {
    const long = MARCHES.for * (this.angry ? 0.6 : 1);
    for (let t = long; t > 0; t -= this.on.dt) {
      if (this.inFront(KICKS.near) && this.rests < 0) yield* this.kicks();
      const c = this.walks();
      c.fire = this.guns.pull(this.v, this.on);
      yield c;
    }
  }

  private walks(): Controls {
    const { v } = this;
    const c = idle();
    const o = this.prey();
    if (!o) return c;
    c.want = Math.atan2(o.y - v.y, o.x - v.x);
    const far = Math.hypot(o.x - v.x, o.y - v.y);
    c.gas = far > MARCHES.near ? 1 : 0.2;
    c.brake = far < MARCHES.near && v.ahead > 20;
    return c;
  }

  /** A dog in front of his boots, no further off than so far. */
  private inFront(far: number): Vehicle | null {
    const { game, v } = this;
    for (const o of game.vehicles) {
      if (o.cat) break;
      if (!o.alive || o.safe > 0 || Math.hypot(o.x - v.x, o.y - v.y) > far) continue;
      if (Math.abs(turn(v.a, Math.atan2(o.y - v.y, o.x - v.x))) < 0.8) return o;
    }
    return null;
  }

  private *kicks(): Act {
    const { game, v } = this;
    const { warns, swings, near: reach, out, up } = KICKS;
    this.rests = KICKS.rests;
    for (let t = warns; t > 0; t -= this.on.dt) {
      v.lash += (-0.65 - v.lash) * near(this.on.dt, 14);
      yield { ...idle(), brake: true };
    }
    game.noise('jump', v.x, v.y);
    for (let t = 0; t < swings; t += this.on.dt) {
      v.lash = -0.65 + 1.95 * Math.min(1, t / swings);
      yield idle();
    }
    const o = this.inFront(reach + 26);
    if (o) {
      const { mass } = o.spec;
      const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
      o.knock(o.x - s * 6, o.y + c * 6, c * out * pow(mass, 0.6), s * out * pow(mass, 0.6));
      o.toss(up / pow(mass, 0.5), 2.4, 1.2);
      game.scrape(o, o.x - c * 14, o.y - s * 14, o.z + 14, 6, c * 90, s * 90, v);
      game.fx.jolt(o.x, o.y, 8);
      game.noise('crash', o.x, o.y);
      if (o === game.me) game.news.push({ text: 'KICKED!', tone: 'bad' });
    }
    for (let t = 0.3; t > 0; t -= this.on.dt) {
      v.lash *= Math.exp(-9 * this.on.dt);
      yield idle();
    }
    v.lash = 0;
  }

  /** A row of them out of his mouth, one after another. */
  private *throws(): Act {
    const { game, v } = this;
    this.jaw = 0.9;
    game.noise('roar', v.x, v.y, 0.45);
    for (let t = THROWS.warns; t > 0; t -= this.on.dt) {
      lights(game, v, v.spec.big, 1 - t / THROWS.warns, 8);
      yield { ...this.walks(), gas: 0 };
    }
    const o = this.prey();
    if (o) {
      const { n, every, takes, r, from, to } = THROWS;
      const [dx, dy] = [o.x + o.vx * takes - v.x, o.y + o.vy * takes - v.y];
      const all = n + (this.angry ? 3 : 0);
      for (let i = 0; i < all; i++) {
        const k = from + ((to - from) * i) / (all - 1);
        game.lobs.throw(v, v.muzzle(v.spec.big), v.x + dx * k, v.y + dy * k, takes, r, 'bomb');
        game.noise('thump', v.x, v.y, 0.9);
        yield* this.waits(every);
      }
    }
    this.jaw = 0;
    yield* this.waits(0.4);
  }

  /** He goes down on his knees, and there he sits. */
  protected override *dies(): Act {
    this.knees = 1;
    this.v.lash = 0;
    this.v.vx *= 0.4;
    this.v.vy *= 0.4;
    yield* super.dies();
  }
}
