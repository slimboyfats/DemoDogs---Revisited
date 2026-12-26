import { cube, pow, sq } from '../engine/exact';
import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { List, Swarm } from '../engine/swarm';
import { cloud, dice } from '../models/kit';
import type { Home } from '../world/pitch';
import type { Game } from './game';
import { EDGE, sizeOf } from './scrap';
import { patterned, tinted, type Dye } from './sides';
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
  (x: number, _: number, z: number) => Math.abs(z + x * 0.4) < 2.4,
  (x: number, _: number, z: number) => (x * 0.6 + z + 64) % 8 < 2.4,
] as const;
/** So much of 255 all of it shines by itself: it hangs in the shade of its dome, and is what one looks at. */
const SHINES = 50;
/** What comes to it goes round it first: for so many seconds in all, on a way that lies aslant and so
 * far outside of it, once round if it would be less than `least` of a turn. No more than so many do so at
 * a time: a whole load of them was a cloud that hid the planet and whoever brought it. */
const COMES = { takes: 1.25, out: 20, least: 2.4, most: 70 } as const;
/** All others go up in one stream, in so many seconds, some of them so much later than the first: from the
 * pile they were on, which drives on meanwhile, over a place so much of the way out and so much higher
 * than the pile, on to where they stay. */
const RISES = { takes: 0.85, late: 0.23, out: 0.45, up: 46 } as const;
/** What goes round it does so aslant, by so much, lowest towards the middle of the pitch and a little
 * to the side of that: so it is seen from above by those who come from there. */
const SLANT = { much: 0.24, aside: 0.7 } as const;
/** Its core glows, and is all there is of it at first: as many of the innermost places. */
const CORE = { n: 33, size: 5.4 } as const;
/** Some of it goes round it for good, a belt so far out: so many of them for the root of its number,
 * and no more than `most`. All but one in so many of those are lights in its side's colour. The inner
 * ones are quicker, in so many paces. */
const BELT = {
  each: 4,
  most: 300,
  out: 1.36,
  more: 14,
  wide: 5,
  high: 1,
  turns: 0.5,
  stones: 3,
  paces: 8,
} as const;
/** So far outside the picture it still throws a shadow into it. */
const THROWS = 130;
/** Nobody's own vehicle is lost behind it. So far about that, and about the way from there to the eye, there
 * is none of it: less and less towards the eye (`thins`), so that the opening looks as wide all the way, and
 * what is at the rim of it is smaller, over so many blocks. What sets off from the vehicle is let go so
 * much of the way first. */
const OPENS = { wide: 46, rim: 13, thins: 0.7, lets: 0.16 } as const;
/** All of it that is between the two goes once the middle of it does: from when that way goes by it as near
 * as `in` of how far it reaches, in so many seconds, until it is `out` of that away again. */
const GATE = { in: 0.74, out: 0.94, opens: 0.2, shuts: 0.4 } as const;
/** Nothing of it is right before the eye: none as near as `near`, and all of it so much further off. */
const NEARS = { near: 80, more: 80 } as const;
/** The golden bone goes round it as a ring of gold, all of it, and lies on it as gold for so many seconds,
 * until in so many more one after another is of the colour of its side. So much of 255 it shines. */
const GILDS = { stays: 2.4, turns: 1.6, shines: 46 } as const;
/** By how much it swells as somebody brings a lot home, and for how many seconds. */
const SWELLS = { much: 0.2, for: 1.1 } as const;
const TAU = Math.PI * 2;

/** One on its way to its place, and all of that way that is known as it sets off. */
interface Comer {
  readonly k: number;
  readonly since: number;
  /** How fast it went along as it set off. */
  readonly vx: number;
  readonly vy: number;
  /** Which way from the middle it begins, how far round from there it goes, and how far out it is at
   * first and in the end. */
  readonly starts: number;
  readonly round: number;
  readonly from: number;
  readonly to: number;
}

/** All that go one way, in the order they set off, which is that in which they get there. */
class Coming {
  readonly all: Comer[] = [];
  /** The first of them that is not there yet. */
  first = 0;

  constructor(
    /** So many seconds each of them takes. */
    readonly takes: number,
  ) {}

  get n(): number {
    return this.all.length - this.first;
  }

  clear(): void {
    this.first = this.all.length = 0;
  }

  /** Those that are there. */
  forgets(): void {
    this.all.splice(0, this.first);
    this.first = 0;
  }
}

