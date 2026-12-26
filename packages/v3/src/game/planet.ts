import { cube, pow, sq } from '../engine/exact';
import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { cloud, dice } from '../models/kit';
import type { Home } from '../world/pitch';
import type { Game } from './game';
import { EDGE, sizeOf } from './scrap';
import { tinted, type Dye } from './sides';
import type { Prey } from './vehicle';

/** The colour of each side's light: in the middle of its planet, about it, and of all that those of
 * that side let go. */
export const LIGHTS = [M.sideBlue, M.sideOrange] as const;
/** For so many cubes there is a place on it: whatever comes after that counts, and is not seen. */
const ROOM = 12000;
/** How far over the ground it hangs, how fast it turns, and how far and how fast it goes up and down
 * a little as it does. */
const HANGS = { over: 26, turns: 0.32, bobs: 2.6, beats: 1.1 } as const;
/** It is not quite round: what lies about its middle is a little rough, and there are hills on it, in
 * cubes. */
const ROUGH = { each: 0.8, hills: 2.2, wide: 0.42 } as const;
/** Which of its cubes are of the trim, by how far that way and up from its middle they are: a white belt
 * lies aslant round the blue one, and the orange one has a tiger's bands (TRIMS in sides.ts). */
const TRIMMED = [
  (x: number, z: number) => Math.abs(z + x * 0.4) < 2.4,
  (x: number, z: number) => (x * 0.6 + z + 64) % 8 < 2.4,
] as const;
/** What comes to it goes round it first: for so many seconds in all, on a way that lies aslant and so
 * far outside of it, once round if it would be less than `least` of a turn. */
const COMES = { takes: 1.25, out: 20, least: 2.4 } as const;
/** What goes round it does so aslant, by so much, lowest towards the middle of the pitch and a little
 * to the side of that: so it is seen from above by those who come from there. */
const SLANT = { much: 0.24, aside: 0.7 } as const;
/** Its core glows, and is all there is of it at first: as many of the innermost places. */
const CORE = { n: 33, size: 5.4 } as const;
/** Some of it goes round it for good, a belt so far out: so many of them for the root of its number,
 * and no more than `most`. All but one in so many of those are lights in its side's colour. */
const BELT = {
  each: 4,
  most: 300,
  out: 1.36,
  more: 14,
  wide: 5,
  high: 1,
  turns: 0.5,
  stones: 3,
} as const;
/** So far outside the picture it still throws a shadow into it. */
const THROWS = 130;
/** Where it is between the eye and the vehicle here one sees through it: its cubes draw together to so
 * much of their size, all of them alike, so that it stays the ball it is. It does so once the way from
 * the one to the other goes by as near as `from` of how far it reaches, and is itself again `over` of
 * that further off. Nothing of it is right before the eye: none as near as `near`, and all of it so
 * much further off. */
const SEEN = { least: 0.27, from: 0.95, over: 0.6, near: 80, more: 80 } as const;
/** By how much it swells as somebody brings a lot home, and for how many seconds. */
const SWELLS = { much: 0.2, for: 1.1 } as const;
const TAU = Math.PI * 2;

/** The places on a planet, from its middle outwards. */
interface Globe {
  /** Where each is, in cubes from its middle. */
  readonly at: Int8Array;
  /** The six that are next to each, or -1. */
  readonly next: Int16Array;
}

let known: Globe | null = null;

/** So finely they are put in heaps by how far out they are, before each heap is put in order. */
const HEAPS = 128;

/** The same for all of them, worked out the first time it is asked for: while the page opens, so it
 * goes by plain lists and not by one thing for each of them. */
