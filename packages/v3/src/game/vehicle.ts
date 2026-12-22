import { apply, hung, identity, type Mat4, type Vec3 } from '../engine/math';
import type { Pose } from '../models/place';
import { stride } from '../models/stride';
import { turn, type Place } from '../world/course';
import { Rig, type RigPart, type Stock } from './rig';
import type { Make } from './garage';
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
});

/** What pulls things down: more than on earth, or blocks this small would seem to float. */
export const FALL = 300;
/** Seconds of boost in a full tank, and how long it takes to fill. */
const TANK = { lasts: 2.4, fills: 7 } as const;
/** What a mech's jump takes out of the tank, and how fast it goes up. */
const JUMP = { takes: 0.34, up: 190, on: 55 } as const;
/** How far a mech gets with a step of each foot. */
const STRIDE = 96;

/** How high the ground is at a place. */
export type Floor = (x: number, y: number) => number;

const WORLD = identity();
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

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
  /** Whether it is on the road. */
  paved = true;
  /** Forward and to its left, blocks a second. */
  ahead = 0;
  aside = 0;
  /** Where its gun points, from its nose, and what it is after. */
  aim = 0;
  prey: Vehicle | null = null;
  /** How far down the gun looks. */
  dip = 0.05;
  boost = 1;
  boosting = false;
  /** Seconds it still flies along by itself, after a crate of boost. */
  surge = 0;
  braking = false;
  /** How far down the foot is, 0 to 1. */
  gas = 0;
  cool = 0;
  reload = 0;
  /** How much better than its make it goes now: rivals far behind find a little more. */
  help = 1;
  /** What it has with it, and when it may lay the next mine. */
  rockets: number;
  mines = 0;
  lay = 0;
  mouth = 0;
  /** What its frame has taken: at 1 it breaks up. */
  strain = 0;
  /** Seconds since it blew up; below 0 while it runs. */
  dead = -1;
  /** Seconds since it was put on the road, and seconds nothing hurts it yet. */
  age = 0;
  safe = 0;
  private steer = 0;
  /** How high the ground is under each foot, the same less its grain, and how hard it has been
   * jarred lately. */
  private readonly stand = new Float64Array(4);
  private readonly under: number[] = [];
  private jar = 0;
  /** How high each foot stands, as the picture shows it. */
  private readonly lifts: Record<string, number> = {};
  private readonly core: readonly number[];
  /** Which step its parts were last put in place for. */
  private placed = -1;
  tick = 0;

  constructor(
    readonly name: Make,
    readonly spec: Spec,
    readonly stock: Stock,
    public x: number,
    public y: number,
    public a: number,
  ) {
    this.rig = new Rig(stock);
    this.core = this.cores();
    this.rockets = spec.big.holds;
  }

  get alive(): boolean {
    return this.dead < 0;
  }

  get speed(): number {
    return Math.hypot(this.vx, this.vy);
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

  /** How many of its wheels are gone. */
  get lame(): number {
    let n = 0;
    for (const f of this.spec.feet) if (f.part && !this.has(f.part)) n++;
    return n;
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
    const fx = Math.cos(this.a);
    const fy = Math.sin(this.a);
    let u = this.vx * fx + this.vy * fy;
    let w = -this.vx * fy + this.vy * fx;
    const { lame, paved: road } = this;
    this.braking = c.brake;
    this.gas = c.brake ? 0 : c.gas;

    // the wheel: turned to where the thumb points, or as the keys say
    let steer = c.steer;
    if (c.want !== null) {
      const off = turn(this.a, c.want);
      steer = clamp(off * 3.4 - this.spin * 0.16, -1, 1);
      // pointed backwards with the brake held it goes back straight
      if (c.brake && u < 20 && Math.abs(off) > 2) steer = 0;
    }
    this.steer += (steer - this.steer) * Math.min(1, dt * 14);
    const firm = this.flying ? 0.12 : 1;
    const rolling = clamp(u / 75, -1, 1);
    // a wheel gone pulls it over to that side
    let pull = 0;
    for (const f of spec.feet)
      if (f.part && !this.has(f.part)) pull += Math.sign(f.y) * 0.3 * Math.min(1, Math.abs(u) / 90);
    const rate = (steer * (c.brake && u > 60 ? 1.18 : 1) * (1 - lame * 0.12) + pull) * spec.turn;
    this.spin += (rate * rolling - this.spin) * Math.min(1, dt * spec.nimble * firm);

    // the engine
    const slow = (road ? 1 : spec.rough) * (1 - Math.min(0.5, lame * 0.2));
    if (spec.kind === 'mech') u += this.leap(c, u);
    else {
      const asked = c.boost && this.boost > 0;
      this.boosting = (asked || this.surge > 0) && c.gas > 0 && !this.flying;
      if (this.boosting && this.surge <= 0) this.boost = Math.max(0, this.boost - dt / TANK.lasts);
    }
    if (!c.boost) this.boost = Math.min(1, this.boost + dt / TANK.fills);
    const top = spec.top * slow * this.help * (this.boosting ? 1.42 : 1);
    const before = u;
    if (!this.flying) {
      if (c.brake) u = u > 6 ? Math.max(0, u - spec.stop * dt) : Math.max(-95, u - spec.push * dt);
      else if (c.gas > 0) {
        const force = spec.push * (this.boosting ? 2.1 : 1) * c.gas;
        if (u < top) u += force * (1 - Math.max(0, u / top) ** 2 * 0.86) * dt;
        if (u > top) u -= (u - top) * 1.5 * dt;
      } else u *= Math.exp(-0.75 * dt);
      if (!road) u *= Math.exp((spec.rough - 1) * 0.66 * dt);
      if (lame) u *= Math.exp(-0.25 * lame * dt);
    }
    const push = (u - before) / dt;

    // the tyres: what slides sideways is brought back in line, and most of its speed with it
    if (!this.flying) {
      const sliding = c.brake && u > 60 && Math.abs(steer) > 0.25;
      const load = Math.min(1, Math.abs(this.spin * u) / 900);
      const grip = (sliding ? spec.loose : spec.grip * (1 - 0.4 * load)) * (road ? 1 : 0.62);
      const was = w;
      w *= Math.exp(-grip * dt);
      if (u > 20) u = Math.sqrt(u * u + (was * was - w * w) * 0.62);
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

  /** The springs: how high it stands and how it lies on the ground under its feet. */
  private ride(dt: number, gx: number, gy: number, push: number, floor: Floor): number {
    const { spec, stand: h } = this;
    const { feet } = spec;
    for (let i = 0; i < 4; i++) {
      const f = feet[i]!;
      h[i] = floor(this.x + gx * f.x - gy * f.y, this.y + gy * f.x + gx * f.y);
      if (f.part && !this.has(f.part)) h[i]! -= 5;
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
    this.flying = this.z > mean + 1.4;
    let thump = 0;
    if (this.flying) this.vz -= FALL * dt;
    else {
      if (was && this.vz < -70) {
        thump = -this.vz;
        // the springs take most of it, the rest throws it up again a little
        this.vz *= 0.45;
        this.pitching += (Math.abs(this.pitch) > 0.05 ? -Math.sign(this.pitch) : 1) * thump * 0.012;
      }
      const k = spec.spring ** 2;
      this.vz += (k * (mean - this.z) - 2 * spec.damp * spec.spring * this.vz) * dt;
      // down into a hole it runs, out of it it labours
      const slope = clamp(climb, -0.7, 0.7) * FALL * 0.85;
      this.vx -= gx * slope * dt;
      this.vy -= gy * slope * dt;
    }
    this.z = Math.max(this.z + this.vz * dt, mean - 7);
    // how it would lie at rest, and how it leans: back when it pulls away, out of a bend
    const nose = this.flying ? this.pitch : -Math.atan(climb) - clamp(push * 0.00022, -0.09, 0.06);
    const side = this.flying
      ? this.roll
      : Math.atan(slant) + clamp(this.spin * this.ahead * 0.00024, -0.15, 0.15);
    thump = Math.max(thump, this.jars(dt, h));
    const s = spec.spring * 0.9;
    this.pitching += (s * s * (nose - this.pitch) - 2 * spec.damp * s * this.pitching) * dt;
    this.rolling += (s * s * (side - this.roll) - 2 * spec.damp * s * this.rolling) * dt;
    if (this.flying) this.pitching += 0.7 * dt;
    this.pitch = clamp(this.pitch + this.pitching * dt, -0.7, 0.7);
    this.roll = clamp(this.roll + this.rolling * dt, -0.6, 0.6);
    if (spec.kind !== 'car') return thump;
    for (let i = 0; i < 4; i++) {
      const { part } = feet[i]!;
      if (!part) continue;
      const want = clamp(h[i]! - this.z, -5, 5);
      const now = this.lifts[part] ?? 0;
      this.lifts[part] = now + (want - now) * Math.min(1, dt * 40);
    }
    return thump;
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
      if (rise <= 0 || this.flying) continue;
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
    const { mass, hull } = this.spec;
    this.vx += ix / mass;
    this.vy += iy / mass;
    const lazy = (hull.long ** 2 + hull.wide ** 2) * 0.45 * mass;
    const twist = ((x - this.x) * iy - (y - this.y) * ix) / lazy;
    this.spin = clamp(this.spin + twist, -5, 5);
  }

  /** Thrown up and tipped, by a blast beside it. */
  toss(up: number, pitch: number, roll: number): void {
    this.vz += up;
    this.z += up > 60 ? 1.6 : 0;
    this.pitching += pitch;
    this.rolling += roll;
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
    const bob =
      kind === 'mech' ? Math.abs(Math.sin((this.ran / STRIDE) * Math.PI * 2)) * 3.5 - 4 : 0;
    return hung(
      WORLD,
      this.x,
      this.y,
      this.z + bob,
      this.roll * k,
      this.pitch * k,
      this.a,
      this.stood,
    );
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
        'wheel-fr': [0, roll[1], steer],
        'wheel-fl': [0, roll[1], steer],
      };
    }
    if (kind === 'tank')
      return {
        turret: [0, 0, this.aim],
        barrel: [0, this.dip, 0],
        dog: [0, 0, Math.sin(this.age * 0.7) * 0.3],
      };
    const t = this.ran / STRIDE;
    const sway = Math.sin(t * Math.PI * 2);
    return {
      ...stride(t),
      torso: [0, 0.1, clamp(this.aim, -1, 1) + sway * 0.05],
      'arm-r': [0, -0.1 + sway * 0.1, 0],
      'arm-l': [0, this.dip - 0.1, 0],
    };
  }

  /** How far the parts that run round have run. */
  get running(): Readonly<Record<string, number>> {
    return { 'track-r': this.ran + this.spin * 4, 'track-l': -this.ran + this.spin * 4 };
  }

  /** Where the next shot of a gun leaves it. */
  muzzle(gun: Pick<GunSpec, 'part' | 'mouths'>): Vec3 {
    const p: RigPart = this.settle().part(gun.part);
    return apply(p.m, gun.mouths[this.mouth++ % gun.mouths.length]!);
  }
}
