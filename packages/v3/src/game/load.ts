import { cube, sq } from '../engine/exact';
import { apply, identity, type Mat4 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { dice } from '../models/kit';
import { Rig, type RigPart, type Stock } from './rig';
import { EDGE, sizeOf } from './scrap';
import type { Spec } from './specs';
import type { Vehicle } from './vehicle';

/** So many cubes have a seat on a vehicle: a hill on wheels. It can carry more, up to `MOST`, but those
 * are inside of the hill, where nobody sees them. */
export const FULL = 1500;
export const MOST = 6000;
/** As many of the outermost seats those come and go by. */
const DOORS = 300;
/** The cells about a vehicle there is room in, to both sides of its middle and up from the ground. */
const ROOM = { x: 26, y: 20, z: 32 } as const;
const [NX, NY, NZ] = [ROOM.x * 2, ROOM.y * 2, ROOM.z];
/** How far away a cell is to the pile that way: it grows up more than to its sides, more to the back
 * than over the nose, where one looks; and how uneven it gets. */
const FAR = { up: 1, side: 1.5, back: 1.3, front: 2.3, down: 1.9, rough: 0.55 } as const;
/** It begins as a heap on the roof, so far behind the vehicle's middle, and comes down over the
 * rest by and by: what a block further away from there costs, and one nearer to the nose. */
const HEAPS = { back: 7, away: 0.085, nose: 0.11 } as const;
/** So much of its length stays free at the front, up to as high as its hull. */
const NOSE = 11;
/** And so much at the back: whoever drives sees it from there all round, so nothing sits in the way
 * between that and the eye, which looks down at it so steeply (blocks up for each block back). */
const TAIL = { long: 10, steep: 0.86 } as const;
/** So much of a cell is the vehicle's own, and there is no room for a cube in it. */
const TAKEN = 0.34 * cube(EDGE);
/** Seconds a cube takes from where it was to where it stays. */
const SNAPS = 0.17;
/** As it snaps on it is so much bigger, and lights up so much. */
const POPS = { size: 0.55, glow: 0.45 } as const;
/** The whole pile gives a little with each: how hard it is pushed out by one and by all of them at once,
 * and how it swings back. */
const PUFFS = { each: 0.16, most: 1.3, pulls: 420, slows: 17 } as const;
/** Where one has no home to bring them to, such a part of those that are loose yet holds with each
 * second one has them. */
const HOLDS = 0.045;
/** And such a part of those is as loose as at the start once one has let go of all of them. */
const LETS = 0.5;

/** What one has let go of, and has not got back yet (throws.ts): it is still theirs, only elsewhere. */
export interface Away {
  /** How many there are of it. */
  n: number;
  /** What each is made of, and a number of its own. */
  readonly m: Uint8Array;
  readonly own: Uint8Array;
  /** Where the middle of it is, and how far it reaches from there. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
  /** Where in the world one of them is. */
  at(k: number): [number, number, number];
}

/** What stands on top of it all: the dog and the gun, lifted by what is under them. */
interface Rider {
  readonly part: string;
  /** How far it is up for each number of cubes. */
  readonly up: Float32Array;
}

/** Where the cubes go on a make of vehicle, one after another. */
interface Seats {
  readonly at: Float32Array;
  /** From how many cubes on nothing is to be seen of each. */
  readonly hides: Float32Array;
  readonly riders: readonly Rider[];
  /** How far the pile reaches from the vehicle's middle, forward and back, to its sides, and up,
   * for each number of them. */
  readonly front: Float32Array;
  readonly back: Float32Array;
  readonly side: Float32Array;
  readonly high: Float32Array;
  /** How far up that lifts what is bolted on over its nose. */
  readonly over: Float32Array;
}

const known = new WeakMap<Spec, Seats>();

/** The cells all about one, and how far off each is. */
const ABOUT = [-1, 0, 1].flatMap((dx) =>
  [-1, 0, 1].flatMap((dy) =>
    [-1, 0, 1].flatMap((dz) => {
      const far = Math.sqrt(
        sq(dx * (dx > 0 ? FAR.front : FAR.back)) +
          sq(dy * FAR.side) +
          sq(dz * (dz > 0 ? FAR.up : FAR.down)),
      );
      return far ? [{ dx, dy, dz, far }] : [];
    }),
  ),
);

/** Cells in the order of what they cost, the cheapest first; one may get cheaper while it waits. */
class Nearest {
  private readonly heap: { c: number; at: number }[] = [];

  constructor(private readonly cost: Float32Array) {}

  push(c: number): void {
    const { heap } = this;
    const e = { c, at: this.cost[c]! };
    let i = heap.push(e) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (heap[up]!.at <= e.at) break;
      heap[i] = heap[up]!;
      i = up;
    }
    heap[i] = e;
  }

  /** The next one, or -1. */
  pop(): number {
    const { heap, cost } = this;
    for (;;) {
      const first = heap[0];
      if (!first) return -1;
      const e = heap.pop()!;
      if (heap.length) {
        let i = 0;
        for (;;) {
          let k = i * 2 + 1;
          if (k >= heap.length) break;
          if (k + 1 < heap.length && heap[k + 1]!.at < heap[k]!.at) k++;
          if (heap[k]!.at >= e.at) break;
          heap[i] = heap[k]!;
          i = k;
        }
        heap[i] = e;
      }
      // it was there before, at a higher cost, or is taken by now
      if (first.at === cost[first.c]) return first.c;
    }
  }
}

