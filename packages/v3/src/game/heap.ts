import { identity, type Mat4 } from '../engine/math';
import { Swarm } from '../engine/swarm';
import { sizeOf } from './scrap';
import { tinted, type Dye } from './sides';
import type { Vehicle } from './vehicle';

/**
 * What a magnet holds gives a little, and no more: it stands on the vehicle as one with it, and goes the
 * way that goes at the same moment. Whoever drives sees hardly anything else of what they steer, so a
 * pile that swung about and pointed another way than the vehicle was as good as a wheel that does not
 * answer. `pulls` is how hard each of these comes back to where it belongs (more: sooner), `slows` what
 * keeps it from going on over to the other side: less than twice the root of `pulls` has it rock.
 */
export const GIVES = {
  /** Up and down. In the air it comes apart by so much of its height (`air`); how fast one goes up or
   * comes down in that moment tells on it so much (`heavy`), and it is never pressed flatter than so. */
  tall: { pulls: 150, slows: 21, air: 0.06, heavy: 0.045, least: 0.22 },
  /** Out to all sides, as one is struck: how fast by a hard blow, and never faster than so. */
  apart: { pulls: 230, slows: 26, struck: 9, most: 10 },
  /** Over to one side, by so much for each block of height: against the way it is pushed, out of a bend,
   * and away from a blow. */
  lean: { pulls: 200, slows: 28, push: 0.00012, side: 0.0001, most: 0.05, struck: 4.4 },
  /** Wider for a moment with each one that lands on it. */
  puff: { pulls: 420, slows: 34, each: 0.2, most: 1.6 },
} as const;
/** For so many seconds whoever was struck is white, and not again before so many more are over. */
const FLASH = { lasts: 0.13, rests: 0.7 } as const;
/** One that comes: seconds to its place, faster and faster, and for how long it is bigger and brighter
 * once it is there. */
export const SNAPS = { takes: 0.15, lands: 0.13, size: 0.6, glow: 0.4 } as const;
export const SNAPPED = SNAPS.takes + SNAPS.lands;
/** How much of the light there is gets to one, from its foot to its top: one sees that it is a heap. Of
 * one that is all in one colour it is more, or that would be another one down there. */
const LIT = [0.5, 0.64, 0.77, 0.88, 0.96, 1.03, 1.09, 1.14].map((k) => Swarm.shades(k));
const DYED = [0.78, 0.88, 0.97, 1.05, 1.12, 1.18, 1.24, 1.3].map((k) => Swarm.shades(k));
/** From so far apart on one sees in between them. */
const GAPS = 0.09;

const clamp = (n: number, by: number): number => Math.max(-by, Math.min(by, n));

/** Whoever nothing can be done to yet lights up, so often a second, so much, and less in the last moments. (They
 * came and went in the picture for that, and one lost sight of oneself for a tenth of a round.) */
const GLOWS = { beats: 2.5, least: 0.12, much: 0.55, ends: 0.35 } as const;

/** How much that is with so many seconds of it left. */
export function glows(left: number): number {
  const { beats, least, much, ends } = GLOWS;
  const beat = 0.5 + 0.5 * Math.cos(left * beats * Math.PI * 2);
  return left > 0 ? (least + (much - least) * beat) * Math.min(1, left / ends) : 0;
}

/** One number that is pulled back to where it belongs. */
class Swing {
  x = 0;
  v = 0;
  /** How fast it will be in its next step, if nothing happens to it until then. */
  private goes = 0;

  constructor(private readonly by: { readonly pulls: number; readonly slows: number }) {}

  step(to: number, dt: number): void {
    this.v = this.next(to, dt);
    this.x += this.v * dt;
    this.goes = this.next(to, dt);
  }

  private next(to: number, dt: number): number {
    return this.v + ((to - this.x) * this.by.pulls - this.v * this.by.slows) * dt;
  }

  /** Where it is so many seconds after its last step: on the way to where the next one has it. */
  after(on: number): number {
    return this.x + this.goes * on;
  }
}

