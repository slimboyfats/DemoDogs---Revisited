import { pow, sq } from '../engine/exact';
import { chain, rotation, translation, type Mat4, type Vec3 } from '../engine/math';
import { bang } from '../fx/arena';
import { awaits, billows, firework, thrust, wake } from '../fx/moon';
import { SHIP } from '../models/moon';
import { sizeOf } from '../models/things';
import { Solid } from '../world/solid';
import type { Bout } from './bout';
import type { Game } from './game';
import type { Vehicle } from './vehicle';
import type { Mark, Offer, Wonder } from './wonder';

/** Whoever drives into it faster than `from` sets it off, and is thrown back from it that fast. */
const LIGHTS = { from: 90, back: 260 } as const;
/** For how many seconds it burns before it gets off the ground. Its flame blows all away that is no
 * further off than `reach`, harder and harder; and as it goes whoever is still near to it loses such
 * a part of what they have on. */
const BURNS = { for: 1.9, reach: 230, hard: 900, sheds: 0.22, near: 120 } as const;
/** It flies off the way it was pushed: how far, how high, and for how many seconds. That is so low
 * that the picture has it in it, for whoever rammed it and comes after it too. It never gets nearer
 * to the edge than `off`, nor to the skin of a dome than `dome`. */
const FLIES = { far: 1000, high: 110, takes: 2.7, off: 420, dome: 330, turns: 5 } as const;
/** What stands in its way is blown apart: so big a blast, and the next one so many seconds later. */
const PLOUGHS = { r: 26, every: 0.14 } as const;
/** How many cubes come out of it, how far about they come down, and for about how many seconds that
 * goes on. */
const RAINS = { n: 600, wide: 430, for: 7 } as const;
/** What part of those they see in it whom nobody drives, and what of that if they went to the others;
 * and for how many seconds they leave it to whoever drives. */
const SEEMS = { all: 0.34, astray: 0.25, waits: 14 } as const;
/** How many seconds after that the next one comes, from how high, and how many that takes. */
const COMES = { after: 26, from: 1300, takes: 4.4 } as const;
/** How many blocks the flame comes out over its foot. */
const FLAME = SHIP.foot * 0.8;

const DOES = ['stands', 'burns', 'flies', 'away', 'comes'] as const;

const at: Mat4 = new Float32Array(16);

/**
 * The rocket in the middle of a moon base. Whoever rams it sets it off, and it goes the way it was
 * pushed, low over everybody's heads: over there it bursts, and all it was made of rains down over
 * that part of the arena, slowly, so that there is time to get there. So one had better push it
 * towards home. Some time later the next one comes down on its flame.
 */
