import { sq } from '../engine/exact';
import { identity } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { Heap, SNAPPED } from './heap';
import type { RigPart } from './rig';
import { EDGE, FULL, seatsOf, type Seats } from './seats';
import { patterned, TRIMS, type Dye } from './sides';
import type { Spec } from './specs';
import type { Vehicle } from './vehicle';

export { FULL };
/** So many it can carry: more than there are seats, but those that have none are inside of the hill,
 * where nobody sees them; and more than anybody ever has, or two of them end with as many. */
export const MOST = 9000;
/** As many of the outermost seats those come and go by. */
const DOORS = 300;
/** Where one has no home to bring them to, such a part of those that are loose yet holds with each
 * second one has them. */
const HOLDS = 0.045;
/** Such a part of those holds yet once one has let go of all of them. Less of it: a throw costs more, and
 * more changes hands. Each for themselves, half of it had whoever throws end up a place further back,
 * and nine tenths had a good driver win six in ten. */
const LETS = 0.75;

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

/** Where cubes sit on each make, whatever coat of paint it has: once for all of them. */
const known = new WeakMap<Spec, Seats>();
/** And which of the seats are of the trim of either side. */
const trims = new WeakMap<Seats, readonly Uint8Array[]>();

function trimsOf(seats: Seats): readonly Uint8Array[] {
  let all = trims.get(seats);
  if (!all) trims.set(seats, (all = TRIMS.map((is) => patterned(seats.at, is))));
  return all;
}