function globe(): Globe {
  if (known) return known;
  const r = Math.ceil(pow((ROOM * 3) / (4 * Math.PI), 1 / 3)) + 3;
  // (one more all round, where there never is anything: so each has six about it)
  const wide = r * 2 + 3;
  const cells = new Int32Array(cube(wide));
  const outs = new Float64Array(cells.length);
  const heaps = new Int32Array((r + 8) * HEAPS);
  const heapOf = (out: number): number => Math.floor((out + 4) * HEAPS);
  let n = 0;
  for (let z = -r; z <= r; z++)
    for (let y = -r; y <= r; y++) {
      const till = Math.ceil(Math.sqrt(Math.max(0, r * r - y * y - z * z)));
      for (let x = -till; x <= till; x++) {
        const far = Math.hypot(x, y, z);
        if (far > r) continue;
        const { hills, wide: k } = ROUGH;
        const hill =
          far > 2 ? cloud((x / far) * 2 + 9, (y / far) * 2 + 9, (z / far) * 2 + 9) - 0.5 : 0;
        const up = hill * hills * Math.min(1, far * k * 0.5);
        const out = far - up + (dice(x, y, z) - 0.5) * ROUGH.each;
        cells[n] = ((z + r + 1) * wide + y + r + 1) * wide + x + r + 1;
        outs[n++] = out;
        heaps[heapOf(out)]!++;
      }
    }
  // from the middle outwards: each heap begins where the ones further in end
  for (let h = 0, from = 0; h < heaps.length; h++) {
    const many = heaps[h]!;
    heaps[h] = from;
    from += many;
  }
  const begins = heaps.slice();
  const order = new Int32Array(n);
  for (let k = 0; k < n; k++) {
    const h = heapOf(outs[k]!);
    let to = heaps[h]!++;
    for (; to > begins[h]! && outs[order[to - 1]!]! > outs[k]!; to--) order[to] = order[to - 1]!;
    order[to] = k;
  }
  const seat = new Int16Array(cells.length).fill(-1);
  const at = new Int8Array(ROOM * 3);
  for (let k = 0; k < ROOM; k++) {
    const c = cells[order[k]!]!;
    at[k * 3] = (c % wide) - r - 1;
    at[k * 3 + 1] = (Math.floor(c / wide) % wide) - r - 1;
    at[k * 3 + 2] = Math.floor(c / (wide * wide)) - r - 1;
    seat[c] = k;
  }
  const next = new Int16Array(ROOM * 6);
  const steps = SIDES.map(([dx, dy, dz]) => (dz * wide + dy) * wide + dx);
  for (let k = 0; k < ROOM; k++) {
    const c = cells[order[k]!]!;
    for (let i = 0; i < 6; i++) next[k * 6 + i] = seat[c + steps[i]!]!;
  }
  return (known = { at, next });
}

const SIDES = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const;

/**
 * What a side has brought home: it floats in its dome, one ball of cubes that turns slowly, like a
 * planet, and grows with each of them. Whatever comes into the dome flies up to it, goes round it and
 * comes down on it; whoever is not of that side can knock pieces out of it. Which cube is where on it
 * is the same on every phone; those on their way are there already, and only seen to come.
 */
export class Planet implements Prey {
  readonly vx = 0;
  readonly vy = 0;
  readonly z = 0;
  /** How many there are. */
  n = 0;
  /** How many each one is that comes to it now. */
  times = 1;
  /** When there last was a feast here, and how great: to be looked at. */
  private feasted = { at: -9, big: 0 };
  /** What is on each place: what it is made of, 0 for nothing, and a number of its own; and whether
   * it has got there yet. */
  private readonly m = new Uint8Array(ROOM);
  private readonly own = new Uint8Array(ROOM);
  private readonly here = new Uint8Array(ROOM);
  /** How many of the six sides of each one can see. */
  private readonly open = new Uint8Array(ROOM);
  /** The innermost free place, and how far out there is something. */
  private free: number = CORE.n;
  private top: number = CORE.n;
  /** Those that are on their way: from where, seen from the middle, and since when. */
  private readonly from = new Float32Array(ROOM * 3);
  private readonly since = new Float32Array(ROOM);
  private readonly coming: { k: number; since: number }[] = [];
  private first = 0;
  private readonly globe = globe();
  /** Which of its places are of the trim of whose it is. */
  private readonly trims: Uint8Array;

  constructor(
    private readonly game: Game,
    private readonly home: Home,
    /** Whose it is. */
    readonly k: number,
    /** What its core and the light about it are made of. */
    private readonly light: number,
  ) {
    const { at } = this.globe;
    const is = TRIMMED[k]!;
    this.trims = Uint8Array.from({ length: ROOM }, (_, i) => +is(at[i * 3]!, at[i * 3 + 2]!));
    this.clear();
  }

  clear(): void {
    this.n = this.first = this.coming.length = 0;
    this.times = 1;
    this.free = this.top = CORE.n;
    this.m.fill(0);
    this.here.fill(0);
    this.open.fill(6);
    for (let k = 0; k < CORE.n; k++) this.shows(k, -1);
  }

  get x(): number {
    return this.home.x;
  }

  get y(): number {
    return this.home.y;
  }

  get alive(): boolean {
    return this.n > 30;
  }

  /** How far it reaches from its middle. */
  get r(): number {
    return EDGE * pow((Math.min(this.n, ROOM) + CORE.n) * (3 / (4 * Math.PI)), 1 / 3);
  }