export class Rocket implements Wonder {
  /** What it is doing, and for how many seconds. */
  does: (typeof DOES)[number] = 'stands';
  private t = 0;
  private tick = 0;
  /** It as it stands there. */
  private s: Solid;
  private readonly m: Mat4;
  private readonly scale: number;
  readonly x: number;
  readonly y: number;
  /** Which way it goes, and how far. */
  private a = 0;
  private far = 0;
  private rained = -99;
  /** From when on it may blow the next thing apart that is in its way. */
  private ploughs = 0;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
    s: Solid,
  ) {
    [this.s, this.x, this.y] = [s, s.x, s.y];
    this.m = s.m.slice();
    this.scale = sizeOf(s.model.name);
  }

  /** It flies: there is nothing on the ground to get out of the way of. */
  readonly bound = null;
  comes(): null {
    return null;
  }

  dodges(): null {
    return null;
  }

  /** What it stands beside is looked at like all that stands. */
  bars(): boolean {
    return false;
  }

  readonly deed = 'liftoff';
  readonly tips = ['Ram the rocket: blocks rain where you push it'] as const;

  get ready(): boolean {
    return this.does === 'stands';
  }

  /** On its way it is what all are after. */
  get going(): boolean {
    return this.does === 'burns' || this.does === 'flies';
  }

  /** And then all that comes down. */
  get calls(): boolean {
    return this.rain !== null;
  }

  still(): boolean {
    return this.ready;
  }

  *marks(): Generator<Mark> {
    const { x, y } = this;
    if (this.ready) yield { x, y, r: 3, whose: -1, does: 'waits' };
  }

  /** What there is to be had of it, as those see it whom nobody drives: by setting it off, which is
   * worth less if it would go to the others from where one comes from; or of what comes down. */
  offers(v: Vehicle): Offer | null {
    const { x, y, bout, rain } = this;
    const cubes = RAINS.n * SEEMS.all;
    if (rain) return { ...rain, cubes, lit: true };
    if (!this.ready || this.t < SEEMS.waits) return null;
    const home = bout.home(v);
    if (!home) return { x, y, cubes, lit: false };
    const a = Math.atan2(y - v.y, x - v.x);
    const ours = Math.cos(a) * (home.x - x) + Math.sin(a) * (home.y - y) > 0;
    return { x, y, cubes: cubes * (ours ? 1 : SEEMS.astray), lit: false };
  }

  /** Where all of it comes down, from when it is lit until about when it is down. */
  get rain(): { readonly x: number; readonly y: number } | null {
    const { game, does, rained } = this;
    if (does !== 'burns' && does !== 'flies' && game.time > rained + RAINS.for) return null;
    return {
      x: this.x + Math.cos(this.a) * this.far,
      y: this.y + Math.sin(this.a) * this.far,
    };
  }

  // ---- who sets it off

  /** A vehicle drives into it: whether that set it off. */
  rammed(v: Vehicle, speed: number): boolean {
    if (!this.ready || (speed < LIGHTS.from && !v.slams)) return false;
    const { x, y } = this;
    this.lights(v.speed < 40 ? Math.atan2(y - v.y, x - v.x) : Math.atan2(v.vy, v.vx));
    const far = Math.hypot(v.x - x, v.y - y) || 1;
    const [c, s] = [(v.x - x) / far, (v.y - y) / far];
    const back = LIGHTS.back - (v.vx * c + v.vy * s);
    v.vx += c * back;
    v.vy += s * back;
    if (v === this.game.me) this.game.felt = 1;
    this.game.did(v, 'liftoff');
    return true;
  }

  /** Something burst beside it that somebody sent there. */
  hit(by: Vehicle | null): void {
    if (!this.ready) return;
    this.lights(by ? Math.atan2(this.y - by.y, this.x - by.x) : this.game.roll() * Math.PI * 2);
  }

  /** It burns from now on, and goes that way. */
  private lights(a: number): void {
    const { game, x, y } = this;
    this.to('burns');
    this.a = a;
    this.far = this.reach(a);
    game.world.remove(this.s);
    game.noise('liftoff', x, y);
    game.noise('punch', x, y);
    game.fx.jolt(x, y, 6);
    game.news.push({ text: 'LIFT OFF!', big: true, tone: 'good', extra: true });
  }

  /** How far it may go that way: not out of the arena, and into nobody's dome. */
  private reach(a: number): number {
    const { arena } = this.bout;
    const fits = (far: number): boolean => {
      const [x, y] = [this.x + Math.cos(a) * far, this.y + Math.sin(a) * far];
      return (
        arena.inside(x, y) > FLIES.off &&
        arena.homes.every((h) => Math.hypot(h.x - x, h.y - y) > h.r + FLIES.dome)
      );
    };
    let far: number = FLIES.far;
    while (far > 300 && !fits(far)) far -= 50;
    return far;
  }

  private to(does: Rocket['does']): void {
    [this.does, this.t] = [does, 0];
  }

  // ---- so many seconds on

  step(dt: number): void {
    this.t += dt;
    const { t, x, y, does } = this;
    const { fx } = this.game;
    const tick = this.tick++;
    const rain = tick % 2 ? null : this.rain;
    if (rain) awaits(fx, rain.x, rain.y, this.game.world.height(rain.x, rain.y), RAINS.wide * 0.6);
    if (does === 'burns') {
      this.blows(dt, tick, 0.25 + (0.75 * t) / BURNS.for);
      if (tick % 2) thrust(fx, x, y, FLAME, [0, 0, -1], 40);
      if (t > BURNS.for) this.leaves();
    } else if (does === 'flies') {
      const k = t / FLIES.takes;
      if (k >= 1) {
        this.bursts();
        return;
      }
      const [foot, up] = this.flight(k);
      const [[px, py, pz], [ux, uy, uz]] = [foot, up];
      if (t > this.ploughs) this.clears(foot, up);
      if (tick % 2) thrust(fx, px, py, pz + FLAME, [-ux, -uy, -uz], 80);
      if (tick % 4 === 0) wake(fx, px - ux * 40, py - uy * 40, pz - uz * 40, 34);
      if (tick % 4 === 1 && k < 0.35) billows(fx, x, y, 0, 1 - k * 2);
    } else if (does === 'away') {
      if (t > COMES.after) {
        this.to('comes');
        this.game.noise('landing', x, y);
      }
    } else if (does === 'comes') {
      const high = this.above(t / COMES.takes);
      if (tick % 2) thrust(fx, x, y, high + FLAME, [0, 0, -1], 60);
      if (high < 260) this.blows(dt, tick, 1 - high / 260);
      if (t >= COMES.takes) this.lands();
    }
  }

  /** How high up the next one is, `k` (0 to 1) of its way down. */
  private above(k: number): number {
    return COMES.from * sq(1 - Math.min(1, k));
  }

  /** Where its foot is, `k` (0 to 1) of its way there, and which way its nose points: straight up at
   * first, and level by the end. */
  private flight(k: number): readonly [foot: Vec3, up: Vec3] {
    const u = pow(k, 1.7);
    const left = 1 - u;
    const on = this.far * pow(u, 1.35);
    const [up, along] = [FLIES.high * 2.6 * pow(left, 1.6), this.far * 1.35 * pow(u, 0.35)];
    const l = Math.hypot(up, along) || 1;
    const [c, s] = [Math.cos(this.a), Math.sin(this.a)];
    return [
      [this.x + c * on, this.y + s * on, FLIES.high * (1 - pow(left, 2.6))],
      [(c * along) / l, (s * along) / l, up / l],
    ];
  }

  /** It is there with its foot, and points that way: if something stands in it that goes to pieces. */
  private clears([x, y, z]: Vec3, [ux, uy, uz]: Vec3): void {
    const { game } = this;
    const long = SHIP.high * this.scale;
    const [dx, dy, dz] = [ux * long, uy * long, uz * long];
    // through its middle and along both of its sides
    const wide = SHIP.r * this.scale * 0.8;
    const [c, s] = [Math.cos(this.a) * wide, Math.sin(this.a) * wide];
    let first = 2;
    let side = 0;
    game.world.near(x + dx / 2, y + dy / 2, long / 2, (o) => {
      for (const k of [0, -1, 1]) {
        const [ax, ay] = [x - s * k, y + c * k];
        const met = o.way(ax, ay, z, ax + dx, ay + dy, z + dz);
        if (met && met.t < first) [first, side] = [met.t, k];
      }
    });
    if (first > 1) return;
    this.ploughs = this.t + PLOUGHS.every;
    game.blast(x - s * side + dx * first, y + c * side + dy * first, z + dz * first, PLOUGHS.r);
  }

  /** Its flame strikes the ground: it blows everybody there away. */
  private blows(dt: number, tick: number, much: number): void {
    const { game, x, y } = this;
    if (tick % 3 === 0) billows(game.fx, x, y, 0, much);
    game.fx.jolt(x, y, 34 * dt * much);
    for (const v of game.vehicles) {
      if (!v.alive || v.away || v.up > 90) continue;
      const [dx, dy] = [v.x - x || 0.01, v.y - y || 0.01];
      const far = Math.hypot(dx, dy);
      if (far > BURNS.reach) continue;
      const hard = (BURNS.hard * much * dt * (1.15 - far / BURNS.reach)) / Math.sqrt(v.spec.mass);
      v.vx += (dx / far) * hard;
      v.vy += (dy / far) * hard;
    }
  }

  /** Off it goes. */
  private leaves(): void {
    const { game, bout, x, y } = this;
    this.to('flies');
    this.ploughs = 0;
    bout.scrap.blast(x, y, 0, 40, null);
    this.hurls(BURNS.near, BURNS.sheds);
    bang(game.fx, x, y, 10, 1.8);
    game.world.gust(x, y, 26, game.time);
    game.fx.jolt(x, y, 7);
  }

  /** Whoever is so near is thrown off, up as well, and loses some. */
  private hurls(near: number, sheds: number): void {
    const { game, bout, x, y } = this;
    for (const v of game.vehicles) {
      if (!v.alive || v.away || v.up > 90) continue;
      const [dx, dy] = [v.x - x || 0.01, v.y - y || 0.01];
      const far = Math.hypot(dx, dy);
      if (far > near + v.spec.hull.long) continue;
      const hard = 330 * Math.sqrt(v.spec.mass);
      v.knock(v.x, v.y, (dx / far) * hard, (dy / far) * hard);
      v.toss(90, 0, 0);
      bout.sheds(v, Math.ceil(v.load!.n * sheds), x, y, 20, 160);
      if (v === game.me) game.felt = 1;
    }
  }

  /** Over there: all it was made of comes down again, a cube at a time. */
  private bursts(): void {
    const { game, bout } = this;
    const [foot, up] = this.flight(1);
    const half = (SHIP.high * this.scale) / 2;
    const [x, y, z] = foot.map((n, i) => n + up[i]! * half) as [number, number, number];
    this.to('away');
    this.rained = game.time;
    const { cells } = game.world.model('ship').vol;
    const { drag, fall } = game.world.air;
    for (let i = 0; i < RAINS.n; i++) {
      let m = 0;
      for (let k = 0; k < 40 && !m; k++) m = cells[Math.floor(game.roll() * cells.length)]!;
      const a = game.roll() * Math.PI * 2;
      // as fast as the air lets it get that far, or as it is down by then
      const v = Math.sqrt(game.roll()) * RAINS.wide * (drag || Math.sqrt(fall / (2 * z)));
      bout.scrap.add(
        x + (game.roll() - 0.5) * 60,
        y + (game.roll() - 0.5) * 60,
        z + (game.roll() - 0.5) * 30,
        Math.cos(a) * v,
        Math.sin(a) * v,
        -60 + game.roll() * 320,
        m || 1,
      );
    }
    firework(game.fx, x, y, z);
    game.noise('burst', x, y);
    game.fx.jolt(x, y, 5);
    game.news.push({ text: 'CATCH THEM!', big: true, tone: 'good' });
  }

  /** The next one is there. */
  private lands(): void {
    const { game, bout, x, y } = this;
    const { world } = game;
    this.hurls(60, 0.1);
    // nothing is left where it stands
    const under: Solid[] = [];
    world.near(x, y, 44, (o) => {
      if (o.model.kind.hold === 'loose') under.push(o);
    });
    for (const o of game.pieces.all)
      if (!o.gone && Math.hypot(o.px - x, o.py - y) < 60) under.push(o);
    for (const o of under) game.ruins.crumble(o);
    world.land.fill(x, y, 60);
    bout.scrap.blast(x, y, 0, 30, null);
    this.s = new Solid(world.model('ship'), this.m.slice());
    world.adds(this.s);
    this.to('stands');
    game.fx.jolt(x, y, 5);
    game.noise('land', x, y);
  }

  // ---- the picture

  draw(): void {
    const { does, x, y, t } = this;
    if (does === 'stands' || does === 'away') return;
    const { world, time } = this.game;
    const upright: Vec3 = [0, 0, 1];
    // it shakes more and more while it burns
    const much = 0.4 + (1.6 * t) / BURNS.for;
    const [p, up]: readonly [Vec3, Vec3] =
      does === 'burns'
        ? [[x + Math.sin(time * 83) * much, y + Math.sin(time * 71 + 1) * much, 0], upright]
        : does === 'comes'
          ? [[x, y, this.above(t / COMES.takes)], upright]
          : this.flight(Math.min(1, t / FLIES.takes));
    const lean = Math.atan2(Math.hypot(up[0], up[1]), up[2]);
    const roll = does === 'flies' ? sq(t / FLIES.takes) * FLIES.turns : 0;
    at.set(
      chain(
        translation(...p),
        rotation(2, this.a),
        rotation(1, lean),
        rotation(2, roll - this.a),
        translation(-x, -y, 0),
        this.m,
      ),
    );
    const model = world.model('ship');
    world.afar(model, model.h, at, p[0], p[1]);
  }

  *print(): Generator<number> {
    yield this.t + this.a + this.far;
    yield DOES.indexOf(this.does);
  }
}