/** The parts that ride on what is stacked up. */
function riding(rig: Rig, spec: Spec): RigPart[] {
  if (spec.kind === 'mech') return [];
  const names = ['dog', 'gun', 'turret'];
  return rig.parts.filter(
    (p) => !p.off && names.includes(p.part.name) && !(p.on && names.includes(p.on.part.name)),
  );
}

/**
 * Cell by cell, the one that is nearest to the vehicle first: so whatever number of cubes there are,
 * they hang together, and the vehicle under them stays as big as it is.
 */
export function seatsOf(stock: Stock, spec: Spec): Seats {
  // a coat of paint makes no difference to it
  const was = known.get(spec);
  if (was) return was;
  const rig = new Rig(stock);
  rig.bare();
  rig.place(identity(), {}, {});
  const on = riding(rig, spec);
  const rides = (p: RigPart | null): boolean => p !== null && (on.includes(p) || rides(p.on));

  const index = (i: number, j: number, k: number): number => (k * NY + j) * NX + i;
  const filled = new Uint8Array(NX * NY * NZ);
  const cellOf = (x: number, y: number, z: number): number => {
    const [i, j, k] = [
      Math.floor(x / EDGE) + ROOM.x,
      Math.floor(y / EDGE) + ROOM.y,
      Math.floor(z / EDGE),
    ];
    return i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ ? -1 : index(i, j, k);
  };
  for (const p of rig.parts) {
    if (p.off || rides(p)) continue;
    const { cells } = p.vol;
    for (let i = 0; i < cells.length; i++) {
      if (!cells[i]) continue;
      const c = cellOf(...p.place(i));
      if (c >= 0) filled[c] = Math.min(255, filled[c]! + 1);
    }
  }

  // whoever drives looks at its tail: however much there is on it, that is to be seen. So high up
  // from there on, by how far back, there is nothing
  const free = new Float32Array(NX);
  if (spec.kind !== 'mech')
    for (const [c, n] of filled.entries()) {
      const [i, k] = [c % NX, Math.floor(c / NX / NY)];
      if (!n || (i + 0.5 - ROOM.x) * EDGE > TAIL.long - spec.hull.long) continue;
      for (let on = 0; on <= i; on++)
        free[i - on] = Math.max(free[i - on]!, k + 2 + on * TAIL.steep);
    }

  // wheels and tracks go on turning, and nothing drags along the ground
  const shut = (i: number, j: number, k: number): boolean => {
    if (k < 2 || k < free[i]!) return true;
    const [x, y, z] = [(i + 0.5 - ROOM.x) * EDGE, (j + 0.5 - ROOM.y) * EDGE, k * EDGE];
    // however much there is on it, its nose looks out: one sees who it is, and which way it goes
    if (spec.kind !== 'mech' && x > spec.hull.long - NOSE && z < spec.hull.high) return true;
    if (spec.kind === 'mech') return z < 34 && Math.abs(x) < 22;
    if (spec.kind === 'tank') return z < 13;
    if (spec.kind === 'hover') return z < 7;
    return spec.feet.some(
      (f) =>
        Math.abs(x - f.x) < spec.wheel + 4 && Math.abs(y) > Math.abs(f.y) - 5 && z < spec.wheel * 2,
    );
  };

  // from cell to cell, all about each: so it gets round, and not a diamond
  const cost = new Float32Array(filled.length).fill(Infinity);
  const next = new Nearest(cost);
  const beside = (i: number, j: number, k: number, much: number): void => {
    for (const { dx, dy, dz, far } of ABOUT) {
      const [a, b, d] = [i + dx, j + dy, k + dz];
      if (a < 1 || b < 1 || d < 1 || a >= NX - 1 || b >= NY - 1 || d >= NZ - 1) continue;
      const c = index(a, b, d);
      const to = much + far + dice(a, b, d) * FAR.rough;
      if (filled[c]! >= TAKEN || to >= cost[c]! || shut(a, b, d)) continue;
      cost[c] = to;
      next.push(c);
    }
  };
  for (let k = 0; k < NZ; k++)
    for (let j = 0; j < NY; j++)
      for (let i = 0; i < NX; i++) {
        if (filled[index(i, j, k)]! < TAKEN) continue;
        const [x, y] = [(i + 0.5 - ROOM.x) * EDGE + HEAPS.back, (j + 0.5 - ROOM.y) * EDGE];
        beside(i, j, k, Math.hypot(x, y) * HEAPS.away + Math.max(0, x) * HEAPS.nose);
      }

  const at = new Float32Array(FULL * 3);
  const seat = new Int32Array(filled.length).fill(-1);
  for (let n = 0; n < FULL; n++) {
    const c = next.pop();
    if (c < 0) break;
    const [i, j, k] = [c % NX, Math.floor(c / NX) % NY, Math.floor(c / NX / NY)];
    at.set([(i + 0.5 - ROOM.x) * EDGE, (j + 0.5 - ROOM.y) * EDGE, (k + 0.5) * EDGE], n * 3);
    seat[c] = n;
    beside(i, j, k, cost[c]!);
    cost[c] = -1;
  }
  // from how many of them on there is something on every side of one
  const hides = new Float32Array(FULL);
  for (const [c, n] of seat.entries()) {
    if (n < 0) continue;
    for (const d of [1, -1, NX, -NX, NX * NY, -NX * NY]) {
      if (filled[c + d]! >= TAKEN) continue;
      const by = seat[c + d]!;
      hides[n] = Math.max(hides[n]!, by < 0 ? Infinity : by + 1);
    }
  }

  const reaches = (f: (x: number, y: number, z: number) => number, least: number): Float32Array => {
    const l = new Float32Array(FULL + 1);
    l[0] = least;
    for (let n = 0; n < FULL; n++)
      l[n + 1] = Math.max(l[n]!, f(at[n * 3]!, at[n * 3 + 1]!, at[n * 3 + 2]!) + EDGE / 2);
    return l;
  };
  const { hull } = spec;
  const seats: Seats = {
    at,
    hides,
    riders: on.map((p) => lifted(p, at)),
    front: reaches((x) => x, hull.long),
    back: reaches((x) => -x, hull.long),
    side: reaches((_x, y) => Math.abs(y), hull.wide),
    high: reaches((_x, _y, z) => z, hull.high),
    over: nosed(rig, spec, at),
  };
  known.set(spec, seats);
  return seats;
}