/** Some cubes that hang together: `n` of them, three numbers of `at` for the place of each. */
export interface Piled {
  readonly n: number;
  readonly at: ArrayLike<number>;
  /** What each is made of, and a number of its own: how big it is, how it lies, how light it is. */
  readonly m: ArrayLike<number>;
  readonly own: ArrayLike<number>;
  /** How high they go. */
  readonly top: number;
  /** From how many cubes on nothing is to be seen of each. */
  readonly hides?: ArrayLike<number>;
  /** Where each was, beside its place, when it came, and how many seconds ago that is. */
  readonly was?: ArrayLike<number>;
  readonly age?: ArrayLike<number>;
  /** What each is made of from when it is there on, as it is somebody's by then, and which of them are
   * of the trim of that. */
  readonly dye?: Dye | null;
  readonly trims?: ArrayLike<number>;
}

/**
 * How what is piled up on a vehicle moves, and what it looks like: loose stuff that a magnet holds. It
 * goes wherever the vehicle goes, lifts and comes apart a little in the air, slams together as one comes
 * down, and bursts and is pulled back in when one is struck. No rule asks for any of it.
 */
export class Heap {
  /** How white whoever was struck is, 0 to 1. */
  flash = 0;
  /** How much all of it lights up for as long as nothing can be done to them (`glows`). */
  shine = 0;
  /** It goes every other step: for a picture that comes later than its last one it is shown so many
   * seconds further on (game/between.ts), or it goes by fits and starts beside the vehicle. */
  on = 0;
  private rests = 0;
  private readonly tall = new Swing(GIVES.tall);
  private readonly apart = new Swing(GIVES.apart);
  private readonly ahead = new Swing(GIVES.lean);
  private readonly aside = new Swing(GIVES.lean);
  private readonly puff = new Swing(GIVES.puff);
  /** How fast it went before, ahead and up. */
  private u = 0;
  private w = 0;
  private readonly to: Mat4 = identity();

  /** One more is on it. */
  lands(): void {
    this.puff.v = Math.min(GIVES.puff.most, this.puff.v + GIVES.puff.each);
  }

  /** It was struck from there, more or less hard (0 to 1). */
  struck(v: Vehicle, x: number, y: number, much: number): void {
    const far = Math.hypot(v.x - x, v.y - y) || 1;
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const [dx, dy] = [(v.x - x) / far, (v.y - y) / far];
    const push = GIVES.lean.struck * much;
    this.ahead.v = clamp(this.ahead.v + (dx * c + dy * s) * push, GIVES.lean.struck);
    this.aside.v = clamp(this.aside.v + (dy * c - dx * s) * push, GIVES.lean.struck);
    this.apart.v = Math.min(GIVES.apart.most, this.apart.v + GIVES.apart.struck * much);
    if (this.rests > 0) return;
    this.flash = 1;
    this.rests = FLASH.rests;
  }

  step(v: Vehicle, dt: number): void {
    const { tall, lean } = GIVES;
    // it stays behind when the vehicle pulls away, and leans out of a bend
    const push = (v.ahead - this.u) / dt;
    this.u = v.ahead;
    this.ahead.step(clamp(-push * lean.push, lean.most), dt);
    this.aside.step(clamp(-v.spin * v.ahead * lean.side, lean.most), dt);
    // thrown up it is late, and it is not done coming down when the vehicle is
    this.tall.v -= clamp(v.vz - this.w, 260) * tall.heavy;
    this.w = v.vz;
    this.tall.step(v.flying ? tall.air : 0, dt);
    if (this.tall.x < -tall.least) {
      this.tall.x = -tall.least;
      this.tall.v = Math.abs(this.tall.v) * 0.3;
    }
    this.apart.step(0, dt);
    this.puff.step(0, dt);
    this.rests -= dt;
    this.flash = Math.max(0, this.flash - dt / FLASH.lasts);
  }

