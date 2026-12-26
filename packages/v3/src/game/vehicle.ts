import { sq } from '../engine/exact';
import { apply, hung, identity, type Mat4, type Vec3 } from '../engine/math';
import type { Arm } from '../models/pickups';
import type { Pose } from '../models/place';
import { sinks, stride } from '../models/stride';
import { EARTH, type Air } from '../world/air';
import { turn, type Place } from '../world/course';
import { Rig, type RigPart, type Stock } from './rig';
import type { Kin } from './garage';
import type { Load } from './load';
import type { Road } from './roads';
import type { GunSpec, Spec } from './specs';

/** What a driver asks for. */
export interface Controls {
  /** The way to go, in radians, for a thumb that points; or null, and `steer` counts. */
  want: number | null;
  /** -1 (right) to 1 (left). */
  steer: number;
  gas: number;
  brake: boolean;
  boost: boolean;
  fire: boolean;
  big: boolean;
  mine: boolean;
  /** Up into the air, where one can. */
  jump: boolean;
  /** Stuck, and asks to be put back on the road. */
  tow: boolean;
}

export const idle = (): Controls => ({
  want: null,
  steer: 0,
  gas: 0,
  brake: false,
  boost: false,
  fire: false,
  big: false,
  mine: false,
  jump: false,
  tow: false,
});

/** Something that has hold of a vehicle for a while and says where that is meanwhile. */
export interface Taker {
  /** Whether nothing is to be seen of it now. */
  readonly hides: boolean;
  /** How many times as deep one goes into a planet that way; 0 if it does that by itself. */
  readonly deep: number;
  /** What JUMP does meanwhile, in a word for its button; null if it does nothing. */
  readonly says: 'FIRE' | 'LEAP' | null;
  /** Where the vehicle is a step later, and which way it points. It changes nothing but that one:
   * what is shown of it before hands count goes by this as well. */
  carries(v: Vehicle, dt: number, c: Controls): void;
}

/** What pulls one down that drives: it is held to the ground alike in every world. */
export const FALL = EARTH.fall;
/** Seconds of boost in a full tank, and how many it takes to fill: by itself, in a slide, and in the
 * wake of someone ahead. */
const TANK = { lasts: 2.4, fills: 9, slide: 2, wake: 3 } as const;
/** A slide: how much speed it costs a second, how much sharper it turns, how much of what goes
 * sideways it keeps, and what a second of it is worth when it is let go, in seconds of flying along
 * (from `least` seconds on). */
const SLIDE = { slows: 34, turns: 1.3, keeps: 0.93, pays: 0.55, least: 0.45, most: 1 } as const;
/** In an arena a thumb that is held to the side is a drift as well, and nobody has to brake for it:
 * whoever comes round by so much of what it can, no slower than `fast`, for as long as `least`, flies
 * along once it is straight again (`round`: about that), for a part (`pays`) of that time and no longer than `most`, and the
 * tank fills so soon meanwhile. Keys have one of their own to slide with: held for a turn they mean
 * no more than that, and flew by what they turned to.
 *
 * A thumb says a way on the picture, and the picture comes round after the vehicle: held to the side it has it come round to
 * that, go straight on for a moment, and only then go round and round. To the hand all that is one drift, so what goes on to
 * the same side within `again` seconds goes on from where it was: a hand had to hold it for one and a half seconds before. */
const SWINGS = {
  round: 0.5,
  turn: 0.36,
  fast: 130,
  least: 0.75,
  pays: 0.32,
  most: 0.6,
  fills: 4.5,
  again: 0.45,
} as const;
/** As slow as the brake makes one that is pointed ahead with the foot down: to stop, let go. */
const CRAWL = 60;
/** What a mech's jump takes out of the tank, and how fast it goes up. */
const JUMP = { takes: 0.34, up: 190, on: 55 } as const;
/** What is different about one in an arena, where the ways are long and there are things to be got
 * over: how much faster it goes, and how many seconds its tank takes to fill by itself. */
export interface Tuned {
  readonly zip: number;
  readonly fills: number;
  /** What it is like up there once one has jumped. */
  readonly air: Air;
}
/** How fast one hops that jumps once more up there and points nowhere; how hard the boost pushes up there, a part of
 * what it does on the ground; how well it turns. */
const HOP = { again: 165, push: 0.9, turns: 0.55 } as const;
/** What goes up faster than this is off the ground for good, and as light as its world has it; what
 * only runs over a bump is not. */
const LIGHT = 50;
/** Whoever points somewhere as they jump once more goes over once that way: a burst of speed, up to so
 * many times as fast as it goes by itself. Of what it had going the other way so much is left, and of
 * what went to the side (`across`); so much of what that lost goes the new way as well (`turns`). How
 * fast it still goes up meanwhile; and it is on its wheels again a little
 * before it is down, by as much of the time as is left after `soon`, but takes no less than `least`. It
 * takes `rests` seconds until the next one is as good: sooner there is less of a burst, and with less
 * than `fierce` of it nobody is blown up. So nobody gets about by flipping all the way. */
const FLIP = {
  most: 1.36,
  against: 0.3,
  across: 0.5,
  turns: 0.5,
  up: 78,
  soon: 0.88,
  least: 0.3,
  rests: 3.2,
  fierce: 0.6,
} as const;
/** Down again after a jump of so many seconds at the least. With the nose about the way it goes, no
 * more than `good` beside it (what goes sideways, a part of all its speed), it rolls right on: so many
 * seconds as on a boost, and so much for the tank. Further across than `bad`, or still upside down,
 * it scrubs off its speed but for so much of it. Slower than `from` it is neither. And it pays only
 * once in `rests` seconds. */
const LANDS = {
  after: 0.45,
  from: 150,
  good: 0.3,
  surge: 0.22,
  fills: 0.06,
  bad: 0.72,
  keeps: 0.84,
  rests: 5,
} as const;
/** What it carries holds it down on its springs. As high as that is piled up it shows many times over how a
 * vehicle rocks, and whoever drives sees little else of it: so with `full` of them on, or more, it leans
 * and bounces only so much of what it does with none (`gives`), and comes to rest without going on over
 * to the other side (`damp`). It turns as fast as ever. */
const LADEN = { full: 240, gives: 0.2, damp: 0.95 } as const;
/** Straight down out of the air: how fast, from how far up on at the least, and how far it goes down on
 * its springs at the end of it. */
export const SLAM = { down: 680, least: 24, sits: 70 } as const;
/** Told to go back with the brake and the foot down, one there comes round on the spot in no time: if
 * it goes no faster than `under`, and the way to go is more than `from` off its nose. How much faster
 * it turns, and how soon it has stopped for that. */
const WHIPS = { under: 200, from: 1, turns: 1.55, stops: 5 } as const;
/** Pointed far to the side of its nose, it lets go of some of its speed there, down to `least`, and
 * comes round the sharper for it: or it would drive round and round whatever it is to get to. From
 * so far round on, and wholly so `over` more; in a boost not before it is `boosts` further round.
 * So much of the foot on the gas is taken off meanwhile. */
