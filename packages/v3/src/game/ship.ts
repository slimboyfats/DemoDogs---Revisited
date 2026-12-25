import { chain, rotation, scaling, translation, type Mat4, type Vec3 } from '../engine/math';
import { BREAKER, HELM, HULL, TIMBER } from '../models/breaker';
import { turn } from '../world/course';
import type { Solid } from '../world/solid';
import type { Controls, Taker, Vehicle } from './vehicle';

/** How many seconds it takes one to get up on its bridge, and how high one leaps for that. */
export const BOARDS = { for: 0.5, up: 60 } as const;
/** For how many seconds its coal lasts, how many times as fast that burns with BOOST down, and how much
 * of it there is at the most in all: one of the great cans on the way is worth so much more, and no
 * boost without end. How fast it goes, with BOOST as well, and how much faster in a second; how fast
 * it turns at the most, how soon it does, and how hard over the wheel is for each radian it is to
 * turn. */
export const SAILS = {
  ...{ for: 9, burns: 1.7, most: 1.5, fast: 390, flat: 500, gains: 420, slows: 180 },
  ...{ turns: 1.15, eases: 3.2, hard: 2.4 },
} as const;
/** It goes about before the boards: so many seconds it looks on from its bow, and so near to them;
 * and its middle never gets any nearer than that. */
const BOARDED = { looks: 0.78, near: 50, least: 165 } as const;

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** One of the two icebreakers: where it is and what it does, and whoever steers it. */
export class Ship implements Taker {
  does: 'waits' | 'boards' | 'sails' | 'sinks' | 'away' | 'rises' = 'waits';
  /** For how many seconds it has done that. */
  t = 0;
  /** Where its middle is, how high over the ice it lies, which way it points, how far its bow is down
   * and it leans over; and how fast it goes. */
  x: number;
  y: number;
  z = 0;
  a: number;
  pitch = 0;
  lean = 0;
  v = 0;
  /** How far it has gone since it last broke the ice, and for the pictures in between. */
  s = 0;
  readonly spin = 0;
  /** Who steers it, in the order of the game's vehicles too; from where they came, and how much was in
   * their tank. */
  by: Vehicle | null = null;
  who = -1;
  from: Vec3 = [0, 0, 0];
  tank = 0;
  /** Which way one of those goes whom nobody drives; when it last went into a planet. */
  want = 0;
  raided = -9;
  /** They have let go of JUMP since, and pressed it again. */
  private free = false;
  asks = false;
  readonly hides = false;
  readonly deep = 0;
  readonly says = 'LEAP';

  constructor(
    /** What it is while it lies there. */
    public hull: Solid,
    readonly home: { readonly x: number; readonly y: number; readonly a: number },
    private readonly inside: (x: number, y: number) => number,
  ) {
    [this.x, this.y, this.a] = [home.x, home.y, home.a];
  }

  to(does: Ship['does']): void {
    [this.does, this.t] = [does, 0];
  }

  /** How far along it from its middle a place is, and how far off to the side. */
  sees(x: number, y: number): readonly [on: number, off: number] {
    const [c, s] = [Math.cos(this.a), Math.sin(this.a)];
    const [dx, dy] = [x - this.x, y - this.y];
    return [dx * c + dy * s, dy * c - dx * s];
  }

  /** A place on it, or before it. */
  at(on: number, off = 0): readonly [x: number, y: number] {
    const [c, s] = [Math.cos(this.a), Math.sin(this.a)];
    return [this.x + c * on - s * off, this.y + s * on + c * off];
  }

  /** Half as broad as it is there: it is as sharp as a ship at its bow. */
  static half(on: number): number {
    const { bow, half } = HULL;
    const k = clamp((bow - on) / (bow * 0.62), 0, 1);
    return on < -BREAKER.long * TIMBER * 0.5 ? 0 : half * Math.sqrt(k);
  }

