import { M } from '../engine/materials';
import { chain, rotation, scaling, translation, type Vec3 } from '../engine/math';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import { bang, glints } from '../fx/arena';
import { cheers } from '../fx/cheers';
import type { Effects } from '../fx/effects';
import { GIFT, GIFTS } from '../models/gift';
import type { Stand } from '../world/course';
import type { Rules } from '../world/pitch';
import type { Bout } from './bout';
import type { Game } from './game';
import { lookOf } from './looks';
import type { New } from './unpacks';
import type { Vehicle } from './vehicle';

/** How far ahead of whoever drives it stands as they set out: a second away, and short of the crates that
 * stand there anyway. */
const AHEAD: Readonly<Record<Rules, number>> = { teams: 196, solo: 196 };
/** Whoever drives has it from so near on, beside their own hull: nobody is to go by it by a hair. */
const GRIP = 40;
/** Whoever went by it is come after: once it is so far off it leaps on ahead of them, as far as they get in
 * so many seconds and never nearer than that, with so much room about it, and is there after so long. */
const AFTER = {
  from: 2.5,
  far: 430,
  secs: 1.7,
  least: 360,
  room: 60,
  takes: 1.1,
  high: 250,
} as const;
/** After so many seconds it opens by itself, wherever they are: nobody is to be without what is in it. */
const LATE = 40;
/** What it is made of comes to whoever opens it, so many cubes; and so many more of them if what is new is
 * what one does with a lot of them. */
const CUBES = { all: 90, more: { road: 160, throw: 420 }, out: 150, up: 210 } as const;
const WRAP = [M.pink, M.white, M.prize, M.sweetPink, M.prizeLight] as const;
/** It cannot wait: it hops up every so many seconds, so high and for so long, leans over at that, and is
 * squeezed before and after by such a part of its height. */
const HOPS = { every: 1.15, takes: 0.46, high: 17, leans: 0.13, gives: 0.17, lands: 0.16 } as const;
/** So many big bits of it fly about as it bursts. */
const BITS = 34;

/**
 * What is new in a round comes in this. It stands right before the nose of whoever drives and cannot wait,
 * and as they smash it there it is: one learns what a thing is good for by having it, at a place where
 * nobody is after it yet. Only they can have it, and nobody else so much as sees it.
 */