const CUTS = {
  from: 0.5,
  over: 0.4,
  boosts: 0.6,
  least: 140,
  slows: 6,
  turns: 0.5,
  gas: 0.8,
} as const;
/** Keys and a wheel say no place, only which way round. Held hard over for longer than a short bend
 * takes they mean right round, and get it as a thumb does that points there: from `after` seconds on,
 * in a boost so many more, and wholly so another `takes` later; let go for a moment that fades so many
 * times as fast. It does not turn sharper for it, only slower, as what turns evenly is let go in time,
 * and on ice it `digs` in more. Without that whoever has keys went round one place in eight for good. */
const HARD = { over: 0.85, after: 0.35, boosts: 0.5, takes: 0.4, fades: 1.5, digs: 0.8 } as const;
/** On ice (`holds` under 1) it goes on the way it went, and only its engine brings it round: so its
 * nose is turned past the way it is to go, by so much for each radian it still goes another way, and
 * no further than `most`. Pointed far to the side it digs its edges in, as skates do: so much of what
 * the ice takes off its hold is there again then, and it lets go of only so much (`cuts`) of the
 * speed it would elsewhere. How much of its brakes and of its engine there is left on the slickest;
 * how much of what goes sideways turns to speed as it comes round; and going sideways faster than
 * `slides` fills the tank, in so many seconds. What rests on a cushion strays wherever it is, as if
 * the ground was so slick (`floats`): without that it went round what it was pointed at. */
const ICE = {
  past: 1.1,
  most: 0.95,
  digs: 0.55,
  cuts: 0.65,
  stops: 0.55,
  push: 0.85,
  keeps: 0.8,
  slides: 70,
  fills: 3.4,
  floats: 0.4,
} as const;
/** For so many seconds after a blow has thrown or spun it round it goes where that sent it; up in the
 * air they pass more slowly. What counts as one: so much up, or so much round. Whoever drives is
 * thrown only so much of as high as the others, and it takes so much up to have them lose speed; they
 * fall so many times as fast after it, and fly along for so long once they are down. */
const REELS = {
  lasts: 0.5,
  up: 45,
  round: 0.9,
  air: 0.4,
  driven: 0.64,
  hard: 100,
  falls: 1.8,
  again: 0.4,
} as const;
/** How far a mech gets with a step of each foot. */
export const STRIDE = 96;

/** How fast the fan of one that floats goes round, in radians a second, standing and flat out. */
const FAN = { idle: 8, most: 27 } as const;

/** What a gun can be turned to: somebody, or something that is to be blown up. */
export interface Prey {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly vx: number;
  readonly vy: number;
  readonly alive: boolean;
  readonly spec: { readonly mid: number };
}

/** How high the ground is at a place. */
export type Floor = (x: number, y: number) => number;

/** What pulls one that does not go by itself: how far behind that one's middle the hook is, and how
 * far before its own. */
export interface Hook {
  readonly to: Vehicle;
  readonly back: number;
  readonly front: number;
}

/** How much of its speed water takes for each block it is deep, and the most it does. */
const WADES = { holds: 0.05, most: 0.36 } as const;
/** How far up a mech can lift its arms, in radians; and how high one is that lies there flat, how much wider,
 * and for how long it takes it to pop up again. */
const HEAVES = 1.45;
const FLAT = { high: 0.3, wide: 1.16, pops: 0.22 } as const;
const WORLD = identity();
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** All that hangs there pressed flat, for so many seconds yet: in the last of them it pops up again, and a
 * little too far. */
function pressed(m: Mat4, left: number): Mat4 {
  const k = Math.max(0, 1 - left / FLAT.pops);
  const back = k * (1 + 1.4 * k * (1 - k));
  const [high, wide] = [FLAT.high + (1 - FLAT.high) * back, FLAT.wide + (1 - FLAT.wide) * back];
  for (let i = 0; i < 12; i++) m[i]! *= i < 8 ? wide : high;
  return m;
}

/**
 * One vehicle on the road. It is driven in a simple way (it goes where its nose points, held by its
 * tyres, and slides when asked for too much) and rides on springs over whatever the ground is by
 * now, so a hole is felt through the wheels.
 */
export class Vehicle {
  rig: Rig;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  /** How fast it turns, and how it lies: nose down and left side up are more than 0. */
  spin = 0;
  pitch = 0;
  roll = 0;
  private pitching = 0;
  private rolling = 0;
  flying = false;
  /** How far it has run, in blocks. */
  ran = 0;
  /** Where along the lap it is and how far beside the road's middle, if it is anywhere near. */
  readonly spot: Place = { s: 0, d: 0 };
  near = false;
  /** Whether it is on the road, and how deep the water is it goes through. */
  paved = true;
  wet = 0;
  /** Whether it is as fast there as on the road, and how well its tyres hold there: 1 anywhere but on
   * ice. */
  firm = true;
  holds = 1;
  /** Forward and to its left, blocks a second. */
  ahead = 0;
  aside = 0;
  /** Where its gun points, from its nose, and what it is after. */
  aim = 0;
  prey: Prey | null = null;
  /** How far down the gun looks. */
  dip = 0.05;
  boost = 1;
  boosting = false;
  /** Seconds it still flies along by itself, after a crate of boost. */
  surge = 0;
  /** Seconds it has been sliding round a bend, the brake held with the foot down. */
  slid = 0;
  /** Whether that is a thumb held to the side. */
  private swings = false;
  /** How long the last one was if it may go on yet, less than 0 to the left; and how long ago that was. */
  private lapsed = 0;
  private lapses = 0;
  /** Whether it is close behind another: the air is thin there. */
  wake = false;
  /** Whom it is rolling over now: that one's roof is the ground to it. */
  over: Vehicle | null = null;
  /** What it is hooked on to: it goes where that one goes. */
  hook: Hook | null = null;
  /** What carries it now, whatever its wheels do, and for how many seconds it has. */
  taken: Taker | null = null;
  held = 0;
  braking = false;
  /** How far down the foot is, 0 to 1. */
  gas = 0;
  cool = 0;
  reload = 0;
  /** How much better than its make it goes now: rivals far behind find a little more. */
  help = 1;
  /** Made for an arena: it is faster, and it can jump. */
  tuned: Tuned | null = null;
  /** Seconds in which it is a blow and not its driver that says which way it turns; and whether one
   * has thrown it up, and it is not down again yet. */
  reels = 0;
  private thrown = false;
  /** Since when it has been pushing against something that stands in its way, and when it last did. */
  pushes = 0;
  pushed = -1;
  /** Whether it comes round on the spot now. */
  whips = false;
  /** How often it can still jump before it is back on the ground, and whether the button is still
   * down since the last time. */
  hops = 0;
  private hopped = false;
  /** It has just gone up, or begun to come straight down: whoever shows it takes note. */
  leapt = false;
  dives = false;
  /** Seconds until it has gone over in a flip, and how many that takes in all; which way it goes over,
   * from its nose; for how long it has been off the ground; and how it came down just now: well (1),
   * badly (-1) or neither. */
  flips = 0;
  private goes = 1;
  private flipped = 0;
  private aloft = 0;
  /** Whether that flip blows up whoever is hit; seconds until the next is as good as the first, and
   * until a good landing pays again. */
  fierce = false;
  private tired = 0;
  private paid = 0;
  lands = 0;
  /** How far over the ground it is; and whether it is up there for good, and light. */
  up = 0;
  private light = false;
  /** What it drives on up there, if that is a road of its own blocks (roads.ts). */
  road: Road | null = null;
  /** From how far up it comes straight down now, 0 if it does not; and from how far up it did, until
   * somebody has seen to what that does. */
  slams = 0;
  /** Whether it is up there on a great spring: JUMP brings it straight down then, wherever it is. */
  springs = false;
  slammed = 0;
  /** What it has with it, and when it may lay the next mine. */
  rockets: number;
  mines = 0;
  lay = 0;
  mouth = 0;
  /** A weapon out of one of the rarer crates, how much is left of it, shots or seconds, and whether
   * it goes on by itself by now. */
  special: { readonly kind: Arm; left: number; on: boolean } | null = null;
  /** The button is still down since the last of that went: no rocket goes until it was let go. */
  spent = false;
  /** Seconds it burns for yet, and who set it alight. */
  ablaze = 0;
  lit: Vehicle | null = null;
  /** What its frame has taken: at 1 it breaks up. */
  strain = 0;
  /** Until when what comes down on it is of the house that already has. */
  buried = 0;
  /** Seconds since it blew up; below 0 while it runs. */
  dead = -1;
  /** Seconds since it was put on the road, and seconds nothing hurts it yet. */
  age = 0;
  safe = 0;
  /** Whether a person drives it, here or on another phone. */
  driven = false;
  /** One of the cats: whether it waits for somebody to come near, whether its time has not come
   * yet, and what it is to the mission. */
  readonly cat: boolean;
  asleep = false;
  away = false;
  tag = '';
  /** In an arena: which side it is on, and what it carries. */
  team = -1;
  load: Load | null = null;
  /** How far it opens its mouth, 0 to 1; how far round its tail is swung, or a leg to a kick, in
   * radians; how far its knees are bent, 0 to 1; and how giddy it is. */
  gape = 0;
  lash = 0;
  bend = 0;
  giddy = 0;
  /** How much higher than usual it is to stand on its springs, and does by now; for how many seconds it yet
   * lies there flat, as one had rolled over it; how far a mech has its arms up; and how far round it is
   * shown to have swung its tail. */
  tall = 0;
  rises = 0;
  flat = 0;
  heaves = 0;
  askew = 0;
  private steer = 0;
  /** For how long keys or a wheel have held it hard over to one side, in seconds. */
  private round = 0;
  /** How far a fan has gone round, and how fast it goes. */
  private whirl = 0;
  private whirls = FAN.idle;
  /** How high the ground is under each foot, the same less its grain, and how hard it has been
   * jarred lately. */
  private readonly stand = new Float64Array(4);
  private readonly under: number[] = [];
  private jar = 0;
  /** How high each foot stands, as the picture shows it. */
  private readonly lifts: Record<string, number> = {};
  private readonly core: readonly number[];
  private readonly tailed: boolean;
  /** Which step its parts were last put in place for. */
  private placed = -1;
  tick = 0;

