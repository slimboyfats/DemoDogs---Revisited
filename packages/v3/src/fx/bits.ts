import { FLOWN, type Flown } from '../engine/flights';
import { Swarm, TONES } from '../engine/swarm';
import type { Loose } from './cubes';

/** How many parts of a second events are kept in, and how many of those lie ahead at the most. */
const FINE = 60;
const AHEAD = 1024;
/** No one is there for longer, in seconds: what is to happen later than that has no place. */
const LONGEST = 16;
/** Slower than this when it lands it does not hop any more, and lies there. */
const LANDS = 26;
/** What it keeps of its speed when it hops: up, and along; and of its tumbling. */
const HOPS = { up: 0.38, on: 0.6, spin: 0.5 } as const;
/** How far under it the ground has to be gone for it to fall on. */
const GONE = 1.5;
/** Told of one that lies there, in the place of how much the air slows it: under nothing. */
const LIES = -1;
/** How wide one square of the ground is in the list of where shadows fall, and how many there are
 * along each side of that: it begins again beyond them. */
const CELL = 16;
const CELLS = 256;

const { SIZE: N, X, Y, Z, FROM, VX, VY, VZ, FALL, TURN, SPIN, DRAG } = FLOWN;
const { BORN, LIFE, WIDE, SWELLS, BURNT, STREAK, PAINT } = FLOWN;

/**
 * Loose cubes by the ten thousand that cost the page nothing while they fly: it is only told where
 * each set off, how fast and when, and the graphics chip works out from that where it is by now
 * (engine/flights.ts). The page sees to one again when something happens to it: it strikes the ground, a
 * blast throws it, its time is up. When it will strike is worked out as it sets off, so nobody has to
 * look whether it did.
 */
export class Bits implements Flown {
  n = 0;
  /** What time it is for them. The chip has them where they are by then, so a picture between two steps
   * needs no more than another time (game/between.ts). */
  now = 0;
  readonly floats: Float32Array;
  private readonly bytes: Uint32Array;
  /** When each stretch of `FLOWN.page` of them was last changed: by a count, not by the time. */
  readonly changed: Uint32Array;
  changes = 1;
  /** What strikes or ends in each part of a second: the first of them, and to each who is next. */
  private readonly first = new Int32Array(AHEAD).fill(-1);
  private readonly next: Int32Array;
  private readonly before: Int32Array;
  private readonly due: Float64Array;
  private seen = 0;
  /** Those whose shadow is not yet in the list of where shadows fall. */
  private readonly fresh: number[] = [];
  /** Until when there may be the shadow of one in a square of the ground. */
  private readonly dusk = new Float32Array(CELLS * CELLS);
  /** Where the one is that was looked for last and how fast it goes (`finds`), and those whose time
   * has come: a blast sees to thousands, and lists made for each of them have the browser clear up
   * its memory in the middle of a fight. */
  private readonly own = new Float64Array(6);
  private readonly later: number[] = [];

  constructor(
    readonly most: number,
    private readonly floor: (x: number, y: number) => number,
  ) {
    this.floats = new Float32Array(most * N);
    this.bytes = new Uint32Array(this.floats.buffer);
    this.changed = new Uint32Array(Math.ceil(most / FLOWN.page));
    this.next = new Int32Array(most).fill(-1);
    this.before = new Int32Array(most).fill(-1);
    this.due = new Float64Array(most).fill(-1);
  }

  clear(): void {
    this.n = this.now = this.seen = 0;
    this.first.fill(-1);
    this.due.fill(-1);
    this.dusk.fill(0);
    this.fresh.length = 0;
  }