  /** Where its blocks are when its middle is there. */
  frame(x = this.x, y = this.y, a = this.a): Mat4 {
    const { long, wide, under } = BREAKER;
    return chain(
      translation(x, y, this.z),
      rotation(2, a),
      rotation(1, this.pitch),
      rotation(0, this.lean),
      scaling(TIMBER),
      translation(-long / 2, -wide / 2, -under),
    );
  }

  /** Somebody is on their way up to its bridge. */
  takes(v: Vehicle, who: number): void {
    [this.by, this.who, this.from] = [v, who, [v.x, v.y, v.z]];
    [this.free, this.asks, this.tank, this.v, this.s] = [false, false, v.boost, 0, 0];
    this.raided = -9;
    v.taken = this;
    Object.assign(v, { held: 0, spin: 0, reels: 0, flips: 0, slams: 0, boosting: false, boost: 1 });
    Object.assign(v, { braking: false, whips: false, gas: 0, pitch: 0, roll: 0, prey: null });
    this.to('boards');
  }

  carries(v: Vehicle, dt: number, c: Controls): void {
    v.held += dt;
    if (v === this.by && v.driven) {
      if (!c.jump) this.free = true;
      else if (this.free) this.asks = true;
    }
    if (v.held < BOARDS.for) {
      const k = v.held / BOARDS.for;
      const [x, y, z] = this.from;
      const [hx, hy] = this.at(-HELM.back);
      [v.x, v.y] = [x + (hx - x) * k, y + (hy - y) * k];
      v.z = v.up = z + (HELM.high - z) * k + 4 * BOARDS.up * k * (1 - k);
      v.a += turn(v.a, this.a) * Math.min(1, dt * 9);
      [v.vx, v.vy, v.vz] = [0, 0, 0];
      v.flying = true;
      return;
    }
    v.flying = false;
    v.z = v.up = HELM.high;
    const want = v.driven ? c.want : this.want;
    let hard = want === null ? c.steer : clamp(turn(v.a, want) * SAILS.hard, -1, 1);
    const [ca, sa] = [Math.cos(v.a), Math.sin(v.a)];
    const speed = Math.hypot(v.vx, v.vy);
    const ahead = HELM.back + HULL.bow + speed * BOARDED.looks;
    if (this.inside(v.x + ca * ahead, v.y + sa * ahead) < BOARDED.near) {
      // about, to where there is room, whatever they want
      const in_ = turn(v.a, Math.atan2(-v.y, -v.x));
      if (Math.abs(in_) > 0.2) hard = Math.sign(in_);
    }
    v.spin += (hard * SAILS.turns - v.spin) * Math.min(1, dt * SAILS.eases);
    const burns = v.driven && c.boost;
    const to = burns ? SAILS.flat : SAILS.fast;
    const fast = speed + clamp(to - speed, -SAILS.slows * dt, SAILS.gains * dt);
    const left = v.boost - (dt / SAILS.for) * (burns ? SAILS.burns : 1);
    v.boost = clamp(left, 0, Math.max(0, SAILS.most - v.held / SAILS.for));
    // it turns about its middle, which is before the bridge
    v.a += v.spin * dt;
    const [cb, sb] = [Math.cos(v.a), Math.sin(v.a)];
    let x = v.x + ca * HELM.back + cb * fast * dt;
    let y = v.y + sa * HELM.back + sb * fast * dt;
    const less = BOARDED.least - this.inside(x, y);
    if (less > 0) {
      const far = Math.hypot(x, y) || 1;
      [x, y] = [x - (x / far) * less, y - (y / far) * less];
    }
    [v.vx, v.vy, v.vz] = [cb * fast, sb * fast, 0];
    [v.x, v.y] = [x - cb * HELM.back, y - sb * HELM.back];
  }

  /** It is where whoever steers it is. */
  follows(): void {
    const { by } = this;
    if (!by) return;
    this.a = by.a;
    this.v = Math.hypot(by.vx, by.vy);
    this.x = by.x + Math.cos(by.a) * HELM.back;
    this.y = by.y + Math.sin(by.a) * HELM.back;
  }
}