  constructor(
    readonly name: Kin,
    readonly spec: Spec,
    public stock: Stock,
    public x: number,
    public y: number,
    public a: number,
  ) {
    this.rig = new Rig(stock);
    this.core = this.cores();
    this.rockets = spec.big.holds;
    this.cat = name.startsWith('cat-');
    this.tailed = stock.vehicle.parts.some((p) => p.name === 'tail');
  }

  /** It is painted in another way from now on, as it stands there whole: block for block it is the same. */
  wears(stock: Stock): void {
    this.stock = stock;
    this.rig.wears(stock);
  }

  get alive(): boolean {
    return this.dead < 0;
  }

  get speed(): number {
    return Math.hypot(this.vx, this.vy);
  }

  /** How high it stands, whole. */
  get high(): number {
    return this.stock.vehicle.size[2];
  }

  /** The blocks of its engine and of its fuel that are still there. */
  private cores(): number[] {
    const { part, boxes } = this.spec.core;
    const { vol } = this.rig.part(part);
    return boxes.map(({ from, to }) => {
      let n = 0;
      for (let z = from[2]; z < to[2]; z++)
        for (let y = from[1]; y < to[1]; y++)
          for (let x = from[0]; x < to[0]; x++) if (vol.get(x, y, z)) n++;
      return n;
    });
  }

  /** Whether it has lost what it cannot run without, or taken more than it can. */
  get done(): boolean {
    const { core, vital } = this.spec;
    const p = this.rig.part(core.part);
    if (this.strain >= 1 || p.gone || p.left < p.model.count * core.whole) return true;
    if (p.own && this.cores().some((n, i) => n < this.core[i]! * core.heart)) return true;
    return vital.some((name) => {
      const { gone, left, model } = this.rig.part(name);
      return gone || left < model.count * 0.5;
    });
  }

  has(part: string): boolean {
    return !this.rig.part(part).gone;
  }

  /** Whether it has a gun left to shoot with. */
  get armed(): boolean {
    const { part, twin } = this.spec.gun;
    return this.has(part) || (twin !== undefined && this.has(twin));
  }

  /** How many of its wheels are gone. */
  get lame(): number {
    let n = 0;
    for (const f of this.spec.feet) if (f.part && !this.has(f.part)) n++;
    return n;
  }

  /** Whether it has slid for long enough to fly along when it lets go. */
  get pays(): boolean {
    return this.slid > (this.swings ? SWINGS : SLIDE).least;
  }

  /** Whether it is in need of repair: a wheel or its gun gone, or not much more that it can take. */
  get hurt(): boolean {
    return this.lame > 0 || this.strain > 0.55 || (!this.tuned && !this.armed);
  }