/** The same for a weapon over the nose, whose foot is as wide as a hand is long. */
function nosed(rig: Rig, { core, nose }: Spec, at: Float32Array): Float32Array {
  const [x, y, z] = apply(rig.part(core.part).m, [...nose]);
  const up = new Float32Array(FULL + 1);
  for (let n = 0; n < FULL; n++) {
    const on = Math.abs(at[n * 3]! - x) < 9 && Math.abs(at[n * 3 + 1]! - y) < 9;
    up[n + 1] = Math.max(up[n]!, on ? at[n * 3 + 2]! + EDGE / 2 - z : 0);
  }
  return up;
}

/** How far up one that rides on it is, by how many cubes there are under its foot. */
function lifted(p: RigPart, at: Float32Array): Rider {
  const { cells } = p.vol;
  let base = Infinity;
  for (let i = 0; i < cells.length; i++) if (cells[i]) base = Math.min(base, p.place(i)[2]);
  base -= 0.5;
  const foot = new Set<number>();
  const key = (x: number, y: number): number =>
    (Math.floor(y / EDGE) + 64) * 128 + Math.floor(x / EDGE) + 64;
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i]) continue;
    const [x, y, z] = p.place(i);
    if (z < base + EDGE) foot.add(key(x, y));
  }
  const up = new Float32Array(FULL + 1);
  for (let n = 0; n < FULL; n++) {
    const [x, y, z] = [at[n * 3]!, at[n * 3 + 1]!, at[n * 3 + 2]!];
    up[n + 1] = Math.max(up[n]!, foot.has(key(x, y)) ? z + EDGE / 2 - base : 0);
  }
  return { part: p.part.name, up };
}

