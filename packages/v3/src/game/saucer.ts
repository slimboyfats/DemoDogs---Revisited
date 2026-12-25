import { chain, rotation, scaling, translation, type Mat4 } from '../engine/math';
import { HUB, SAUCER, TIN } from '../models/saucer';
import { turn } from '../world/course';

/** How fast it goes with nothing in it and with all it can hold, and in a hurry; how much faster in a
 * second; and how much slower than that it is for each block it is yet away from where it is to stop. */
export const FLIES = { light: 250, full: 165, hurry: 340, gains: 260, stops: 1.7 } as const;
/** How high its belly is over the ground, with nothing in it and with all it can hold, and how soon it
 * is that high. */
export const HIGH = { light: 88, full: 58, soon: 1.5 } as const;
/** How far it leans over for each block a second it gets faster, how soon, and how fast its face comes
 * round to where it goes; and how fast the lamps go round it. */
const LEANS = { by: 0.0016, most: 0.42, soon: 4.5, turns: 2.6, lamps: 1.1 } as const;
/** After a blow it sways to and fro: so far, so often, and for how long. */
const SWAYS = { far: 0.36, often: 9, for: 1.1 } as const;

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** The cat burglar's saucer: where it is, and how it gets from one place to another. */
export class Saucer {
  /** Where the middle of its belly is, how fast that goes, which way it looks and how it lies in the
   * air; how far round its lamps have gone. */
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  a = 0;
  pitch = 0;
  lean = 0;
  spin = 0;
  /** Not on a way of its own. */
  readonly s = 0;
  /** For how many seconds it sways yet. */
  shaken = 0;
  /** How it leans because it gets faster or slower. */
  private readonly tips: [number, number] = [0, 0];

  get speed(): number {
    return Math.hypot(this.vx, this.vy);
  }

  /** It is there now, and at rest. */
  puts(x: number, y: number, z: number, a: number): void {
    Object.assign(this, { x, y, z, a, vx: 0, vy: 0, vz: 0, pitch: 0, lean: 0, shaken: 0 });
    this.tips.fill(0);
  }

  /** `dt` seconds on to a place, so high up and no faster than `fast`; `stops`: it is to stay there.
   * Gives back how far it is from there. */
  flies(dt: number, x: number, y: number, high: number, fast: number, stops: boolean): number {
    const [dx, dy] = [x - this.x, y - this.y];
    const far = Math.hypot(dx, dy);
    const to = stops ? Math.min(fast, far * FLIES.stops) : fast;
    const k = to / (far || 1);
    const [wx, wy] = [dx * k - this.vx, dy * k - this.vy];
    const more = Math.min(1, (FLIES.gains * dt) / (Math.hypot(wx, wy) || 1));
    const [ax, ay] = [wx * more, wy * more];
    this.vx += ax;
    this.vy += ay;
    const vz = (high - this.z) * HIGH.soon;
    this.vz += clamp(vz - this.vz, -FLIES.gains * dt * 1.4, FLIES.gains * dt * 1.4);
    this.moves(dt);
    this.lies(dt, ax / dt, ay / dt);
    if (this.speed > 40) this.looks(dt, Math.atan2(this.vy, this.vx));
    return far;
  }

  moves(dt: number): void {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;
    this.spin += LEANS.lamps * dt;
    this.shaken = Math.max(0, this.shaken - dt);
  }

  /** It looks that way, as soon as it can. */
  looks(dt: number, a: number): void {
    this.a += clamp(turn(this.a, a), -LEANS.turns * dt, LEANS.turns * dt);
  }

  /** It leans into the way it is pushed. */
  private lies(dt: number, ax: number, ay: number): void {
    const [c, s] = [Math.cos(this.a), Math.sin(this.a)];
    const { by, most, soon } = LEANS;
    const k = Math.min(1, soon * dt);
    const { tips } = this;
    tips[0] += (clamp((ax * c + ay * s) * by, -most, most) - tips[0]) * k;
    tips[1] += (clamp((ay * c - ax * s) * by, -most, most) - tips[1]) * k;
    const hard = (SWAYS.far * this.shaken) / SWAYS.for;
    this.pitch = tips[0] + Math.sin(this.shaken * SWAYS.often) * hard;
    this.lean = -tips[1] + Math.cos(this.shaken * SWAYS.often * 1.2) * hard;
  }

  /** Somebody struck it. */
  shakes(): void {
    this.shaken = SWAYS.for;
  }

  /** Where the blocks of something of it are, that has its middle there and that many of them below. */
  frame(big: number = TIN, mx: number = HUB.x, my: number = HUB.y, under = 0, round = 0): Mat4 {
    return chain(
      translation(this.x, this.y, this.z),
      rotation(2, this.a),
      rotation(1, this.pitch),
      rotation(0, this.lean),
      rotation(2, round),
      scaling(big),
      translation(-mx, -my, -under),
    );
  }

  /** How far a place is from it, in parts of how far it reaches there: less than one is in it. `wide`,
   * `high`: how big whatever is there is, from its middle. */
  near(x: number, y: number, z: number, wide: number, high: number): number {
    const thick = (SAUCER.high * TIN) / 2;
    const far = Math.hypot(x - this.x, y - this.y) / (SAUCER.r * TIN + wide);
    return Math.hypot(far, (z - this.z - thick) / (thick + high));
  }
}