/** The places on a planet, from its middle outwards. */
interface Globe {
  /** Where each is, in cubes from its middle. */
  readonly at: Int8Array;
  /** The six that are next to each, or -1. */
  readonly next: Int16Array;
}

let known: Globe | null = null;
/** Which places are of the trim, on the planet of either side: the same each time, too. */
const trims: Uint8Array[] = [];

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
  /** How far it is open for whoever drives here, 0 to 1, whether it opens now, and when that was: to be
   * looked at, too. */
  private readonly gate = { open: 0, opens: false, at: 0 };
  /** When there last was a feast here, and how great: to be looked at. */
  private feasted = { at: -9, big: 0 };
  /** What is on each place: what it is made of, 0 for nothing, and a number of its own; and whether
   * it has got there yet. */
  private readonly m = new Uint8Array(ROOM);
  private readonly own = new Uint8Array(ROOM);
  private readonly here = new Uint8Array(ROOM);
  /** Which of them are of a golden bone, and when the last of those came. */
  private readonly gold = new Uint8Array(ROOM);
  private gilded = -9;
  /** How many of the six sides of each one can see. */
  private readonly open = new Uint8Array(ROOM);
  /** The innermost free place, and how far out there is something. */
  private free: number = CORE.n;
  private top: number = CORE.n;
  /** Those that are on their way: from where, seen from the middle, and since when. */
  private readonly from = new Float32Array(ROOM * 3);
  private readonly since = new Float32Array(ROOM);
  private readonly circling = new Coming(COMES.takes);
  private readonly rising = new Coming(RISES.takes);
  private readonly globe = globe();
  /** Those of its cubes one can see, as they lie about its middle, for as long as they are the same:
   * where, how big and how it is turned, and its colour; whose colours those are, and how much of a golden
   * bone was of those by then. */
  private readonly seen = new List();
  private stale = true;
  private dyed: Dye | null = null;
  private gilt = 256;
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
    this.trims = trims[k] ??= patterned(this.globe.at, TRIMMED[k]!);
    this.clear();
  }

  clear(): void {
    this.stale = true;
    this.n = 0;
    this.circling.clear();
    this.rising.clear();
    this.times = 1;
    this.free = this.top = CORE.n;
    this.m.fill(0);
    this.here.fill(0);
    this.gold.fill(0);
    this.gilded = -9;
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

  /** One comes to it, from a place in the world and maybe on the move: or as many as it counts for. */
  takes(x: number, y: number, z: number, m: number, own: number, vx = 0, vy = 0): void {
    for (let i = 0; i < this.times; i++) this.adds(x, y, z, m, own ^ i, vx, vy, 0);
  }

  /** A golden bone is home, and so many of it come. */
  gilds(x: number, y: number, z: number, n: number): void {
    this.gilded = this.game.time;
    for (let i = 0; i < n; i++)
      for (let k = 0; k < this.times; k++)
        this.adds(x, y, z, i % 4 ? M.gold : M.goldLight, ((i * 37) & 255) ^ k, 0, 0, 1);
  }

  private adds(
    x: number,
    y: number,
    z: number,
    m: number,
    own: number,
    vx: number,
    vy: number,
    gold: number,
  ): void {
    this.n++;
    const k = this.free;
    if (k >= ROOM) return;
    this.m[k] = m;
    this.own[k] = own;
    this.gold[k] = gold;
    this.from[k * 3] = x - this.x;
    this.from[k * 3 + 1] = y - this.y;
    this.from[k * 3 + 2] = z - this.high;
    this.since[k] = this.game.time;
    const { circling, rising } = this;
    (gold || circling.n < COMES.most ? circling : rising).all.push(this.comer(k, vx, vy));
    while (this.free < ROOM && this.m[this.free]) this.free++;
    this.top = Math.max(this.top, k + 1);
  }

  /** The way of one that sets off for a place now. */
  private comer(k: number, vx: number, vy: number): Comer {
    const { at } = this.globe;
    const since = this.since[k]!;
    const fx = this.from[k * 3]!;
    const fy = this.from[k * 3 + 1]!;
    const sx = at[k * 3]! * EDGE;
    const sy = at[k * 3 + 1]! * EDGE;
    const way = this.k ? -1 : 1;
    const starts = Math.atan2(fy, fx);
    // where its place will have got to by then
    const ends = Math.atan2(sy, sx) + (since + COMES.takes) * HANGS.turns * way;
    let round = ((ends - starts) * way) % TAU;
    while (round < COMES.least) round += TAU;
    const [from, to] = [Math.hypot(fx, fy), Math.hypot(sx, sy)];
    return { k, since, vx, vy, starts, round, from, to };
  }

  /** Those that have come hide what is under them. */
  step(): void {
    this.lands(this.circling);
    this.lands(this.rising);
  }

  private lands(c: Coming): void {
    const { all } = c;
    const before = this.game.time - c.takes;
    for (; c.first < all.length && all[c.first]!.since <= before; c.first++) {
      const it = all[c.first]!;
      if (!this.waits(it)) continue;
      this.here[it.k] = 1;
      this.stale = true;
      this.shows(it.k, -1);
    }
    if (c.first > 400) c.forgets();
  }

  /** Whether that one is still on its way: it may have been knocked off before it got there. */
  private waits({ k, since }: Comer): boolean {
    return this.m[k]! > 0 && !this.here[k] && this.since[k] === since;
  }

  /** What is next to a place has so many more of its sides open. */
  private shows(k: number, more: number): void {
    const { next } = this.globe;
    for (let i = k * 6; i < k * 6 + 6; i++) if (next[i]! >= 0) this.open[next[i]!]! += more;
  }

  /** The one on a place goes. */
  private goes(k: number): void {
    this.stale = true;
    if (this.here[k]) this.shows(k, 1);
    this.m[k] = this.here[k] = this.gold[k] = 0;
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
    const { x: mx, y: my } = this;
    const mz = this.hangs();
    if (!r.sees(mx, my, mz, this.r * BELT.out + BELT.more + THROWS)) return;
    const dye = this.game.sides.home(this.k);
    // all of a golden bone that has a smaller number of its own is not of gold any more
    const gilt = Math.max(0, Math.min(1, (time - this.gilded - GILDS.stays) / GILDS.turns)) * 256;
    if (this.stale || dye !== this.dyed || gilt !== this.gilt) this.looks(dye, gilt);
    const beats = 0.75 + 0.25 * Math.sin(time * 3.1);
    const { seen } = this;
    ROWS.empties(CORE.n + seen.n + this.circling.n + this.rising.n + BELT.most);
    this.core(mz, 0.8 * beats);
    const { n: first } = ROWS;
    this.ball(mz);
    const { n: whole } = ROWS;
    this.circles(mz, dye);
    this.rises(mz, dye);
    this.opens(eye, me, mz, first, whole);
    this.belt(mz, dye);
    // as a rule none of it is so near to the eye that it has to be smaller for that
    const off = Math.hypot(mx - eye[0], my - eye[1], mz - eye[2]) - this.r * BELT.out - BELT.more;
    if (off <= NEARS.near + NEARS.more + COMES.out) shrinks(ROWS, eye);
    r.cubes.takes(ROWS);
  }

  /** Which of its cubes one can see, and what each of them looks like: that is the same until one comes
   * or goes. */
  private looks(dye: Dye | null, gilt: number): void {
    this.stale = false;
    this.dyed = dye;
    this.gilt = gilt;
    const { m, own, here, open, top, seen, trims, gold } = this;
    const { at } = this.globe;
    let n = 0;
    for (let k = CORE.n; k < top; k++) if (open[k] && here[k]) n++;
    const { floats: f, bytes: b } = seen.empties(n);
    seen.n = n;
    for (let k = CORE.n, o = 0; k < top; k++) {
      if (!open[k] || !here[k]) continue;
      const w = own[k]!;
      f[o] = at[k * 3]! * EDGE;
      f[o + 1] = at[k * 3 + 1]! * EDGE;
      f[o + 2] = at[k * 3 + 2]! * EDGE;
      f[o + 3] = Math.max(EDGE * 1.02, sizeOf(w));
      // no two of them lie quite the same
      f[o + 4] = ((w & 7) - 3.5) * 0.03;
      f[o + 5] = f[o + 6] = 0;
      b[o + 7] =
        gold[k] && w >= gilt
          ? Swarm.lit(Swarm.paint(m[k]!, w & 3), GILDS.shines)
          : Swarm.lit(Swarm.paint(tinted(dye, m[k]!, trims[k]), w & 3), SHINES);
      o += 8;
    }
  }

  /** What glows in its middle, as long as there is little about it. */
  private core(mz: number, glow: number): void {
    const { at } = this.globe;
    const { a } = this;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const { swells } = this;
    const paint = Swarm.lit(Swarm.paint(this.light, 3), Math.floor(glow * 255));
    const { floats: f, bytes: b } = ROWS;
    for (let k = 0; k < CORE.n; k++) {
      if (!this.open[k]) continue;
      const x = at[k * 3]! * EDGE * swells;
      const y = at[k * 3 + 1]! * EDGE * swells;
      const o = ROWS.n++ * 8;
      f[o] = this.x + x * c - y * s;
      f[o + 1] = this.y + x * s + y * c;
      f[o + 2] = mz + at[k * 3 + 2]! * EDGE * swells;
      f[o + 3] = CORE.size;
      f[o + 4] = a;
      f[o + 5] = f[o + 6] = 0;
      b[o + 7] = paint;
    }
  }

  /** All that has come down on it. */
  private ball(mz: number): void {
    const { x: mx, y: my, a, swells, seen } = this;
    const c = Math.cos(a) * swells;
    const s = Math.sin(a) * swells;
    const { floats: from, bytes: raw } = seen;
    const { floats: f, bytes: b } = ROWS;
    const end = seen.n * 8;
    for (let i = 0, o = ROWS.n * 8; i < end; i += 8, o += 8) {
      const x = from[i]!;
      const y = from[i + 1]!;
      f[o] = mx + x * c - y * s;
      f[o + 1] = my + x * s + y * c;
      f[o + 2] = mz + from[i + 2]! * swells;
      // (they swell with it, or one would see through between them)
      f[o + 3] = from[i + 3]! * swells;
      f[o + 4] = a + from[i + 4]!;
      f[o + 5] = f[o + 6] = 0;
      b[o + 7] = raw[i + 7]!;
    }
    ROWS.n += seen.n;
  }

  /** Takes out of what was laid down just now what is in the way of an eye that is to see something: of the
   * ball itself, from `first` to `whole`, and of what is on its way there, which comes after that. */
  private opens(
    [ex, ey, ez]: Vec3,
    [cx, cy, cz]: Vec3,
    mz: number,
    first: number,
    whole: number,
  ): void {
    const { r } = this;
    const { wide, rim, thins, lets } = OPENS;
    const wx = ex - cx;
    const wy = ey - cy;
    const wz = ez - cz;
    const part = 1 / (sq(wx) + sq(wy) + sq(wz) || 1);
    // how near to its middle the way goes by
    const bx = this.x - cx;
    const by = this.y - cy;
    const bz = mz - cz;
    const u = Math.max(0, Math.min(1, (bx * wx + by * wy + bz * wz) * part));
    const off = Math.hypot(bx - wx * u, by - wy * u, bz - wz * u);
    const open = this.opened(off / r);
    if (!open && off > r * 1.2 + wide + rim) return;
    const more = r * 2 * smooth(open);
    const { floats: f, bytes: b } = ROWS;
    const end = ROWS.n * 8;
    let to = first * 8;
    for (let o = to; o < end; o += 8) {
      const x = f[o]! - cx;
      const y = f[o + 1]! - cy;
      const z = f[o + 2]! - cz;
      const t = (x * wx + y * wy + z * wz) * part;
      // beyond the vehicle there is only room for that, and what comes off it is let go
      const ball = o < whole * 8;
      const free = t < (ball ? 0 : lets) ? (ball ? wide : -rim) : (wide + more) * (1 - thins * t);
      const far = x * x + y * y + z * z - (t < 0 ? 0 : (t * t) / part);
      let big = f[o + 3]!;
      if (far < (free + rim) * (free + rim)) big *= (Math.sqrt(Math.max(0, far)) - free) / rim;
      if (big < 0.3) continue;
      for (let k = 0; k < 7; k++) f[to + k] = f[o + k]!;
      f[to + 3] = big;
      b[to + 7] = b[o + 7]!;
      to += 8;
    }
    ROWS.n = to / 8;
  }

  /** How far it is open by now, if the way from the eye goes by so near to its middle. */
  private opened(near: number): number {
    const { gate } = this;
    const { time } = this.game;
    const past = time - gate.at;
    gate.at = time;
    if (gate.opens ? near > GATE.out : near < GATE.in) gate.opens = !gate.opens;
    // (it is only drawn while it is in sight: whatever was before that is over)
    const goes = past < 0 || past > 0.5 ? 1 : past / (gate.opens ? GATE.opens : GATE.shuts);
    gate.open = Math.max(0, Math.min(1, gate.open + (gate.opens ? goes : -goes)));
    return gate.open;
  }

  /** How high over its middle what goes round it is: so much for each block it is off along the pitch,
   * and so much for each across. */
  private get tilts(): readonly [number, number] {
    const low = (this.home.x < 0 ? 0 : Math.PI) + SLANT.aside;
    return [Math.cos(low) * -SLANT.much, Math.sin(low) * -SLANT.much];
  }

  /** Those on their way in one stream. */
  private rises(mz: number, dye: Dye | null): void {
    const { rising, game } = this;
    const { at } = this.globe;
    const { time } = game;
    const { x: mx, y: my, a, swells } = this;
    const c = Math.cos(a) * swells;
    const s = Math.sin(a) * swells;
    const { floats: f, bytes: b } = ROWS;
    for (let i = rising.first; i < rising.all.length; i++) {
      const it = rising.all[i]!;
      if (!this.waits(it)) continue;
      const { k } = it;
      const own = this.own[k]!;
      const past = time - it.since;
      const late = (own / 255) * RISES.late;
      const u = Math.max(0, Math.min(1, (past - late) / (RISES.takes - RISES.late)));
      const p = u * (0.45 + 0.55 * u);
      // how much of where it was, of the place all of them go over, and of where it is to be
      const was = sq(1 - p);
      const over = 2 * p * (1 - p);
      const is = p * p;
      const fx = this.from[k * 3]!;
      const fy = this.from[k * 3 + 1]!;
      const fz = this.from[k * 3 + 2]!;
      const x = at[k * 3]! * EDGE;
      const y = at[k * 3 + 1]! * EDGE;
      const o = ROWS.n++ * 8;
      f[o] = mx + (fx + it.vx * past) * was + fx * RISES.out * over + (x * c - y * s) * is;
      f[o + 1] = my + (fy + it.vy * past) * was + fy * RISES.out * over + (x * s + y * c) * is;
      f[o + 2] = mz + fz * was + (fz + RISES.up) * over + at[k * 3 + 2]! * EDGE * swells * is;
      f[o + 3] = sizeOf(own);
      f[o + 4] = own + time * 6 * (1 - p);
      f[o + 5] = own * (1 - p) + time * 5 * (1 - p);
      f[o + 6] = 0;
      b[o + 7] = Swarm.paint(tinted(dye, this.m[k]!), own & 3);
    }
  }

  /** The others: up, round it, and down on to their place. */
  private circles(mz: number, dye: Dye | null): void {
    const { circling, game } = this;
    const { at } = this.globe;
    const { time } = game;
    const { x: mx, y: my } = this;
    const way = this.k ? -1 : 1;
    const out = this.r + COMES.out;
    const [tx, ty] = this.tilts;
    const { floats: f, bytes: b } = ROWS;
    for (let i = circling.first; i < circling.all.length; i++) {
      const it = circling.all[i]!;
      if (!this.waits(it)) continue;
      const { k } = it;
      const own = this.own[k]!;
      const u = Math.min(1, (time - it.since) / COMES.takes);
      const on = it.starts + it.round * way * u * (2 - u);
      const c = Math.cos(on);
      const s = Math.sin(on);
      const far = out + ((own % 7) - 3) * 2.4;
      // (each is a smooth step, from 0 to 1)
      const p = Math.min(1, u / 0.42);
      const up = p * p * (3 - 2 * p);
      const q = Math.max(0, (u - 0.52) / 0.48);
      const down = q * q * (3 - 2 * q);
      let wide = it.from + (far - it.from) * up;
      wide += (it.to - wide) * down;
      const fz = this.from[k * 3 + 2]!;
      let z = fz + ((c * tx + s * ty) * far - fz) * up;
      z += (at[k * 3 + 2]! * EDGE - z) * down;
      const o = ROWS.n++ * 8;
      f[o] = mx + c * wide;
      f[o + 1] = my + s * wide;
      f[o + 2] = mz + z;
      f[o + 3] = sizeOf(own);
      f[o + 4] = own + time * 6;
      f[o + 5] = own + time * 5;
      f[o + 6] = 0;
      b[o + 7] = this.gold[k]
        ? Swarm.lit(Swarm.paint(this.m[k]!, own & 3), GILDS.shines)
        : Swarm.paint(tinted(dye, this.m[k]!), own & 3);
    }
  }

  /** How high up its middle is just now. */
  private hangs(): number {
    return this.high + Math.sin(this.game.time * HANGS.beats + this.k * 2) * HANGS.bobs;
  }

  /** Where one is that goes round it along with its belt, so much of a turn ahead of the first of them. */
  moon(ahead: number): Vec3 {
    const [tx, ty] = this.tilts;
    const out = this.r * BELT.out + BELT.more;
    const a = (this.game.time * BELT.turns + ahead * TAU) * (this.k ? -1 : 1);
    const x = Math.cos(a) * out;
    const y = Math.sin(a) * out;
    return [this.x + x, this.y + y, this.hangs() + x * tx + y * ty];
  }

  /** What goes round it for good. */
  private belt(mz: number, dye: Dye | null): void {
    const { time } = this.game;
    const { x: mx, y: my, m, top } = this;
    const n = Math.min(BELT.most, Math.floor(Math.sqrt(this.n) * BELT.each));
    const way = this.k ? -1 : 1;
    const out = this.r * BELT.out + BELT.more;
    const [tx, ty] = this.tilts;
    for (let p = 0; p < BELT.paces; p++) {
      const on = time * BELT.turns * way * (1.1 - ((p + 0.5) / BELT.paces) * 0.2);
      PACES[p * 2] = Math.cos(on);
      PACES[p * 2 + 1] = Math.sin(on);
    }
    const { floats: f, bytes: b } = ROWS;
    for (let i = 0; i < n; i++) {
      const p = BELTED[i * 5]!;
      const w = BELTED[i * 5 + 2]!;
      const far = out + (p - 0.5) * 2 * BELT.wide;
      // where it began, and as far on as its pace has had it since
      const pace = Math.floor(p * BELT.paces) * 2;
      const [bc, bs, pc, ps] = [
        BELTED[i * 5 + 3]!,
        BELTED[i * 5 + 4]!,
        PACES[pace]!,
        PACES[pace + 1]!,
      ];
      const x = (bc * pc - bs * ps) * far;
      const y = (bs * pc + bc * ps) * far;
      const lit = i % BELT.stones > 0;
      const o = ROWS.n++ * 8;
      f[o] = mx + x;
      f[o + 1] = my + y;
      f[o + 2] = mz + x * tx + y * ty + (BELTED[i * 5 + 1]! - 0.5) * 2 * BELT.high;
      f[o + 3] = lit ? 2.4 + w * 1.4 : 2 + sq(w) * 4;
      f[o + 4] = i + time * 2;
      f[o + 5] = i + time * 1.7;
      f[o + 6] = 0;
      b[o + 7] = lit
        ? Swarm.lit(Swarm.paint(this.light, i & 3), GLOWS)
        : Swarm.paint(tinted(dye, m[Math.floor(w * top)]! || M.stone), i & 3);
    }
  }
}