/**
 * What a vehicle carries: cubes that cling to it all over, on its roof, its sides and its back. They
 * sit in seats that are filled one after another, so whatever is knocked off, the rest closes up.
 */
export class Load {
  /** How many are its vehicle's: those on it, and after them those of `out`. */
  n = 0;
  /** What it has let go of, as long as that is out there. */
  out: Away | null = null;
  /** How many of them hold by now: the longer one has them, the less of them a blow takes. */
  private holds = 0;
  private readonly m = new Uint8Array(MOST);
  private readonly own = new Uint8Array(MOST);
  /** Where each was, beside its seat, when it got it, and how many seconds ago that is: to look at. */
  private readonly was = new Float32Array(FULL * 3);
  private readonly age = new Float32Array(FULL);
  private readonly seats: Seats;
  /** How far the pile leans and how fast that goes: it is loose stuff, and comes after. */
  private readonly lean = { x: 0, y: 0, vx: 0, vy: 0, u: 0, w: 0 };
  /** How much wider than it is the pile looks, and how fast that goes: each one that lands is felt. */
  private readonly puffs = { x: 0, v: 0 };
  private readonly at: Mat4 = identity();

  constructor({ stock, spec }: Pick<Vehicle, 'stock' | 'spec'>) {
    this.seats = seatsOf(stock, spec);
  }

  get full(): boolean {
    return this.n >= MOST;
  }

  get room(): number {
    return MOST - this.n;
  }

  /** How many are on it now. */
  get on(): number {
    return this.n - (this.out?.n ?? 0);
  }

  /** What part of them a blow can still have. */
  get loose(): number {
    return this.n ? 1 - Math.min(1, this.holds / this.n) : 1;
  }

  /** It goes on for one that was blown up: what is left on that one is on this one. */
  follows(v: Vehicle, was: Load): void {
    const { x, y, z } = v;
    for (let k = 0; k < was.n; k++) {
      const { m, own } = was.is(k);
      this.takes(v, m, own, x, y, z + 60);
    }
    this.holds = this.n;
  }

  /** So many seconds on, more of them hold. */
  sets(dt: number): void {
    const held = Math.min(this.n, this.holds);
    this.holds = held + (this.n - held) * HOLDS * dt;
  }

  /** How many have a seat. */
  private get sits(): number {
    return Math.min(this.on, FULL);
  }