  /** How high up its middle is. */
  get high(): number {
    return HANGS.over + this.r;
  }

  get spec(): Prey['spec'] {
    return { mid: this.high };
  }

  /** Which way it is turned now. */
  private get a(): number {
    return this.game.time * HANGS.turns * (this.k ? -1 : 1);
  }

  /** Somebody has brought a lot home: it swells for a moment, and is itself again. */
  feast(big: number): void {
    this.feasted = { at: this.game.time, big };
  }

  /** How much wider it looks now than it is. */
  private get swells(): number {
    const { at, big } = this.feasted;
    const t = (this.game.time - at) / SWELLS.for;
    return t < 0 || t > 1 ? 1 : 1 + SWELLS.much * big * Math.sin(t * Math.PI * 3) * sq(1 - t);
  }

  /** One comes to it, from a place in the world: or as many as it counts for. */
  takes(x: number, y: number, z: number, m: number, own: number): void {
    for (let i = 0; i < this.times; i++) this.adds(x, y, z, m, own ^ i);
  }

  private adds(x: number, y: number, z: number, m: number, own: number): void {
    this.n++;
    const k = this.free;
    if (k >= ROOM) return;
    this.m[k] = m;
    this.own[k] = own;
    this.from[k * 3] = x - this.x;
    this.from[k * 3 + 1] = y - this.y;
    this.from[k * 3 + 2] = z - this.high;
    this.since[k] = this.game.time;
    this.coming.push({ k, since: this.since[k]! });
    while (this.free < ROOM && this.m[this.free]) this.free++;
    this.top = Math.max(this.top, k + 1);
  }

  /** Those that have come hide what is under them. */
  step(): void {
    const { coming, game } = this;
    const before = game.time - COMES.takes;
    for (; this.first < coming.length && coming[this.first]!.since <= before; this.first++) {
      const { k } = coming[this.first]!;
      if (!this.waits(coming[this.first]!)) continue;
      this.here[k] = 1;
      this.shows(k, -1);
    }
    if (this.first > 400) {
      coming.splice(0, this.first);
      this.first = 0;
    }
  }

  /** Whether that one is still on its way: it may have been knocked off before it got there. */
  private waits({ k, since }: { k: number; since: number }): boolean {
    return this.m[k]! > 0 && !this.here[k] && this.since[k] === since;
  }

  /** What is next to a place has so many more of its sides open. */
  private shows(k: number, more: number): void {
    const { next } = this.globe;
    for (let i = k * 6; i < k * 6 + 6; i++) if (next[i]! >= 0) this.open[next[i]!]! += more;
  }

  /** The one on a place goes. */
  private goes(k: number): void {
    if (this.here[k]) this.shows(k, 1);
    this.m[k] = this.here[k] = 0;
    this.n--;
    this.free = Math.min(this.free, k);
    while (this.top > CORE.n && !this.m[this.top - 1]) this.top--;
  }

  /** Where in the world a place on it is now. */
  private at(k: number): Vec3 {
    const { at } = this.globe;
    const [c, s] = [Math.cos(this.a), Math.sin(this.a)];
    const [x, y, z] = [at[k * 3]! * EDGE, at[k * 3 + 1]! * EDGE, at[k * 3 + 2]! * EDGE];
    return [this.x + x * c - y * s, this.y + x * s + y * c, this.high + z];
  }

  /** All within `r` of a place in the world goes out of it, the outermost first and no more than
   * `most`, and is told of. Gives back how many that were. */
  bite(
    x: number,
    y: number,
    z: number,
    r: number,
    most: number,
    told: (at: Vec3, m: number, own: number) => void,
  ): number {
    if (Math.hypot(x - this.x, y - this.y, z - this.high) > this.r + r + EDGE * 2) return 0;
    const { at } = this.globe;
    const [c, s] = [Math.cos(this.a), Math.sin(this.a)];
    const [dx, dy, dz] = [x - this.x, y - this.y, z - this.high];
    const [u, v, w] = [(dx * c + dy * s) / EDGE, (dy * c - dx * s) / EDGE, dz / EDGE];
    const reach = sq(r / EDGE);
    let n = 0;
    for (let k = this.top - 1; k >= CORE.n && n < most; k--) {
      if (!this.m[k]) continue;
      if (sq(at[k * 3]! - u) + sq(at[k * 3 + 1]! - v) + sq(at[k * 3 + 2]! - w) > reach) continue;
      told(this.at(k), this.m[k]!, this.own[k]!);
      this.goes(k);
      n++;
    }
    return n;
  }