/** Somebody has worked that out already (work/jobs.ts). */
export function knows(spec: Spec, seats: Seats): void {
  known.set(spec, seats);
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
  /** So many of them lie under its wheels for the picture (fx/roads.ts). */
  lent = 0;
  /** How many of them hold by now: the longer one has them, the less of them a blow takes. */
  private holds = 0;
  private readonly m = new Uint8Array(MOST);
  private readonly own = new Uint8Array(MOST);
  /** Where each was, beside its seat, when it got it, and how many seconds ago that is: to look at. */
  private readonly was = new Float32Array(FULL * 3);
  private readonly age = new Float32Array(FULL);
  private readonly seats: Seats;
  private readonly trims: Uint8Array;
  /** How it moves, and what it looks like. */
  readonly heap = new Heap();
  private readonly to = identity();
  /** Which way its vehicle looks, and how much of that is along and across; where the one is that was
   * asked for last, and what the last one was that went. A thousand of them come off in one step: a list
   * for each of them, and all of that worked out anew, held up the picture they came off in. */
  private readonly facing = { a: NaN, c: 1, s: 0 };
  private readonly spot: [number, number, number] = [0, 0, 0];
  private readonly gone = { m: 0, own: 0 };

  constructor({ stock, spec, team }: Pick<Vehicle, 'stock' | 'spec' | 'team'>) {
    const seats = known.get(spec) ?? seatsOf(stock.vehicle, spec);
    knows(spec, seats);
    this.seats = seats;
    this.trims = trimsOf(seats)[team % TRIMS.length]!;
  }

  get full(): boolean {
    return this.n >= MOST;
  }

  get room(): number {
    return MOST - this.n;
  }

  /** How many are on it now. */
  get on(): number {
    const { out } = this;
    return out ? this.n - out.n : this.n;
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

  /** How many of them are to be seen in theirs. */
  private get seen(): number {
    return Math.max(0, this.sits - this.lent);
  }

  /** How far up it lifts what is bolted on over the vehicle's nose. */
  get over(): number {
    return this.seats.over[this.sits]!;
  }

  /** How high it is piled up about a place over the vehicle, as one sees it; 0 where it is not. */
  high(x: number, y: number): number {
    const { at } = this.seats;
    let most = 0;
    for (let o = (this.seen - 1) * 3; o >= 0; o -= 3)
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

  private faces({ a }: Vehicle): { readonly c: number; readonly s: number } {
    const { facing } = this;
    if (facing.a !== a) [facing.a, facing.c, facing.s] = [a, Math.cos(a), Math.sin(a)];
    return facing;
  }

  /** One more, that comes from there. */
  takes(v: Vehicle, m: number, own: number, x: number, y: number, z: number): void {
    if (this.full) return;
    const k = this.on;
    this.n++;
    this.m[k] = m;
    this.own[k] = own;
    if (k >= FULL) return;
    const { c, s } = this.faces(v);
    const [dx, dy] = [x - v.x, y - v.y];
    const { at } = this.seats;
    this.was[k * 3] = dx * c + dy * s - at[k * 3]!;
    this.was[k * 3 + 1] = dy * c - dx * s - at[k * 3 + 1]!;
    this.was[k * 3 + 2] = z - v.z - at[k * 3 + 2]!;
    this.age[k] = 0;
    this.heap.lands();
  }

  /** Where in the world the seat of one of them is, or where one that has none comes out. The list
   * given back is used again by the next call. */
  place(v: Vehicle, k: number): readonly [number, number, number] {
    const { on, out, spot } = this;
    if (out && k >= on) return out.at(k - on);
    const { at } = this.seats;
    const { c, s } = this.faces(v);
    const o = (k < FULL ? k : FULL - 1 - (k % DOORS)) * 3;
    const [x, y] = [at[o]!, at[o + 1]!];
    spot[0] = v.x + c * x - s * y;
    spot[1] = v.y + s * x + c * y;
    spot[2] = v.z + at[o + 2]!;
    return spot;
  }

  /** One on the outside of the pile, about where something has hold of it: of a few, whichever, it is
   * the one that is nearest to that place. */
  loosest(v: Vehicle, x: number, y: number, z: number, roll: () => number): number {
    // whatever strikes its magnet has that let go of what is furthest off
    if (this.out) return this.n - 1;
    const { at } = this.seats;
    const { c, s } = this.faces(v);
    const [dx, dy, dz] = [x - v.x, y - v.y, z - v.z];
    const [u, w] = [dx * c + dy * s, dy * c - dx * s];
    const { sits } = this;
    let best = sits - 1;
    let least = Infinity;
    for (let q = 0; q < 6; q++) {
      // the seats that were filled last are the outermost
      const k = sits - 1 - Math.floor(sq(roll()) * 0.6 * sits);
      const [a, b, e] = [at[k * 3]! - u, at[k * 3 + 1]! - w, at[k * 3 + 2]! - dz];
      const far = a * a + b * b + e * e;
      if (far < least) [best, least] = [k, far];
    }
    return best;
  }

  /** What one of them is: the same one tells of the next. */
  private is(k: number): { readonly m: number; readonly own: number } {
    const { on, out, gone } = this;
    const away = out && k >= on ? out : null;
    gone.m = away ? away.m[k - on]! : this.m[k]!;
    gone.own = away ? away.own[k - on]! : this.own[k]!;
    return gone;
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

  /** One of them is off: the last one takes its seat. Gives back what it was, for as long as nobody
   * asks for another. */
  loses(k: number): { readonly m: number; readonly own: number } {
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
    for (let k = 0; k < this.sits; k++) if (this.age[k]! < SNAPPED) this.age[k]! += dt;
    this.heap.step(v, dt);
  }

  /** What stands on top of it all goes along with it, for one picture: `is`, the vehicle as that shows
   * it, has its parts put back after. */
  rides(is: Vehicle): void {
    const { seen, sits, heap } = this;
    for (const { part, base, up } of this.seats.riders) {
      const over = up[seen]!;
      if (!up[sits]) continue;
      const p = is.rig.part(part);
      const [x, y, high] = heap.carries(is, base + over);
      // the rules have it where all of them lift it, those that are lent as well
      const z = high + over - up[sits]!;
      const m = is.frames(0, 1, this.to);
      for (const s of is.rig.parts) {
        let on: RigPart | null = s;
        while (on && on !== p) on = on.on;
        if (!on) continue;
        for (let i = 0; i < 3; i++) s.m[12 + i]! += m[i]! * x + m[4 + i]! * y + m[8 + i]! * z;
      }
    }
  }

  /** `dye`: what they are made of as they are this one's (sides.ts). */
  draw(r: Renderer, v: Vehicle, dye: Dye | null): void {
    const { seen: n, seats, m, own, was, age, trims } = this;
    const { at, hides, high } = seats;
    this.heap.draw(r.cubes, v, { n, at, hides, top: high[n]!, m, own, was, age, dye, trims });
  }
}