  /** How far up it lifts what is bolted on over the vehicle's nose. */
  get over(): number {
    return this.seats.over[this.sits]!;
  }

  /** How high it is piled up about a place over the vehicle; 0 where it is not. */
  high(x: number, y: number): number {
    const { at } = this.seats;
    let most = 0;
    for (let o = (this.sits - 1) * 3; o >= 0; o -= 3)
      if (Math.abs(at[o]! - x) < 7 && Math.abs(at[o + 1]! - y) < 7 && at[o + 2]! > most)
        most = at[o + 2]!;
    return most && most + EDGE / 2;
  }

  /** How far it reaches beyond the vehicle, about. */
  get reach(): number {
    const { sits } = this;
    const { side, back } = this.seats;
    return Math.max(side[sits]! - side[0]!, back[sits]! - back[0]!);
  }

  /** How far it reaches from the vehicle's middle, to its front and back, its sides and up. */
  get box(): readonly [front: number, back: number, side: number, high: number] {
    const { sits, seats } = this;
    return [seats.front[sits]!, seats.back[sits]!, seats.side[sits]!, seats.high[sits]!];
  }

  /** One more, that comes from there. */
  takes(v: Vehicle, m: number, own: number, x: number, y: number, z: number): void {
    if (this.full) return;
    const k = this.on;
    this.n++;
    this.m[k] = m;
    this.own[k] = own;
    if (k >= FULL) return;
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const [dx, dy] = [x - v.x, y - v.y];
    const { at } = this.seats;
    this.was[k * 3] = dx * c + dy * s - at[k * 3]!;
    this.was[k * 3 + 1] = dy * c - dx * s - at[k * 3 + 1]!;
    this.was[k * 3 + 2] = z - v.z - at[k * 3 + 2]!;
    this.age[k] = 0;
    this.puffs.v = Math.min(PUFFS.most, this.puffs.v + PUFFS.each);
  }

  /** Where in the world the seat of one of them is, or where one that has none comes out. */
  place(v: Vehicle, k: number): [number, number, number] {
    const { on, out } = this;
    if (out && k >= on) return out.at(k - on);
    const { at } = this.seats;
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const o = (k < FULL ? k : FULL - 1 - (k % DOORS)) * 3;
    const [x, y] = [at[o]!, at[o + 1]!];
    return [v.x + c * x - s * y, v.y + s * x + c * y, v.z + at[o + 2]!];
  }

  /** One on the outside of the pile, about where something has hold of it: of a few, whichever, it is
   * the one that is nearest to that place. */
  loosest(v: Vehicle, x: number, y: number, z: number, roll: () => number): number {
    // whatever strikes its magnet has that let go of what is furthest off
    if (this.out) return this.n - 1;
    const { at } = this.seats;
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const [dx, dy, dz] = [x - v.x, y - v.y, z - v.z];
    const [u, w] = [dx * c + dy * s, dy * c - dx * s];
    const { sits } = this;
    let best = sits - 1;
    let least = Infinity;
    for (let q = 0; q < 6; q++) {
      // the seats that were filled last are the outermost
      const k = sits - 1 - Math.floor(sq(roll()) * 0.6 * sits);
      const far = sq(at[k * 3]! - u) + sq(at[k * 3 + 1]! - w) + sq(at[k * 3 + 2]! - dz);
      if (far < least) [best, least] = [k, far];
    }
    return best;
  }

  /** What one of them is. */
  private is(k: number): { m: number; own: number } {
    const { on, out } = this;
    if (out && k >= on) return { m: out.m[k - on]!, own: out.own[k - on]! };
    return { m: this.m[k]!, own: this.own[k]! };
  }

  /** All that is on it goes with that, and is still this one's: but it holds no longer as it did. */
  lets(to: Away): void {
    to.n = this.on;
    to.m.set(this.m.subarray(0, to.n));
    to.own.set(this.own.subarray(0, to.n));
    this.out = to;
    this.holds *= LETS;
  }