  /** So many come off its outside, about where something pulls at it. */
  peels(
    x: number,
    y: number,
    z: number,
    n: number,
    told: (at: Vec3, m: number, own: number) => void,
  ): void {
    const { game } = this;
    for (let q = 0; q < n && this.top > CORE.n; q++) {
      let best = -1;
      let least = Infinity;
      for (let t = 0; t < 7; t++) {
        const k = this.top - 1 - Math.floor(sq(game.roll()) * 0.35 * (this.top - CORE.n));
        if (!this.m[k]) continue;
        const p = this.at(k);
        const far = sq(p[0] - x) + sq(p[1] - y) + sq(p[2] - z);
        if (far < least) [best, least] = [k, far];
      }
      if (best < 0) continue;
      told(this.at(best), this.m[best]!, this.own[best]!);
      this.goes(best);
    }
  }

  /** How far along a way, 0 to 1, something strikes it. */
  meets(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
    const { r } = this;
    const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
    const [ex, ey, ez] = [ax - this.x, ay - this.y, az - this.high];
    const a = sq(dx) + sq(dy) + sq(dz) || 1e-6;
    const b = ex * dx + ey * dy + ez * dz;
    const c = sq(ex) + sq(ey) + sq(ez) - sq(r);
    const d = sq(b) - a * c;
    if (this.n < 8 || d < 0) return Infinity;
    const t = (-b - Math.sqrt(d)) / a;
    return t >= 0 && t <= 1 ? t : c < 0 ? 0 : Infinity;
  }

  *print(): Generator<number> {
    yield this.n;
    yield this.free;
    yield this.top;
  }

  // ---- the picture

  /** `eye`: where it is looked at from; `me`: what is to be seen behind it. */
  draw(r: Renderer, eye: Vec3, me: Vec3): void {
    const { time } = this.game;
    const { at } = this.globe;
    const { x: mx, y: my, a } = this;
    const mz = this.high + Math.sin(time * HANGS.beats + this.k * 2) * HANGS.bobs;
    if (!r.sees(mx, my, mz, this.r * BELT.out + BELT.more + THROWS)) return;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const { cubes } = r;
    // as a rule none of it is so near to the eye that it has to be smaller for that
    const off = Math.hypot(mx - eye[0], my - eye[1], mz - eye[2]) - this.r * BELT.out - BELT.more;
    const clear = off > SEEN.near + SEEN.more + COMES.out;
    const dye = this.game.sides.home(this.k);
    const put: Put = (x, y, z, size, turn, tip, m, glow, tone) => {
      const far = clear ? Infinity : Math.hypot(x - eye[0], y - eye[1], z - eye[2]);
      const big = size * Math.min(1, (far - SEEN.near) / SEEN.more);
      if (big > 0.3) cubes.add(x, y, z, big, turn, tip, m, glow, tone);
    };
    const thin = SEEN.least + (1 - SEEN.least) * this.clears(eye, me, mz);
    // its cubes swell with it, or one would see through between them
    const { swells } = this;
    const wide = EDGE * swells;
    const beats = 0.75 + 0.25 * Math.sin(time * 3.1);
    for (let k = 0; k < this.top; k++) {
      const core = k < CORE.n;
      if (!this.open[k] || !(core || this.here[k])) continue;
      const x = at[k * 3]! * wide;
      const y = at[k * 3 + 1]! * wide;
      const z = at[k * 3 + 2]! * wide;
      const wx = mx + x * c - y * s;
      const wy = my + x * s + y * c;
      const own = this.own[k]!;
      if (core) put(wx, wy, mz + z, CORE.size, a, 0, this.light, 0.8 * beats, 3);
      else {
        // no two of them lie quite the same
        const turn = a + ((own & 7) - 3.5) * 0.03;
        const size = Math.max(EDGE * 1.02, sizeOf(own)) * thin * swells;
        const m = tinted(dye, this.m[k]!, this.trims[k]);
        put(wx, wy, mz + z, size, turn, 0, m, 0, own & 3);
      }
    }
    this.arrives(put, mz, dye);
    this.belt(put, mz, dye);
    r.halos.add(mx, my, mz, this.r * 2.5 + 34, 0, 0, this.light, 0.2 + 0.05 * beats);
  }