  /** One step of driving. Gives back how hard it came down, if it did. */
  step(dt: number, c: Controls, floor: Floor): number {
    const { spec } = this;
    this.tick++;
    this.age += dt;
    this.cool -= dt;
    this.reload -= dt;
    this.lay -= dt;
    this.safe = Math.max(0, this.safe - dt);
    this.surge = Math.max(0, this.surge - dt);
    this.flat = Math.max(0, this.flat - dt);
    this.rises += (this.tall - this.rises) * Math.min(1, dt * 9);
    // arms that have thrown somebody come back again
    if (this.heaves < 0) this.heaves = Math.min(0, this.heaves + dt * 1.8);
    if (spec.kind === 'post') {
      // it stands on what there is left to stand on
      this.z = Math.max(...spec.feet.map((f) => floor(this.x + f.x, this.y + f.y)));
      return 0;
    }
    if (this.hook) return this.follows(dt, this.hook, floor);
    if (this.taken) {
      this.taken.carries(this, dt, c);
      return 0;
    }
    const fx = Math.cos(this.a);
    const fy = Math.sin(this.a);
    let u = this.vx * fx + this.vy * fy;
    let w = -this.vx * fy + this.vy * fx;
    const { lame, firm: road } = this;
    this.reels = Math.max(0, this.reels - dt * (this.flying ? REELS.air : 1));
    const floats = spec.kind === 'hover';
    const slick = this.flying || floats ? 0 : 1 - this.holds;
    this.braking = c.brake;
    this.gas = c.brake ? 0 : c.gas;
    this.whirls += (FAN.idle + (FAN.most - FAN.idle) * c.gas - this.whirls) * Math.min(1, dt * 4);
    this.whirl += this.whirls * dt;

    // the wheel: turned to where the thumb points, or as the keys say
    const { tuned } = this;
    let steer = c.steer;
    let cuts = 0;
    this.whips = false;
    if (c.want !== null) {
      let off = turn(this.a, c.want);
      const strays = floats && tuned ? ICE.floats : slick;
      if (strays && u > CRAWL && !c.brake)
        off += clamp(
          turn(Math.atan2(this.vy, this.vx), c.want) * ICE.past * strays,
          -ICE.most,
          ICE.most,
        );
      const from = CUTS.from + (this.boosting ? CUTS.boosts : 0);
      if (tuned) cuts = clamp((Math.abs(off) - from) / CUTS.over, 0, 1);
      steer = clamp(off * 3.4 - this.spin * 0.16, -1, 1);
      const back = c.brake && Math.abs(off) > WHIPS.from && !this.flying;
      this.whips = back && tuned !== null && c.gas > 0 && u < WHIPS.under;
      // pointed backwards with the brake held it goes back straight
      if (back && !this.whips && u < 20 && Math.abs(off) > 2) steer = 0;
    }
    const keys = c.want === null;
    const over = keys && !c.brake && Math.abs(steer) > HARD.over;
    if (steer * this.steer < 0) this.round = 0;
    this.round = Math.max(0, this.round + (over ? dt : -dt * HARD.fades));
    if (keys && tuned && !c.brake) {
      const after = HARD.after + (this.boosting ? HARD.boosts : 0);
      // where it slides or hovers they mean the way its nose points, not the one it goes
      const strays = u > CRAWL && c.gas > 0 ? (floats ? ICE.floats : slick) : 0;
      const off = strays && turn(Math.atan2(this.vy, this.vx), this.a) * ICE.past * strays;
      const much = Math.max(
        (this.round - after) / HARD.takes,
        (Math.abs(off) - CUTS.from) / CUTS.over,
      );
      cuts = clamp(much, 0, 1);
    }
    this.steer += (steer - this.steer) * Math.min(1, dt * 14);
    const holds = 1 - slick * (1 - cuts * (keys ? HARD.digs : ICE.digs));
    const lets = cuts * (1 - slick * (1 - ICE.cuts));
    const { whips } = this;
    const slides = this.slides(dt, c, u, steer);
    if (whips) {
      this.braking = false;
      this.gas = c.gas;
    }
    const zip = tuned?.zip ?? 1;
    this.flips = Math.max(0, this.flips - dt);
    this.tired = Math.max(0, this.tired - dt);
    this.paid = Math.max(0, this.paid - dt);
    if (tuned && this.jumps(c, tuned)) {
      u = this.vx * fx + this.vy * fy;
      w = -this.vx * fy + this.vy * fx;
    }
    const firm = this.flying ? (tuned ? HOP.turns : 0.12) : 1;
    // standing with a foot down it comes round on the spot, its wheels spinning
    const spins = u < 30 && u > -6 && this.gas > 0 ? 0.42 : 0;
    const rolling = whips ? 1 : Math.max(spins, clamp(u / 75, -1, 1));
    // a wheel gone pulls it over to that side, half a cushion not so much
    let pull = 0;
    for (const f of spec.feet)
      if (f.part && !this.has(f.part))
        pull += Math.sign(f.y) * (floats ? 0.1 : 0.3) * Math.min(1, Math.abs(u) / 90);
    const sharp =
      (whips ? WHIPS.turns : slides ? SLIDE.turns : c.brake && u > 60 ? 1.18 : 1) +
      (keys ? 0 : cuts * CUTS.turns);
    const rate = (steer * sharp * (1 - lame * 0.12) + pull) * spec.turn;
    this.spin += (rate * rolling - this.spin) * Math.min(1, dt * spec.nimble * firm);

    // the engine
    const wades = floats ? 0 : Math.min(WADES.most, this.wet * WADES.holds);
    const slow = (road ? 1 : spec.rough) * (1 - Math.min(0.5, lame * 0.13)) * (1 - wades);
    if (spec.kind === 'mech' && !tuned) u += this.leap(c, u);
    else {
      const asked = c.boost && this.boost > 0;
      const can = tuned ? !this.slams : !this.flying;
      this.boosting = (asked || this.surge > 0) && c.gas > 0 && can;
      if (this.boosting && this.surge <= 0) this.boost = Math.max(0, this.boost - dt / TANK.lasts);
    }
    const drifts = slick > 0 && Math.abs(w) > ICE.slides;
    const fills = slides
      ? TANK.slide
      : drifts
        ? ICE.fills
        : this.slid > 0
          ? SWINGS.fills
          : this.wake
            ? TANK.wake
            : (tuned?.fills ?? TANK.fills);
    if (!c.boost) this.boost = Math.min(1, this.boost + dt / fills);
    const top = spec.top * zip * slow * this.help * (this.boosting ? 1.42 : this.wake ? 1.06 : 1);
    const before = u;
    if (!this.flying) {
      if (whips) u *= Math.exp(-WHIPS.stops * dt);
      else if (slides) u -= SLIDE.slows * dt;
      else if (c.brake) u = this.brake(dt, c, u);
      else if (c.gas > 0) {
        const gas = c.gas * (1 - lets * CUTS.gas);
        const force =
          spec.push * zip * (this.boosting ? 2.1 : 1) * gas * (1 - slick * (1 - ICE.push));
        // sent rolling backwards it brakes as well, to do soon again what it is told
        const back = tuned && u < 0 ? this.stops : 0;
        if (u < top) u += (force * (1 - sq(Math.max(0, u / top)) * 0.86) + back) * dt;
        if (u > top) u -= (u - top) * (wades ? 3 : 1.5) * dt;
      } else u *= Math.exp(-0.75 * holds * dt);
      if (lets && u > CUTS.least) u -= (u - CUTS.least) * CUTS.slows * lets * dt;
      if (!road) u *= Math.exp((spec.rough - 1) * 0.66 * dt);
      if (lame) u *= Math.exp(-0.12 * lame * dt);
    } else if (tuned && this.boosting) {
      // up there it is a rocket: along its nose, and it falls more slowly
      if (u < top) u += spec.push * zip * 2.1 * HOP.push * dt;
      this.vz += tuned.air.holds * dt;
    } else if (
      tuned &&
      !tuned.air.slams &&
      !(this.flips && this.fierce) &&
      !this.reels &&
      u > top
    ) {
      // what a flip or a boost has given it goes up there as it does on the ground
      u -= (u - top) * 1.5 * dt;
    }
    const push = (u - before) / dt;

    // the tyres: what slides sideways is brought back in line, and most of its speed with it
    if (!this.flying) {
      const sliding = slides || (c.brake && u > 60 && Math.abs(steer) > 0.25);
      const load = Math.min(1, Math.abs(this.spin * u) / 900);
      const firmly = road || floats ? 1 : 0.62;
      const grip = (sliding ? spec.loose : spec.grip * (1 - 0.4 * load)) * firmly * holds;
      const was = w;
      w *= Math.exp(-grip * dt);
      const keeps = slides ? SLIDE.keeps : slick ? ICE.keeps : 0.62;
      if (u > 20) u = Math.sqrt(u * u + (was * was - w * w) * keeps);
    }
    this.a += this.spin * dt;
    const gx = Math.cos(this.a);
    const gy = Math.sin(this.a);
    this.ahead = u;
    this.aside = w;
    this.vx = fx * u - fy * w;
    this.vy = fy * u + fx * w;

    const thump = this.ride(dt, gx, gy, push, floor);
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.ran += u * dt;
    return thump;
  }