  /** One more, in the place of `at` if there is no room. Gives back which it is. */
  add(c: Loose, life: number, fall: number, turn: number, spin: number, at: number): number {
    const i = this.n < this.most ? this.n++ : at;
    this.forget(i);
    const { floats: f } = this;
    const o = i * N;
    const born = this.now + (c.wait ?? 0);
    f[o + X] = c.x;
    f[o + Y] = c.y;
    f[o + Z] = c.z;
    f[o + FROM] = born;
    f[o + VX] = c.vx;
    f[o + VY] = c.vy;
    f[o + VZ] = c.vz;
    f[o + FALL] = fall;
    f[o + TURN] = turn;
    f[o + SPIN] = spin;
    f[o + DRAG] = c.drag ?? 0;
    f[o + STREAK] = c.streak ?? 0;
    f[o + BORN] = born;
    f[o + LIFE] = Math.min(life, LONGEST - (c.wait ?? 0));
    f[o + WIDE] = c.size;
    f[o + SWELLS] = c.from ?? 1;
    f[o + BURNT] = c.burnt ?? -1;
    const tone = c.streak ? 2 : 1 + (i % 3);
    // what burns has the colour of how hot it is: only how light or dark it is is told of it
    const own = c.burnt === undefined;
    const glow = ((own ? Swarm.glow(c.m) : 0) + (c.glow ?? 0)) / 2;
    this.bytes[o + PAINT] =
      ((own ? Swarm.paint(c.m, tone) : Math.round((TONES[tone]! / 1.2) * 255)) |
        (Math.round(Math.max(0, Math.min(1, glow)) * 255) << 24)) >>>
      0;
    this.sets(i, born);
    return i;
  }

  /** Where one is and how fast it goes. */
  where(i: number, now = this.now): readonly [number, number, number, number, number, number] {
    this.finds(i, now);
    const { own: w } = this;
    return [w[0]!, w[1]!, w[2]!, w[3]!, w[4]!, w[5]!];
  }

  /** The same, left in `own`: the same sums as in the shader. */
  private finds(i: number, now: number): void {
    const { floats: f, own: w } = this;
    const o = i * N;
    const vx = f[o + VX]!;
    const vy = f[o + VY]!;
    const vz = f[o + VZ]!;
    const d = f[o + DRAG]!;
    const g = f[o + FALL]!;
    const s = d === LIES ? 0 : Math.max(0, now - f[o + FROM]!);
    const keep = d ? Math.exp(-d * s) : 1;
    const e = d ? (1 - keep) / d : s;
    w[0] = f[o + X]! + vx * e;
    w[1] = f[o + Y]! + vy * e;
    w[2] = f[o + Z]! + vz * e - (d ? (g / d) * (s - e) : (g * s * s) / 2);
    w[3] = vx * keep;
    w[4] = vy * keep;
    w[5] = vz * keep - g * e;
  }

  /** When one strikes the ground or ends, whichever comes first. */
  until(i: number): number {
    return this.due[i]!;
  }

  /** A blast blows whatever is loose within `reach` of it away. */
  push(x: number, y: number, z: number, reach: number, hard: number): void {
    const { floats: f, own: w, now } = this;
    for (let i = 0; i < this.n; i++) {
      const o = i * N;
      // none is further than that from where it set off
      const gone = Math.abs(now - f[o + FROM]!);
      const wide = reach + (Math.abs(f[o + VX]!) + Math.abs(f[o + VY]!)) * gone;
      if (Math.abs(f[o + X]! - x) > wide || Math.abs(f[o + Y]! - y) > wide) continue;
      if (now < f[o + BORN]!) continue;
      this.finds(i, now);
      const dx = w[0]! - x;
      const dy = w[1]! - y;
      const dz = w[2]! - z;
      const far2 = dx * dx + dy * dy + dz * dz;
      if (far2 >= reach * reach) continue;
      const far = Math.sqrt(far2) + 4;
      const light = f[o + DRAG]! > 0 || f[o + FALL]! <= 0 ? 1 : 0.45;
      const v = ((hard * light) / far) * (1 - far2 / (reach * reach));
      w[3]! += dx * v;
      w[4]! += dy * v;
      w[5]! += (Math.max(dz, 0) + far * 0.18) * v;
      this.leaps(i, now, 1, false);
    }
  }