  /** And is back on it: each of them comes from where it is. */
  lands(v: Vehicle): void {
    const { out } = this;
    if (!out) return;
    this.out = null;
    this.n -= out.n;
    for (let k = 0; k < out.n; k++) this.takes(v, out.m[k]!, out.own[k]!, ...out.at(k));
  }

  /** One of them is off: the last one takes its seat. Gives back what it was. */
  loses(k: number): { m: number; own: number } {
    const gone = this.is(k);
    const { on, out } = this;
    this.n--;
    if (out && k >= on) {
      const i = --out.n;
      out.m[k - on] = out.m[i]!;
      out.own[k - on] = out.own[i]!;
      if (!i) this.out = null;
      return gone;
    }
    const last = on - 1;
    if (k === last) return gone;
    const { at } = this.seats;
    this.m[k] = this.m[last]!;
    this.own[k] = this.own[last]!;
    // what was under it is seen now
    if (last >= FULL) return gone;
    for (let i = 0; i < 3; i++) this.was[k * 3 + i] = at[last * 3 + i]! - at[k * 3 + i]!;
    this.age[k] = 0;
    return gone;
  }

  /** How far from its place a rider is, by its part's name. */
  *lifts(): Generator<readonly [part: string, up: number]> {
    for (const { part, up } of this.seats.riders) yield [part, up[this.sits]!];
  }

  /** So many seconds on, for the picture: what comes settles, what is piled up sways. */
  step(v: Vehicle, dt: number): void {
    for (let k = 0; k < this.sits; k++) if (this.age[k]! < SNAPS) this.age[k]! += dt;
    const { lean } = this;
    // it stays behind when the vehicle pulls away, and leans out of a bend
    const push = (v.ahead - lean.u) / dt;
    const side = v.spin * v.ahead;
    lean.u = v.ahead;
    const most = (n: number, by: number): number => Math.max(-by, Math.min(by, n));
    const to = { x: most(-push * 0.0004, 0.3), y: most(-side * 0.00032, 0.34) };
    lean.vx += ((to.x - lean.x) * 190 - lean.vx * 9) * dt;
    lean.vy += ((to.y - lean.y) * 190 - lean.vy * 9) * dt;
    const { puffs } = this;
    puffs.v -= (puffs.x * PUFFS.pulls + puffs.v * PUFFS.slows) * dt;
    puffs.x += puffs.v * dt;
    lean.x += lean.vx * dt;
    lean.y += lean.vy * dt;
  }

  draw(r: Renderer, v: Vehicle): void {
    const { sits: n, seats, was, age, lean, at: to } = this;
    if (!n) return;
    const wide = 1 + this.puffs.x;
    v.frames(0, 1, to);
    const { at, hides } = seats;
    for (let k = 0; k < n; k++) {
      const left = 1 - age[k]! / SNAPS;
      if (left <= 0 && n >= hides[k]!) continue;
      const o = k * 3;
      let x = at[o]! * wide;
      let y = at[o + 1]! * wide;
      let z = at[o + 2]! * wide;
      // the higher it is the more it leans over
      const up = sq(z / 30);
      x += lean.x * up * 14;
      y += lean.y * up * 14;
      const own = this.own[k]!;
      let turn = (own - 128) * 0.0016;
      if (left > 0) {
        const f = left * left;
        x += was[o]! * f;
        y += was[o + 1]! * f;
        z += was[o + 2]! * f;
        turn += f * 3;
      }
      r.cubes.add(
        to[0]! * x + to[4]! * y + to[8]! * z + to[12]!,
        to[1]! * x + to[5]! * y + to[9]! * z + to[13]!,
        to[2]! * x + to[6]! * y + to[10]! * z + to[14]!,
        sizeOf(own) * wide * (left > 0 ? 1 + POPS.size * left : 1),
        v.a + turn,
        v.pitch + v.dips,
        this.m[k]!,
        left > 0 ? POPS.glow * left : 0,
        own & 3,
      );
    }
  }
}