  /** Pulled along: its nose is where the tail of the one in front is, and the rest of it comes
   * after, as a trailer does. */
  private follows(dt: number, { to, back, front }: Hook, floor: Floor): number {
    const [tx, ty] = [Math.cos(to.a), Math.sin(to.a)];
    const [hx, hy] = [to.x - tx * back, to.y - ty * back];
    // how fast the hook goes, which is what this one goes by: where it is may be off by a knock
    const [vx, vy] = [to.vx + to.spin * ty * back, to.vy - to.spin * tx * back];
    this.a += turn(this.a, Math.atan2(hy - this.y, hx - this.x));
    const [c, s] = [Math.cos(this.a), Math.sin(this.a)];
    const u = vx * c + vy * s;
    const push = (u - this.ahead) / dt;
    this.spin = (vy * c - vx * s) / front;
    this.ahead = u;
    this.aside = 0;
    this.vx = c * u;
    this.vy = s * u;
    const thump = this.ride(dt, c, s, clamp(push, -300, 300), floor);
    this.x = hx - c * front;
    this.y = hy - s * front;
    this.ran += u * dt;
    return thump;
  }

  /**
   * Whether it goes round sideways now: the brake with the foot down, the wheel turned. It keeps
   * most of its speed, and flies along for a moment when it is let go after a good long one.
   */
  private slides(dt: number, c: Controls, u: number, steer: number): boolean {
    const { slid } = this;
    // once it slides it goes on sliding while the wheel is straightened to catch it
    const turned = Math.abs(steer) > (slid > 0 ? 0.04 : 0.14) || Math.abs(this.aside) > 40;
    const can = this.spec.kind === 'car' || this.spec.kind === 'hover';
    const on = can && c.brake && c.gas > 0 && !this.flying && !this.whips && u > 110 && turned;
    const swings =
      this.tuned !== null &&
      c.want !== null &&
      c.gas > 0 &&
      !this.flying &&
      !this.whips &&
      u > CRAWL - 1 &&
      this.speed > SWINGS.fast &&
      Math.abs(this.spin) > this.spec.turn * SWINGS.turn;
    if (swings) this.swings = true;
    if (on || swings) {
      if (!slid && this.lapsed * this.spin > 0) this.slid = Math.abs(this.lapsed);
      this.lapsed = 0;
      this.slid += dt;
    } else if (slid) {
      const how = this.swings ? SWINGS : SLIDE;
      // one that was let go before it was round would only be sent off the wrong way
      const round = c.want === null || Math.abs(turn(this.a, c.want)) < SWINGS.round;
      if (
        this.pays &&
        !this.flying &&
        u > (this.swings ? CRAWL / 2 : 90) &&
        (round || !this.swings)
      )
        this.surge = Math.max(this.surge, Math.min(how.most, slid * how.pays));
      // it is whoever drives who has a hand that holds on
      this.lapsed = this.tuned && this.driven && !this.pays ? slid * Math.sign(this.spin) : 0;
      this.lapses = 0;
      this.slid = 0;
      this.swings = false;
    } else if (this.lapsed && (this.lapses += dt) > SWINGS.again) this.lapsed = 0;
    return on;
  }

  /** How hard its brakes hold it on what is under it. */
  private get stops(): number {
    const { spec, holds, tuned } = this;
    return spec.stop * (1 - (1 - holds) * (1 - ICE.stops)) * (tuned?.zip ?? 1);
  }

  /** Slower, and then backwards; but one that is pointed ahead all the while only slows down. */
  private brake(dt: number, c: Controls, u: number): number {
    const zip = this.tuned?.zip ?? 1;
    if (u <= 6) return Math.max(-95 * zip, u - this.spec.push * zip * dt);
    const ahead = c.gas > 0 && c.want !== null && Math.abs(turn(this.a, c.want)) < 2;
    return Math.max(ahead && u > CRAWL - 1 ? CRAWL : 0, u - this.stops * dt);
  }

  /** A mech has no boost, it has jets in its feet: up it goes, over whatever is in the way. */
  private leap(c: Controls, u: number): number {
    this.boosting = this.flying && this.vz > 20 && this.boosting;
    const ready = this.surge > 0 || (c.boost && this.boost >= JUMP.takes);
    if (!ready || this.flying || this.vz > 60 || u < 0) return 0;
    if (this.surge > 0) this.surge = 0;
    else this.boost -= JUMP.takes;
    this.vz = JUMP.up;
    this.z += 2;
    this.boosting = true;
    return u < this.spec.top * 1.2 ? JUMP.on : 0;
  }

  /** Up into the air by its springs; and once more from there, over the way hands point, or straight
   * down. Gives back whether that changed which way it goes. */
  private jumps(c: Controls, tuned: Tuned): boolean {
    const { up } = tuned.air;
    const slams = tuned.air.slams || this.springs;
    // a road of one's own is up there, whatever its wheels stand on
    if (!this.flying && !this.road && this.vz < 60) this.hops = 2;
    const now = this.leaps(c);
    this.hopped = c.jump;
    if (!now) return false;
    const again = this.flying;
    if (again && slams) {
      if (this.up < SLAM.least) return false;
      this.hops = 0;
      this.slams = this.up;
      this.dives = true;
      return false;
    }
    this.hops = again ? 0 : 1;
    this.leapt = true;
    const way = again ? this.leads(c) : null;
    if (way !== null) {
      this.goesOver(way, tuned);
      return true;
    }
    this.vz =
      Math.max(this.vz, 0) * (again ? 0.4 : 0) + (again ? HOP.again : up * this.spec.air.up);
    this.z += 2;
    // level again, whichever way it lay
    this.pitching = -this.pitch * 3 - (again ? 0.6 : 0.25);
    this.rolling = -this.roll * 3;
    return false;
  }

  /** Whether hands have just pressed the button for that, and it does something. */
  leaps(c: Controls): boolean {
    return c.jump && !this.hopped && this.hops > 0;
  }

  /** Which way hands point, if they do: a thumb says so, and of the keys those that are down. */
  private leads(c: Controls): number | null {
    if (c.want !== null) return c.want;
    const on = c.gas > 0 ? 1 : c.brake ? -1 : 0;
    return on || c.steer ? this.a + Math.atan2(c.steer, on) : null;
  }