/** What one of them is to be drawn as, laid down here one after another: both write into the same. */
const ROWS = new List();
/** How far round each pace has come, the cosine and the sine of it. */
const PACES = new Float64Array(BELT.paces * 2);
/** So much the lights that go round it shine, of 255. */
const GLOWS = Math.floor(0.6 * 255);

/** What is near to the eye is smaller, down to nothing. */
function shrinks({ n, floats: f }: List, [ex, ey, ez]: Vec3): void {
  for (let o = 0; o < n * 8; o += 8) {
    const x = f[o]! - ex;
    const y = f[o + 1]! - ey;
    const z = f[o + 2]! - ez;
    const far = Math.sqrt(x * x + y * y + z * z);
    const big = f[o + 3]! * Math.min(1, (far - NEARS.near) / NEARS.more);
    f[o + 3] = big > 0.3 ? big : 0;
  }
}

/** Three dice for each that goes round it, and where on its way it begins: the cosine and the sine. */
const BELTED = Float64Array.from({ length: BELT.most * 5 }, (_, i) => {
  const [k, what] = [Math.floor(i / 5), i % 5];
  if (what < 3) return dice(k, what + 1, 7);
  return what === 3 ? Math.cos(k * 2.39996) : Math.sin(k * 2.39996);
});

const smooth = (k: number): number => {
  const t = Math.max(0, Math.min(1, k));
  return t * t * (3 - 2 * t);
};