  step(dt: number): void {
    this.now += dt;
    // a moment too soon rather than too late, or it would be seen under the ground
    const to = Math.floor(this.now * FINE) + 1;
    const { later } = this;
    while (this.seen < to) {
      // what they do next comes later than this
      const l = this.seen++ % AHEAD;
      // whoever strikes has its next event later than now
      later.length = 0;
      for (let i = this.first[l]!; i >= 0; i = this.next[i]!) later.push(i);
      // the last ones first: whoever is gone has the last of all put in its place
      if (later.length > 1) later.sort((a, b) => b - a);
      for (let k = 0; k < later.length; k++) this.happens(later[k]!);
    }
    if (!this.n && this.now > 60) this.clear();
  }

  /** It is time for one: it is gone, or it strikes the ground. */
  private happens(i: number): void {
    const { floats: f, own: w } = this;
    const o = i * N;
    const at = this.due[i]!;
    if (at + 1e-4 >= f[o + BORN]! + f[o + LIFE]!) {
      this.ends(i);
      return;
    }
    this.finds(i, at);
    const low = f[o + WIDE]! / 2 + this.floor(w[0]!, w[1]!);
    if (w[2]! > low + GONE) {
      // there was ground when it set off, and there is a hole now
      this.leaps(i, at, 1, false);
      return;
    }
    const vz = w[5]!;
    const lies = vz > -LANDS;
    const k = lies ? 0 : HOPS.on;
    w[2] = low;
    w[3]! *= k;
    w[4]! *= k;
    w[5] = lies ? 0 : -HOPS.up * vz;
    this.leaps(i, at, HOPS.spin, lies);
  }

  /** It sets off anew from where `own` has it, as fast as that says. */
  private leaps(i: number, at: number, spins: number, lies: boolean): void {
    const { floats: f, own: w } = this;
    const o = i * N;
    f[o + TURN]! += f[o + SPIN]! * (at - f[o + FROM]!);
    f[o + X] = w[0]!;
    f[o + Y] = w[1]!;
    f[o + Z] = w[2]!;
    f[o + FROM] = at;
    f[o + VX] = w[3]!;
    f[o + VY] = w[4]!;
    f[o + VZ] = w[5]!;
    // one that lies there does not turn any more, but is still told from one that never did
    f[o + SPIN]! *= lies ? 1e-6 : spins;
    if (f[o + STREAK]) f[o + TURN] = Math.atan2(w[4]!, w[3]!);
    this.forget(i);
    this.sets(i, at, lies);
  }

  /** What happens to it next, and when: its end, or that it strikes the ground before that. */
  private sets(i: number, at: number, lies = false): void {
    const { floats: f } = this;
    const o = i * N;
    let due = f[o + BORN]! + f[o + LIFE]!;
    if (f[o + FALL]! > 0) {
      if (lies) {
        // it lies there until it is thrown up again: the chip does not have it fall
        f[o + DRAG] = LIES;
      } else {
        if (f[o + DRAG] === LIES) f[o + DRAG] = 0;
        due = Math.min(due, at + Math.max(this.strikes(o, due - at), 0.5 / FINE));
      }
    }
    this.due[i] = due;
    const l = Math.max(this.seen, Math.min(this.seen + AHEAD - 1, Math.floor(due * FINE))) % AHEAD;
    const was = this.first[l]!;
    this.first[l] = i;
    this.next[i] = was;
    this.before[i] = -1 - l;
    if (was >= 0) this.before[was] = i + 1;
    this.changed[(i / FLOWN.page) | 0] = this.changes;
    // (where nobody draws them nobody asks)
    if (this.fresh.length < this.most * 2) this.fresh.push(i);
  }

  /** After how many seconds one strikes the ground, `most` if not before that. */
  private strikes(o: number, most: number): number {
    const { floats: f } = this;
    const d = f[o + DRAG]!;
    const g = f[o + FALL]!;
    const vx = f[o + VX]!;
    const vy = f[o + VY]!;
    const vz = f[o + VZ]!;
    let s = 0;
    // the ground may be higher where it comes down than where it set off
    for (let k = 0; k < 3; k++) {
      const e = d ? (1 - Math.exp(-d * s)) / d : s;
      const low = f[o + WIDE]! / 2 + this.floor(f[o + X]! + vx * e, f[o + Y]! + vy * e);
      const over = f[o + Z]! - low;
      const was = s;
      s = (vz + Math.sqrt(Math.max(0, vz * vz + 2 * g * over))) / g;
      if (d)
        // the air holds it up: from there on nearer and nearer
        for (let j = 0; j < 5; j++) {
          const keep = Math.exp(-d * s);
          const on = (1 - keep) / d;
          const z = over + vz * on - (g / d) * (s - on);
          const v = vz * keep - g * on;
          if (v < -1) s = Math.max(0, s - z / v);
        }
      if (s >= most) return most;
      if (Math.abs(s - was) < 0.01) break;
    }
    return s;
  }