  /** It goes over once, that way. Whatever blow had it, it is in hand again. */
  private goesOver(way: number, { zip, air }: Tuned): void {
    const { top, air: own } = this.spec;
    const [c, s] = [Math.cos(way), Math.sin(way)];
    let on = this.vx * c + this.vy * s;
    const was = this.vy * c - this.vx * s;
    const side = was * FLIP.across;
    if (on < 0) on *= FLIP.against;
    on += Math.abs(was - side) * FLIP.turns;
    const { fresh: full } = this;
    const most = top * zip * this.help * (1 + (FLIP.most - 1) * full);
    on = Math.max(on, Math.min(on + own.bursts * full, most));
    this.fierce = this.strong;
    this.tired = FLIP.rests;
    this.vx = c * on - s * side;
    this.vy = s * on + c * side;
    this.vz = FLIP.up;
    this.light = true;
    this.reels = 0;
    this.thrown = false;
    // how long it is until it is down
    const fall = air.fall * own.falls;
    const down = (this.vz + Math.sqrt(sq(this.vz) + 2 * fall * Math.max(0, this.up))) / fall;
    this.goes = this.flips = Math.max(FLIP.least, Math.min(own.takes, down * FLIP.soon));
    this.flipped = turn(this.a, way);
    this.pitching = -this.pitch * 3;
    this.rolling = -this.roll * 3;
  }

  /** How much there would be in a flip now, 0 to 1, and whether it would blow somebody up. */
  private get fresh(): number {
    return sq(1 - this.tired / FLIP.rests);
  }

  get strong(): boolean {
    return this.fresh > FLIP.fierce;
  }

  /** Which way it goes over in a flip. */
  get turnsOver(): number {
    return this.a + this.flipped;
  }

  /** How far over it is in a flip, in radians. */
  private get tumbles(): number {
    if (this.flips <= 0) return 0;
    const k = 1 - this.flips / this.goes;
    return k * k * (3 - 2 * k) * Math.PI * 2;
  }

  /** How much of that is nose down. */
  get dips(): number {
    return this.tumbles * Math.cos(this.flipped);
  }

  /** Whether it is up there, by itself or on a road of its own: nothing of the ground is under its wheels. */
  get aloof(): boolean {
    return this.flying || this.road !== null;
  }

  /** The road under it is no more, and from here on it flies. */
  drops(): void {
    this.road = null;
    this.flying = this.light = true;
  }

  /** How much sooner whoever drives comes down from where a blow has thrown them. */
  private get sooner(): number {
    return this.driven && this.tuned ? REELS.falls : 1;
  }

  /** On its feet again after a blow: with a foot down, whoever drives is off again at once. */
  private finds(): void {
    this.thrown = false;
    if (this.driven && this.tuned && this.gas > 0) this.surge = Math.max(this.surge, REELS.again);
  }

  /** Down again after a jump: well, badly, or neither. */
  private comesDown(aloft: number): void {
    const { hops, reels, flips, speed, spec } = this;
    if (!this.tuned || hops > 1 || reels || aloft < LANDS.after || speed < LANDS.from) return;
    const across = this.ahead < 0 ? 1 : Math.abs(this.aside) / speed;
    // what floats comes down on a cushion, whichever way it lies
    if (flips > 0 || (across > LANDS.bad && spec.kind !== 'hover')) {
      this.lands = -1;
      this.vx *= LANDS.keeps;
      this.vy *= LANDS.keeps;
    } else if (across < LANDS.good && !this.paid) {
      this.paid = LANDS.rests;
      this.lands = 1;
      this.surge = Math.max(this.surge, LANDS.surge);
      this.boost = Math.min(1, this.boost + LANDS.fills);
    }
  }

  /** The springs: how high it stands and how it lies on the ground under its feet. */
  private ride(dt: number, gx: number, gy: number, push: number, floor: Floor): number {
    const { spec, stand: h, gives } = this;
    const { feet } = spec;
    const damp = spec.damp + Math.max(0, LADEN.damp - spec.damp) * this.laden;
    for (let i = 0; i < 4; i++) {
      const f = feet[i]!;
      h[i] = floor(this.x + gx * f.x - gy * f.y, this.y + gy * f.x + gx * f.y);
      if (f.part && !this.has(f.part)) h[i]! -= 5;
    }
    if (spec.kind === 'hover') {
      // a hole is hardly there for a cushion of air, as long as two of its corners are beside it
      let most = -Infinity;
      let next = -Infinity;
      for (const up of h) {
        next = Math.max(next, Math.min(most, up));
        most = Math.max(most, up);
      }
      const lid = (most + next) / 2 - 1.5;
      for (let i = 0; i < 4; i++) h[i] = Math.max(h[i]!, lid);
    }
    const fr = h[0]!;
    const fl = h[1]!;
    const rr = h[2]!;
    const rl = h[3]!;
    const mean = (fr + fl + rr + rl) / 4;
    const long = feet[0]!.x - feet[2]!.x;
    const wide = feet[1]!.y - feet[0]!.y;
    const climb = (fr + fl - rr - rl) / 2 / long;
    const slant = (fl + rl - fr - rr) / 2 / wide;
    const was = this.flying;
    const { road } = this;
    this.up = this.z - mean;
    // a road of its own blocks holds it as it holds them
    this.flying = !road && this.up > 1.4;
    if (road) this.up += road.high;
    let thump = 0;
    const { aloft } = this;
    this.aloft = this.flying ? aloft + dt : 0;
    if (was && !this.flying && !this.slams && !road) this.comesDown(aloft);
    if (!this.flying && this.thrown && this.vz <= 0) this.finds();
    this.light = this.flying && (this.light || this.vz > LIGHT);
    if (this.slams && this.flying) this.vz = -SLAM.down;
    else if (this.flying) {
      const pulls = this.light && this.tuned ? this.tuned.air.fall * spec.air.falls : FALL;
      this.vz -= pulls * (this.thrown && this.vz < 0 ? this.sooner : 1) * dt;
    } else {
      // what is under it may go up or down itself
      const lifts = road?.lifts ?? 0;
      const falls = this.vz - lifts;
      if (this.slams) {
        this.slammed = this.slams;
        this.slams = 0;
        thump = SLAM.down;
        this.vz = -SLAM.sits;
      } else if (was && falls < -70) {
        thump = -falls;
        // the springs take most of it, the rest throws it up again a little
        this.vz = falls * (this.tuned ? spec.air.bounces : 0.45) * gives + lifts;
        this.pitching +=
          (Math.abs(this.pitch) > 0.05 ? -Math.sign(this.pitch) : 1) * thump * 0.012 * gives;
      }
      const k = sq(spec.spring);
      const ups = this.vz - lifts;
      // nothing holds one down that leaves the ground, whatever it carries
      const holds = ups > LIGHT ? spec.damp : damp;
      this.vz += (k * (mean - this.z) - 2 * holds * spec.spring * ups) * dt;
      // down into a hole it runs, out of it it labours
      const slope = clamp(climb, -0.7, 0.7) * FALL * 0.85;
      this.vx -= gx * slope * dt;
      this.vy -= gy * slope * dt;
    }
    this.z = Math.max(this.z + this.vz * dt, mean - 7);
    // how it would lie at rest, and how it leans: back when it pulls away, out of a bend; what
    // floats lies into it, like a boat
    const nose = this.flying
      ? this.pitch
      : -Math.atan(climb) - clamp(push * 0.00022, -0.09, 0.06) * spec.sways * gives;
    const side = this.flying ? this.roll : Math.atan(slant) + this.leans;
    if (spec.kind !== 'hover') thump = Math.max(thump, this.jars(dt, h));
    const s = spec.spring * 0.9;
    this.pitching += (s * s * (nose - this.pitch) - 2 * damp * s * this.pitching) * dt;
    this.rolling += (s * s * (side - this.roll) - 2 * damp * s * this.rolling) * dt;
    if (this.flying) this.pitching += 0.7 * dt;
    this.pitch = clamp(this.pitch + this.pitching * dt, -0.7, 0.7);
    this.roll = clamp(this.roll + this.rolling * dt, -0.6, 0.6);
    if (spec.kind !== 'car') return thump;
    for (let i = 0; i < 4; i++) {
      const { part } = feet[i]!;
      if (!part) continue;
      const want = clamp(h[i]! - this.z, -spec.travel, spec.travel) - this.rises;
      const now = this.lifts[part] ?? 0;
      this.lifts[part] = now + (want - now) * Math.min(1, dt * 40);
    }
    return thump;
  }