export class Present {
  /** Whether it is still shut. */
  shut = true;
  private from: Vec3 = [0, 0, 0];
  private to: Vec3;
  /** When it set out on its way to where it is, and since when it is there. */
  private since = -Infinity;
  private readonly a: number;
  private readonly h: Handle;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
    readonly is: New,
    /** Where whoever drives sets out. */
    { x, y, a }: Stand,
  ) {
    const far = AHEAD[bout.rules];
    this.to = this.on(x + Math.cos(a) * far, y + Math.sin(a) * far);
    this.a = a;
    this.h = lookOf(game.r, 'gift', PASS.picture | PASS.sun);
  }

  /** Whether that is in it, and nobody has it yet. */
  holds(what: New): boolean {
    return this.shut && this.is === what;
  }

  private on(x: number, y: number): Vec3 {
    return [x, y, Math.max(0, this.game.world.height(x, y))];
  }

  /** How far it is on its way to where it is to stand, 0 to 1. */
  private get way(): number {
    return Math.min(1, (this.game.time - this.since) / AFTER.takes);
  }

  /** Where it is. */
  private get at(): Vec3 {
    const { from, to, way: k } = this;
    if (k >= 1) return to;
    const up = 4 * k * (1 - k) * AFTER.high;
    const [x, y, z] = [0, 1, 2].map((i) => from[i]! + (to[i]! - from[i]!) * k) as [
      number,
      number,
      number,
    ];
    return [x, y, z + up];
  }

  step(dt: number): void {
    const { game, bout } = this;
    if (!this.shut || bout.over) return;
    const v = game.me;
    const { clock } = game.race;
    const [x, y] = this.at;
    if (game.chance() < 0.2) glints(game.fx, x, y, 34, 90);
    if (!v.alive || v.away || v.taken) return;
    const lands = this.since + AFTER.takes;
    if (game.time >= lands && game.time < lands + dt) this.lands();
    if (this.near(v) || clock > LATE) this.opens(v);
    else if (this.way >= 1 && clock > AFTER.from && Math.hypot(v.x - x, v.y - y) > AFTER.far)
      this.follows(v);
  }

  /** Whether somebody is at it. */
  private near(v: Vehicle): boolean {
    const [x, y, z] = this.at;
    const { long, wide } = v.spec.hull;
    const [dx, dy] = [x - v.x, y - v.y];
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const u = Math.max(0, Math.abs(dx * c + dy * s) - long);
    const w = Math.max(0, Math.abs(dy * c - dx * s) - wide);
    return Math.hypot(u, w) < GRIP && Math.abs(z - v.z) < GIFT.high * GIFTS.gift! + 20;
  }

  /** It leaps on ahead of them, to where there is room. */
  private follows(v: Vehicle): void {
    const { game, bout } = this;
    const far = Math.max(AFTER.least, v.speed * AFTER.secs);
    for (let k = 0; k < 9; k++) {
      // straight on, or as little to one side as it takes
      const a = v.a + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.3;
      const [x, y] = [v.x + Math.cos(a) * far, v.y + Math.sin(a) * far];
      if (bout.arena.inside(x, y) < AFTER.room || bout.great?.keeps?.(x, y)) continue;
      if (bout.arena.homes.some((h) => Math.hypot(h.x - x, h.y - y) < h.r + AFTER.room)) continue;
      let free = true;
      game.world.near(x, y, AFTER.room, (s) => {
        if (s.model.kind.hold === 'fixed') free = false;
      });
      if (!free) continue;
      [this.from, this.to, this.since] = [this.at, this.on(x, y), game.time];
      game.noise('jump', v.x, v.y, 0.8);
      return;
    }
  }

  private lands(): void {
    const { game } = this;
    const [x, y] = this.to;
    game.noise('land', x, y, 0.7);
    game.fx.jolt(x, y, 2);
    game.fx.ring(x, y, 2, 90, 0.4, true);
  }

  /** Out it comes. */
  private opens(v: Vehicle): void {
    const { game, bout, is } = this;
    const [x, y, z] = this.at;
    this.shut = false;
    const who = game.who(v);
    const roll = (): number => game.roll();
    const n = CUBES.all + (is === 'throw' || is === 'road' ? CUBES.more[is] : 0);
    for (let i = 0; i < n; i++) {
      const a = roll() * Math.PI * 2;
      const out = CUBES.out * (0.3 + roll());
      bout.scrap.throws(
        [x + Math.cos(a) * 14, y + Math.sin(a) * 14, z + 10 + roll() * 30],
        [v.vx * 0.5 + Math.cos(a) * out, v.vy * 0.5 + Math.sin(a) * out, CUBES.up * (0.4 + roll())],
        WRAP[i % WRAP.length]!,
        undefined,
        0.12 + roll() * 0.3,
        -1,
        who,
      );
    }
    this.gives(v, [x, y, z + 20]);
    bursts(game.fx, [x, y, z], v);
    game.noise('jackpot', x, y, 1);
    game.noise('prize', v.x, v.y, 0.8);
    game.fx.jolt(v.x, v.y, 4);
    game.felt = Math.max(game.felt, 0.8);
  }

  /** What is new is there now: whoever opened it has it, and can do something with it there and then. */
  private gives(v: Vehicle, at: Vec3): void {
    const { game, bout, is } = this;
    if (is === 'bone') bout.bone?.springs(at, v);
    else if (is === 'trick') bout.tricks.gives(v, 1);
    else if (is === 'arms') game.arms.give(v, 'missile');
    else if (is === 'road') v.boost = 1;
    // (it is told by itself what it is)
    else if (is === 'change') bout.twists.waits = 'boost';
  }

  draw(r: Renderer): void {
    if (!this.shut) return;
    const { time } = this.game;
    const { every, takes, high, leans, gives, lands } = HOPS;
    const [x, y, z] = this.at;
    const flies = this.way < 1;
    const t = time % every;
    const k = Math.min(1, t / takes);
    const up = flies ? 0 : 4 * k * (1 - k) * high;
    // it is squeezed as it comes down, and just before it goes up again
    const down = Math.max(0, 1 - Math.abs(t - takes) / lands, 1 - Math.abs(every - t) / lands);
    const less = flies ? 0 : gives * down * down;
    const side = Math.floor(time / every) % 2 ? 1 : -1;
    const lean = flies ? this.way * Math.PI * 2 : Math.sin(k * Math.PI) * leans * side;
    const size = GIFTS.gift!;
    const mid = (GIFT.high * size) / 2;
    r.draw(
      this.h,
      chain(
        translation(x, y, z + up + (flies ? mid : 0)),
        rotation(2, this.a),
        rotation(1, lean),
        translation(0, 0, flies ? -mid : 0),
        scaling(size * (1 + less * 0.6), size * (1 + less * 0.6), size * (1 - less)),
        translation(-GIFT.wide / 2, -GIFT.wide / 2, 0),
      ),
    );
  }

  *print(): Generator<number> {
    yield Number(this.shut);
    yield* this.to;
    yield this.since;
  }
}

/** What one sees of that: a star of light, big bits of box and ribbon that fly on with whoever smashed it,
 * and paper. */
function bursts(fx: Effects, [x, y, z]: Vec3, v: Vehicle): void {
  bang(fx, x, y, z + 14, 1.5);
  cheers(fx, { x, y, z: z + 30, a: v.a, vx: v.vx * 0.4, vy: v.vy * 0.4 });
  for (let i = 0; i < BITS; i++) {
    const a = ((i + fx.cubes.roll()) / BITS) * Math.PI * 2;
    const out = 90 + fx.cubes.roll() * 210;
    fx.cubes.add({
      x: x + Math.cos(a) * 18,
      y: y + Math.sin(a) * 18,
      z: z + 8 + fx.cubes.roll() * 40,
      vx: v.vx * 0.5 + Math.cos(a) * out,
      vy: v.vy * 0.5 + Math.sin(a) * out,
      vz: 130 + fx.cubes.roll() * 230,
      size: 6 + fx.cubes.roll() * 6,
      life: 0.7 + fx.cubes.roll() * 0.5,
      m: WRAP[i % WRAP.length]!,
      fall: 520,
    });
  }
}