  /** How far it is out of the way between an eye and what that is to see, 0 to 1. */
  private clears(eye: Vec3, me: Vec3, mz: number): number {
    const dx = me[0] - eye[0];
    const dy = me[1] - eye[1];
    const dz = me[2] - eye[2];
    const ex = this.x - eye[0];
    const ey = this.y - eye[1];
    const ez = mz - eye[2];
    const long = sq(dx) + sq(dy) + sq(dz) || 1;
    const t = Math.max(0, Math.min(1, (ex * dx + ey * dy + ez * dz) / long));
    const off = Math.hypot(ex - dx * t, ey - dy * t, ez - dz * t) / this.r;
    return smooth((off - SEEN.from) / SEEN.over);
  }

  /** How high over its middle what goes round it is, that way from it, for each block it is off. */
  private tilts(b: number): number {
    return Math.cos(b - (this.home.x < 0 ? 0 : Math.PI) - SLANT.aside) * -SLANT.much;
  }

  /** Those on their way: up, round it, and down on to their place. */
  private arrives(put: Put, mz: number, dye: Dye | null): void {
    const { coming, game } = this;
    const { at } = this.globe;
    const { time } = game;
    const way = this.k ? -1 : 1;
    const out = this.r + COMES.out;
    for (let i = this.first; i < coming.length; i++) {
      if (!this.waits(coming[i]!)) continue;
      const { k, since } = coming[i]!;
      const own = this.own[k]!;
      const u = Math.min(1, (time - since) / COMES.takes);
      const fx = this.from[k * 3]!;
      const fy = this.from[k * 3 + 1]!;
      const fz = this.from[k * 3 + 2]!;
      const sx = at[k * 3]! * EDGE;
      const sy = at[k * 3 + 1]! * EDGE;
      const sz = at[k * 3 + 2]! * EDGE;
      const starts = Math.atan2(fy, fx);
      // where its place will have got to by then
      const ends = Math.atan2(sy, sx) + (since + COMES.takes) * HANGS.turns * way;
      let round = ((ends - starts) * way) % TAU;
      while (round < COMES.least) round += TAU;
      const b = starts + round * way * u * (2 - u);
      const far = out + ((own % 7) - 3) * 2.4;
      const up = smooth(u / 0.42);
      const down = smooth((u - 0.52) / 0.48);
      const wide = mix(mix(Math.hypot(fx, fy), far, up), Math.hypot(sx, sy), down);
      const z = mix(mix(fz, this.tilts(b) * far, up), sz, down);
      const x = this.x + Math.cos(b) * wide;
      const y = this.y + Math.sin(b) * wide;
      const m = tinted(dye, this.m[k]!);
      put(x, y, mz + z, sizeOf(own), own + time * 6, own + time * 5, m, 0, own & 3);
    }
  }

  /** What goes round it for good. */
  private belt(put: Put, mz: number, dye: Dye | null): void {
    const { time } = this.game;
    const n = Math.min(BELT.most, Math.floor(Math.sqrt(this.n) * BELT.each));
    const way = this.k ? -1 : 1;
    const out = this.r * BELT.out + BELT.more;
    for (let i = 0; i < n; i++) {
      const p = BELTED[i * 3]!;
      const q = BELTED[i * 3 + 1]!;
      const w = BELTED[i * 3 + 2]!;
      const far = out + (p - 0.5) * 2 * BELT.wide;
      const b = i * 2.39996 + time * BELT.turns * way * (1.1 - p * 0.2);
      const z = mz + this.tilts(b) * far + (q - 0.5) * 2 * BELT.high;
      const lit = i % BELT.stones > 0;
      const is = this.m[Math.floor(w * this.top)]! || M.stone;
      const m = lit ? this.light : tinted(dye, is);
      const x = this.x + Math.cos(b) * far;
      const y = this.y + Math.sin(b) * far;
      const size = lit ? 2.4 + w * 1.4 : 2 + sq(w) * 4;
      put(x, y, z, size, i + time * 2, i + time * 1.7, m, lit ? 0.6 : 0, i & 3);
    }
  }
}

/** Three dice for each that goes round it. */
const BELTED = Float64Array.from({ length: BELT.most * 3 }, (_, i) =>
  dice(Math.floor(i / 3), (i % 3) + 1, 7),
);

type Put = (
  x: number,
  y: number,
  z: number,
  size: number,
  turn: number,
  tip: number,
  m: number,
  glow: number,
  tone: number,
) => void;

const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const smooth = (k: number): number => {
  const t = Math.max(0, Math.min(1, k));
  return t * t * (3 - 2 * t);
};