  /** How much taller than it is, and how much wider. */
  private get up(): number {
    return this.tall.after(this.on) + this.apart.after(this.on) * 0.8;
  }

  private get out(): number {
    const x = this.tall.after(this.on);
    return this.apart.after(this.on) + (x < 0 ? -0.5 * x : 0.35 * x);
  }

  /** Where something goes, seen from the vehicle, that stands on it so high up. */
  carries(v: Vehicle, z: number): readonly [x: number, y: number, z: number] {
    const { on } = this;
    return [this.ahead.after(on) * z, this.aside.after(on) * z, Math.max(0, z - foot(v)) * this.up];
  }

  draw(to: Swarm, v: Vehicle, c: Piled): void {
    v.frames(0, 1, this.to);
    this.puts(to, c, this.to, v.a, v.pitch + v.dips, foot(v));
  }

  /** Any cubes, moved as this is, where `m` puts them: each turned and tipped so, those higher than
   * `foot` going up as it comes apart. */
  puts(cubes: Swarm, c: Piled, m: Mat4, turn: number, tip: number, foot: number): void {
    const { n, at, hides, was, age, dye, trims } = c;
    if (!n) return;
    const { up, out, flash, shine, on } = this;
    const wide = 1 + this.puff.after(on);
    const [lx, ly] = [this.ahead.after(on), this.aside.after(on)];
    const open = up > GAPS || out > GAPS;
    const lit = dye ? DYED : LIT;
    const level = (LIT.length - 0.01) / Math.max(c.top, 1);
    const [m0, m1, m2, m4, m5, m6] = [m[0]!, m[1]!, m[2]!, m[4]!, m[5]!, m[6]!];
    const [m8, m9, m10, m12, m13, m14] = [m[8]!, m[9]!, m[10]!, m[12]!, m[13]!, m[14]!];
    for (let k = 0; k < n; k++) {
      const since = age ? age[k]! + on : SNAPPED;
      if (hides && !open && since >= SNAPPED && n >= hides[k]!) continue;
      const o = k * 3;
      const own = c.own[k]!;
      // each goes its own way, some further than others
      const loose = 0.45 + (own & 63) * 0.0175;
      const far = wide * (1 + (out > 0 ? out * loose : out));
      let z = at[o + 2]!;
      let x = at[o]! * far + lx * z;
      let y = at[o + 1]! * far + ly * z;
      if (z > foot) z += (z - foot) * (up > 0 ? up * loose : up);
      let size = sizeOf(own) * wide;
      let spin = (own - 128) * (0.0016 + (out > 0 ? out * 0.02 : 0));
      const m = since >= SNAPS.takes ? tinted(dye, c.m[k]!, trims?.[k]) : c.m[k]!;
      let paint = lit[(at[o + 2]! * level) | 0]![m * 4 + (own & 3)]!;
      let shines = 0;
      if (since < SNAPS.takes) {
        const q = since / SNAPS.takes;
        const f = 1 - q * q;
        x += was![o]! * f;
        y += was![o + 1]! * f;
        z += was![o + 2]! * f;
        spin += f * 3;
      } else if (since < SNAPPED) {
        const left = 1 - (since - SNAPS.takes) / SNAPS.lands;
        size *= 1 + SNAPS.size * left;
        shines = (SNAPS.glow * 255 * left) | 0;
      }
      if (flash || shine) {
        paint = Swarm.whiter(paint, Math.max(flash * 0.85, shine * 0.5));
        shines = Math.max(shines, (flash * 48) | 0, (shine * 90) | 0);
      }
      cubes.put(
        m0 * x + m4 * y + m8 * z + m12,
        m1 * x + m5 * y + m9 * z + m13,
        m2 * x + m6 * y + m10 * z + m14,
        size,
        turn + spin,
        tip,
        0,
        Swarm.lit(paint, shines),
      );
    }
  }
}

/** What is lower than this stays where it is as the rest comes apart. */
const foot = ({ spec: { hull } }: Vehicle): number => (hull.low + hull.high) / 2;