  /** How far a bend would have it lean at rest. */
  get leans(): number {
    const { spec, spin, ahead } = this;
    const much = clamp(spin * ahead * (spec.kind === 'hover' ? -0.0003 : 0.00024), -0.15, 0.15);
    return much * spec.sways * this.gives;
  }

  /** How heavily laden it is, 0 to 1. */
  private get laden(): number {
    return Math.min(1, (this.load?.on ?? 0) / LADEN.full);
  }

  /** How much of what it rocks with nothing on it does now. */
  private get gives(): number {
    return 1 - (1 - LADEN.gives) * this.laden;
  }

  /**
   * The far wall of a hole, or a stone: the wheel that runs up against it throws its corner of the
   * vehicle up and takes some of its speed. Gives back how hard that was, when it was hard.
   */
  private jars(dt: number, h: ArrayLike<number>): number {
    const { feet, mass } = this.spec;
    const before = this.jar;
    this.jar *= Math.exp(-9 * dt);
    for (let i = 0; i < 4; i++) {
      const f = feet[i]!;
      const was = this.under[i] ?? h[i]!;
      const now = (this.under[i] = was + (h[i]! - was) * Math.min(1, dt * 70));
      const rise = now - was - 0.3;
      if (rise <= 0 || this.flying || this.road) continue;
      const kick = Math.min(rise, 2) / Math.sqrt(mass);
      this.jar += kick;
      this.vz += kick * 9;
      this.pitching -= Math.sign(f.x) * kick * 0.42;
      this.rolling += Math.sign(f.y) * kick * 0.5;
      const keep = 1 - kick * 0.008;
      this.vx *= keep;
      this.vy *= keep;
    }
    return before < 3 && this.jar >= 3 ? 90 : 0;
  }

  /** A knock from outside: its way changes, and it is spun by where it was hit. */
  knock(x: number, y: number, ix: number, iy: number): void {
    const { mass, hull, kind } = this.spec;
    if (kind === 'post') return;
    this.vx += ix / mass;
    this.vy += iy / mass;
    const lazy = (sq(hull.long) + sq(hull.wide)) * 0.45 * mass;
    const twist = ((x - this.x) * iy - (y - this.y) * ix) / lazy;
    this.spin = clamp(this.spin + twist, -5, 5);
    if (Math.abs(twist) > REELS.round) this.reels = REELS.lasts;
  }

  /** Thrown up and tipped, by a blast beside it. In an arena each one more does less to one that is
   * on its way up already: a whole row of crates throws it no higher than one good blow, and nobody
   * who drives half across the pitch. A light one takes nothing off their speed. */
  toss(up: number, pitch: number, roll: number): void {
    if (this.spec.kind === 'post') return;
    const air = this.tuned?.air;
    const most = (air?.most ?? Infinity) * (this.driven ? REELS.driven : 1);
    const hard = Math.min(up, most);
    this.vz += hard * (up > 0 ? clamp(1 - this.vz / most, 0, 1) : 1);
    if (up > REELS.up) {
      this.reels = REELS.lasts;
      this.thrown = true;
      const light = Math.max(1, REELS.hard / hard);
      const keeps = air && this.driven ? (air.along * light) / this.speed : 1;
      if (keeps < 1) [this.vx, this.vy] = [this.vx * keeps, this.vy * keeps];
    }
    this.z += up > 60 ? 1.6 : 0;
    this.pitching += pitch;
    this.rolling += roll;
  }

  /** Its wheels are caught by something low: it goes over once, that way, and that is no jump of its own. */
  trips(way: number, up: number): void {
    const { tuned, spec } = this;
    if (!tuned) return;
    this.toss(up, 0, 0);
    const fall = tuned.air.fall * spec.air.falls;
    const down = (this.vz + Math.sqrt(sq(this.vz) + 2 * fall * Math.max(0, this.up))) / fall;
    this.goes = this.flips = Math.max(FLIP.least, Math.min(1.1, down * FLIP.soon));
    this.flipped = turn(this.a, way);
    this.fierce = false;
    this.light = true;
    this.pitching = -this.pitch * 3;
    this.rolling = -this.roll * 3;
  }

  /** Everything about it is as it is with that one, of the same make, whose parts it shares: to see
   * where that one will be without touching it. */
  copies(v: Vehicle): void {
    const { stand, under, lifts, spot, stood } = this;
    Object.assign(this, v, { stand, under, lifts, spot, stood });
    stand.set(v.stand);
    under.length = 0;
    under.push(...v.under);
    Object.assign(lifts, v.lifts);
    Object.assign(spot, v.spot);
    this.placed = -1;
  }

  /** Shown there, turned and leaning as if hands had already done what they will: all the ground
   * and others do to it is as it is with that one. */
  poses(v: Vehicle, x: number, y: number, a: number, lean: number): void {
    const { z, vz, pitch, flying, paved, holds, wet, near, ran, dip, gape, age, whirl } = v;
    Object.assign(this, { x, y, a, z, vz, pitch, flying, paved, holds, wet, near, ran });
    const { flips, goes, flipped } = v;
    Object.assign(this, { dip, gape, age, whirl, reels: v.reels, flips, goes, flipped });
    const { rises, flat, heaves, askew, road } = v;
    Object.assign(this, { rises, flat, heaves, askew, road });
    this.roll = v.roll + lean;
    // its gun points where it points, whichever way its nose is shown
    this.aim = v.aim - turn(v.a, a);
    Object.assign(this.lifts, v.lifts);
    this.placed = -1;
  }

  /** A part of it stands on something: so far up, once it has got there. */
  raise(part: string, up: number, dt: number): void {
    const now = this.lifts[part] ?? 0;
    this.lifts[part] = now + (up - now) * Math.min(1, dt * 12);
  }

  /** Somebody else has put its parts elsewhere. */
  unsettle(): void {
    this.placed = -1;
  }

