import { sq } from '../engine/exact';
import { chain, rotation, translation, type Mat4 } from '../engine/math';
import { GIANT, RED, TOWER } from '../models/hoodoo';
import type { Home } from '../world/pitch';
import type { Solid } from '../world/solid';

/** How one falls that is as high as `high`: it begins that fast, in radians a second, whoever or
 * whatever knocked it over, and the further it leans the faster it gets; what is higher takes longer.
 * `down`: how far it leans as it lies on the ground; `over`: if it went against another one, how far
 * as it goes to pieces over the foot of that. */
export const FALLS = { high: 252, fast: 1.3, pull: 2.4, down: 1.42, over: 1.16 } as const;
/** One strikes whatever others are that near, in its own height. */
const REACH = 0.93;

/** Another one that it strikes if it falls that way: how far off that is, how far over it leans by
 * then, and how many seconds that takes. */
export interface Reach {
  readonly w: Tower;
  readonly a: number;
  readonly far: number;
  readonly lean: number;
  readonly takes: number;
}

/** Which way one of them goes, against which other one, or onto whose dome, or -1. */
export interface Way {
  readonly a: number;
  readonly next: Reach | null;
  readonly to: number;
}

/** One that will be knocked over by the one before it: which way it goes, when, and when it is down. */
export interface Next {
  readonly w: Tower;
  readonly a: number;
  readonly at: number;
  readonly down: number;
}

/** One that somebody knocked over, and all those that fall after it. */
export interface Row {
  /** Who did, in the order of the game's vehicles, or -1. */
  readonly whose: number;
  /** How many there were so far, and the last of them. */
  n: number;
  last: Tower;
  /** Those that go next if nobody does anything about it, and on whose dome the last of them comes
   * down, or -1. */
  goes: readonly Next[];
  to: number;
}

/** In how many seconds one leans over that far. */
function takes(fast: number, pull: number, to: number): number {
  const dt = 1 / 120;
  let [lean, turn, t] = [0, fast, 0];
  while (lean < to) {
    turn += pull * Math.sin(lean) * dt;
    lean += turn * dt;
    t += dt;
  }
  return t;
}

/** One of the towers of rock in the canyon. */
export class Tower {
  readonly x: number;
  readonly y: number;
  readonly m: Mat4;
  readonly name: string;
  /** How high it is, and how far the edge of its foot is from its middle. */
  readonly high: number;
  readonly half: number;
  /** How fast it begins to fall and how hard it is pulled over, and how many seconds that takes: down
   * to the ground, or over another one. */
  readonly fast: number;
  readonly pull: number;
  readonly down: number;
  readonly over: number;
  /** What it can strike: others, and domes. */
  readonly near: Reach[] = [];
  readonly domes: (Way & { readonly far: number })[] = [];
  /** What it does, and for how many seconds. */
  does: 'stands' | 'falls' | 'gone' | 'rises' = 'stands';
  t = 0;
  /** As it falls: which way, how far over it leans and how fast that goes on, what it will strike,
   * when it is down, and what row it belongs to. */
  a = 0;
  lean = 0;
  turn = 0;
  next: Reach | null = null;
  to = -1;
  ends = 0;
  row: Row | null = null;
  /** It as it stands there. */
  s: Solid | null;

  constructor(s: Solid) {
    this.s = s;
    [this.x, this.y, this.name] = [s.x, s.y, s.model.name];
    this.m = s.m.slice();
    const { high, r } = this.name === 'hoodoo-giant' ? GIANT : TOWER;
    this.high = high * RED.hoodoo;
    this.half = r * RED.hoodoo * 0.92;
    const more = FALLS.high / this.high;
    [this.fast, this.pull] = [FALLS.fast * Math.sqrt(more), FALLS.pull * more];
    this.down = takes(this.fast, this.pull, FALLS.down);
    this.over = takes(this.fast, this.pull, FALLS.over);
  }

  /** What there is about it. */
  knows(all: readonly Tower[], homes: readonly Home[]): void {
    const { x, y, high, half, near, domes } = this;
    const reach = high * REACH;
    for (const w of all) {
      const far = Math.hypot(w.x - x, w.y - y);
      const gap = Math.max(0, far - half - w.half * 0.8);
      if (w === this || gap > reach) continue;
      const lean = Math.atan2(gap, Math.sqrt(sq(high) - sq(gap)));
      const a = Math.atan2(w.y - y, w.x - x);
      near.push({ w, a, far, lean, takes: takes(this.fast, this.pull, lean) });
    }
    for (const [to, h] of homes.entries()) {
      const far = Math.hypot(h.x - x, h.y - y);
      if (far < half + high + 20)
        domes.push({ a: Math.atan2(h.y - y, h.x - x), next: null, to, far });
    }
  }

  /** How far on from its foot a place is if it falls that way, and how far off to the left of that. */
  sees(a: number, x: number, y: number): readonly [on: number, off: number] {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const [dx, dy] = [x - this.x, y - this.y];
    return [dx * c + dy * s, dy * c - dx * s];
  }

  /** How it stands as it leans over: it turns over the edge of its foot. */
  leaning(): Mat4 {
    const { x, y, a, half, lean, m } = this;
    const [px, py] = [x + Math.cos(a) * half, y + Math.sin(a) * half];
    return chain(
      translation(px, py, 0),
      rotation(2, a),
      rotation(1, lean),
      rotation(2, -a),
      translation(-px, -py, 0),
      m,
    );
  }
}