  /** It is gone, and the last of all takes its place. */
  private ends(i: number): void {
    this.forget(i);
    const last = --this.n;
    if (i === last) return;
    const { bytes, next, before, first } = this;
    for (let j = 0; j < N; j++) bytes[i * N + j] = bytes[last * N + j]!;
    this.due[i] = this.due[last]!;
    // and its place in the row of what is to happen
    const [a, b] = [before[last]!, next[last]!];
    before[i] = a;
    next[i] = b;
    if (b >= 0) before[b] = i + 1;
    if (a < 0) first[-1 - a] = i;
    else next[a - 1] = i;
    this.due[last] = -1;
    this.changed[(i / FLOWN.page) | 0] = this.changes;
  }

  /** Nothing is to happen to it any more. */
  private forget(i: number): void {
    if (this.due[i]! < 0) return;
    this.due[i] = -1;
    const [a, b] = [this.before[i]!, this.next[i]!];
    if (b >= 0) this.before[b] = a;
    if (a < 0) this.first[-1 - a] = b;
    else this.next[a - 1] = b;
  }

  // ---- where their shadows are

  /** Take down which squares of the ground the shadows of those that set off since the last picture
   * run over, that fall `slope` to both sides for each block of height, and until when. */
  shades(slope: ArrayLike<number>): void {
    const { floats: f, dusk, fresh } = this;
    for (const i of fresh) {
      if (i >= this.n) continue;
      const o = i * N;
      // what burns throws none
      if (f[o + BURNT]! >= 0 || this.bytes[o + PAINT]! >>> 24 > FLOWN.burns) continue;
      const until = this.due[i]!;
      const from = f[o + FROM]!;
      const long = (Math.abs(f[o + VX]!) + Math.abs(f[o + VY]!)) * (until - from);
      const steps = Math.min(24, Math.ceil(long / CELL) + 1);
      const half = f[o + WIDE]! * 0.7 + 1;
      const [d, g] = [f[o + DRAG]!, f[o + FALL]!];
      // (`where`, without a list handed back for each of thousands)
      for (let k = 0; k <= steps; k++) {
        const t = d === LIES ? 0 : ((until - from) * k) / steps;
        const e = d ? (1 - Math.exp(-d * t)) / d : t;
        const z = f[o + Z]! + f[o + VZ]! * e - (d ? (g / d) * (t - e) : (g * t * t) / 2);
        if (z > FLOWN.high) continue;
        const u = f[o + X]! + f[o + VX]! * e - z * slope[0]!;
        const v = f[o + Y]! + f[o + VY]! * e - z * slope[1]!;
        const at = square(u - half, v - half);
        if (dusk[at]! < until) dusk[at] = until;
        const to = square(u + half, v + half);
        if (to === at) continue;
        if (dusk[to]! < until) dusk[to] = until;
        const left = square(u - half, v + half);
        if (dusk[left]! < until) dusk[left] = until;
        const right = square(u + half, v - half);
        if (dusk[right]! < until) dusk[right] = until;
      }
    }
    fresh.length = 0;
  }

  /** Whether there may be the shadow of one just now in the square of the ground a place is in. */
  dusky(x: number, y: number): boolean {
    return this.dusk[square(x, y)]! > this.now;
  }
}

const square = (x: number, y: number): number =>
  (Math.floor(x / CELL) & (CELLS - 1)) + (Math.floor(y / CELL) & (CELLS - 1)) * CELLS;