  /** Its parts where they are at this step. */
  settle(): Rig {
    if (this.placed === this.tick) return this.rig;
    this.placed = this.tick;
    this.rig.place(this.stands(), this.pose(), this.lifts);
    return this.rig;
  }

  private readonly stood: Mat4 = identity();

  private stands(): Mat4 {
    const { kind } = this.spec;
    // these lean as a whole, on their feet; a car's body does on its wheels
    const k = kind === 'car' ? 0 : kind === 'mech' ? 0.5 : 1;
    let bob = 0;
    if (kind === 'mech') {
      const { stride: far = STRIDE } = this.spec;
      const up = Math.abs(Math.sin((this.ran / far) * Math.PI * 2)) * 3.5 - 4;
      bob = (up * far) / STRIDE - sinks(this.bend);
    } else if (kind === 'hover') bob = 1 + Math.sin(this.age * 2.9) * 0.9;
    return this.frames(bob, k, this.stood);
  }

  /** Where it is and how it lies, `bob` higher and with only so much `k` of its lean: over its middle
   * while it flips. Its parts hang on this, and what is bolted on goes by those (`bolts`). */
  frames(bob: number, k: number, out: Mat4): Mat4 {
    const { x, y, z, flipped, tumbles: over } = this;
    const a = this.a + this.askew;
    const [roll, pitch] = [this.roll * k, this.pitch * k];
    if (this.flat) return pressed(hung(WORLD, x, y, z, roll, pitch, a, out), this.flat);
    bob += this.rises;
    if (!over) return hung(WORLD, x, y, z + bob, roll, pitch, a, out);
    const mid = (this.spec.hull.low + this.high) / 2;
    hung(WORLD, x, y, z + mid, 0, over, a + flipped, out);
    return hung(out, 0, 0, bob - mid, roll, pitch, -flipped, out);
  }

  /** Where whatever is bolted on to its body goes: from a place about it, as it stands there still and level,
   * to where that is now. */
  bolts(out: Mat4): Mat4 {
    return this.settle().bolts(this.spec.core.part, out);
  }

  private pose(): Pose {
    const { kind } = this.spec;
    if (kind === 'car') {
      const roll: Vec3 = [0, this.ran / this.spec.wheel, 0];
      const steer = this.steer * 0.42;
      return {
        body: [this.roll, this.pitch, 0],
        gun: [0, this.dip, this.aim],
        dog: [0, 0, steer * 0.9 + this.aim * 0.2],
        'wheel-rr': this.braking ? [0, 0, 0] : roll,
        'wheel-rl': this.braking ? [0, 0, 0] : roll,
        'wheel-mr': roll,
        'wheel-ml': roll,
        key: [this.ran * 0.07, 0, 0],
        'wheel-fr': [0, roll[1], steer],
        'wheel-fl': [0, roll[1], steer],
        ...(this.tailed && this.wags()),
      };
    }
    if (kind === 'tank')
      return {
        turret: [0, 0, this.aim],
        barrel: [0, this.dip, 0],
        dog: [0, 0, Math.sin(this.age * 0.7) * 0.3],
      };
    if (kind === 'hover')
      return {
        fan: [this.whirl, 0, 0],
        fins: [0, 0, -this.steer * 0.6],
        gun: [0, this.dip, this.aim],
        dog: [0, 0, this.steer * 0.38 + this.aim * 0.2],
      };
    if (kind === 'post') {
      // a gun has a head that looks where it shoots; on a radar it goes round and round
      const guns = this.spec.gun.part === 'gun';
      return {
        head: guns ? [0, this.dip, this.aim] : [0, 0, this.age * 1.5],
        dog: [0, 0, Math.sin(this.age * 1.1) * 0.4],
      };
    }
    if (kind === 'beast') return this.prowls();
    if (this.spec.stride) return this.struts(this.ran / this.spec.stride);
    const t = this.ran / STRIDE;
    const sway = Math.sin(t * Math.PI * 2);
    return {
      ...stride(t),
      torso: [0, 0.1, this.aim + sway * 0.05],
      'arm-r': [0, -0.1 + sway * 0.1 - this.heaves * HEAVES, 0],
      'arm-l': [0, this.dip - 0.1 - this.heaves * HEAVES, 0],
    };
  }

  /** The king's great cat: its head turned to whom it is after, its tail never still. */
  private prowls(): Pose {
    const { age, aim, dip, gape } = this;
    const look = clamp(aim, -0.75, 0.75);
    const claw: Vec3 = [0, dip, aim];
    return {
      head: [0, 0.03 + Math.sin(age * 2.1) * 0.03 - gape * 0.16, look],
      jaw: [0, 0.06 + gape * 0.62, 0],
      dog: [0, 0, aim - look],
      'claw-r': claw,
      'claw-l': claw,
      ...this.wags(),
    };
  }

  /** The general on his boots, `t` steps along: he sways as he walks, more so when he sees stars. */
  private struts(t: number): Pose {
    const { age, aim, dip, gape, giddy, lash, bend } = this;
    const sway = Math.sin(t * Math.PI * 2);
    const legs = stride(t, bend);
    const kicks = legs['thigh-r']!;
    const gun: Vec3 = [0, dip, 0];
    return {
      ...legs,
      'thigh-r': [0, kicks[1] - lash, 0],
      hips: [sway * 0.05 + Math.sin(age * 3.1) * 0.1 * giddy, 0, 0],
      torso: [
        Math.sin(age * 4.3) * 0.13 * giddy,
        Math.cos(age * 3.7) * 0.11 * giddy - gape * 0.1 + bend * 0.1,
        aim + sway * 0.05,
      ],
      jaw: [0, 0.04 + gape * 0.6, 0],
      dog: [0, 0, Math.sin(age * 1.3) * 0.4],
      'arm-r': gun,
      'arm-l': gun,
    };
  }

  /** A tail is never still, and it swings when somebody comes up from behind. */
  private wags(): Pose {
    const { age, lash } = this;
    return {
      tail: [0, 0.3 - Math.abs(lash) * 0.16, 0.3 * Math.sin(age * 1.3 + 0.7) + lash * 0.5],
      'tail-2': [0, 0.25 - Math.abs(lash) * 0.12, 0.4 * Math.sin(age * 1.3) + lash * 0.35],
      'tail-3': [0, -0.2, 0.5 * Math.sin(age * 1.3 - 0.8) + lash * 0.3],
    };
  }

  /** How far the parts that run round have run. */
  get running(): Readonly<Record<string, number>> {
    const { ran, spin } = this;
    const [r, l] = [ran + spin * 4, -ran + spin * 4];
    return {
      'track-r': r,
      'track-l': l,
      'track-fr': r,
      'track-rr': r,
      'track-fl': ran - spin * 4,
      'track-rl': ran - spin * 4,
    };
  }

  /** Where the next shot of a gun leaves it. */
  muzzle({ part, twin, mouths }: Pick<GunSpec, 'part' | 'mouths' | 'twin'>): Vec3 {
    const n = this.mouth++;
    const other = twin && this.has(twin) && (n % 2 || !this.has(part));
    const p: RigPart = this.settle().part(other ? twin : part);
    return apply(p.m, mouths[(twin ? n >> 1 : n) % mouths.length]!);
  }
}
