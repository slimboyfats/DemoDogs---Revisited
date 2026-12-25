import type { Area } from './area';
import { facing, lit, stretches, TOPS } from './facing';
import { bind, shows, texture, type Program } from './gl';
import type { Mat4, Vec3 } from './math';
import { PASS, type Handle, type Store } from './store';

/** Whoever takes a mesh to draw, where `m` puts it. One that stands upright may lean over by `lx`,
 * `ly` for each block it is high, its foot staying where it is. */
export interface Brush {
  draw(h: Handle, m: Mat4, lx?: number, ly?: number): void;
}

/** The browser's way to take many draws in one call, where it has one. */
export interface Many {
  multiDrawElementsInstancedWEBGL(
    mode: number,
    counts: Int32Array,
    countsAt: number,
    type: number,
    offsets: Int32Array,
    offsetsAt: number,
    instances: Int32Array,
    instancesAt: number,
    draws: number,
  ): void;
}

/** Numbers to a thing that is drawn: three rows of its matrix, and one of its own. */
const FLOATS = 16;
/** Points across the table of things, rows at its head for where each draw's things begin. The
 * shaders count on both. */
const WIDE = 1024;
const HEAD = 2;
const DRAWS = WIDE * HEAD;

/** The mark of what has a hole cut into it, beside the passes it is seen in. */
export const CUT = 128;
/** And of one that is under the ice, or a part of it: that is seen through it, and never in it. */
export const SUNK = 1024;
/** And of one far off that moves by itself: that cannot be put together out of the last pictures. */
export const ROAMS = 2048;
/** And of one near by that moves at times, but not now: that can. */
export const SITS = 4096;
/** All six sides of a block, and the top alone, as `facing` has them. */
export const SIDES = { all: 63, top: TOPS, rest: 63 - TOPS } as const;

/** One more call costs as much as so many rectangles that need not have been drawn. */
const WORTH = 120;
/** Things of one mesh with fewer rectangles than this in all are drawn together, whichever way each
 * of them is turned. */
const SPLIT = 400;
/** So many things of one mesh are put in order one by one, more of them all at once. */
const FEW = 12;
/** More things than there ever are. */
const ROOMY = 1 << 20;
/** And more steps than there are between the nearest of them and the furthest, a page of its own to
 * each lot of so many. */
const PAGED = 1 << 23;
/** The mark of one that is laid down already. */
const DONE = 255;

/** What is told of a thing of which nothing is told. */
export const PLAIN = [1, 1, 1, 0] as const;

/** A run of draws out of one page. */
export interface Run {
  readonly quadTex: WebGLTexture;
  readonly faceTex: WebGLTexture;
  readonly first: number;
  n: number;
}

/** Where a pass is looked at from: the eye's place, or, `far`, only which way it is; `both`: from
 * there and from as far on the other side, east for west. */
export interface From {
  readonly at: Vec3;
  readonly far?: boolean;
  readonly both?: boolean;
  /** Every side, whichever way it looks. */
  readonly all?: boolean;
}

/** Which of the things a pass takes in, as `pick` has it. */
export interface Which {
  readonly cut?: number;
  readonly but?: number;
  readonly sides?: number;
  readonly from?: number;
  readonly to?: number;
  readonly plain?: boolean;
}
const ALL: Which = {};

/** Where on level ground the shadows of some things fall: of each one its middle, and how far it
 * reaches from there along each axis. */
export interface Shades {
  put(x: number, y: number, z: number, w: number, d: number, h: number): void;
  /** The same for something small, `half` a side of it; gives back whether that is anywhere at all. */
  speck(x: number, y: number, z: number, half: number): boolean;
  /** Whether any of them may fall on a thing. */
  any(x: number, y: number, z: number, w: number, d: number, h: number): boolean;
}

/** How many rectangles and calls it came to. */
export interface Tally {
  rectangles: number;
  calls: number;
}

/** Room for so many things that lie as they were made, each a row of the table. */
function levels(n: number): Float32Array {
  const l = new Float32Array(n * FLOATS);
  for (let o = 0; o < l.length; o += FLOATS) l[o] = l[o + 5] = l[o + 10] = 1;
  return l;
}

const paged = (a: Handle, b: Handle): number => a.order - b.order;
const nearer = (a: Handle, b: Handle): number => a.order - b.order || a.near - b.near;

/**
 * Things put together to be drawn: handed over one by one, then picked for each pass, each mesh's
 * one after another, and sent to the graphics chip as one table with a few calls to go with it.
 */
export class Batch implements Brush {
  /** Which passes what is handed over now may be seen in. */
  may: number = PASS.all | PASS.glass;
  /** What the shaders are told of it besides where it is. */
  readonly own = new Float32Array([1, 1, 1, 0]);
  readonly tally: Tally = { rectangles: 0, calls: 0 };

  count = 0;
  private room = 512;
  private things = new Float32Array(this.room * FLOATS);
  /** Its middle and how far it reaches from there. */
  private middles = new Float32Array(this.room * 4);
  /** How far it leans over, for each block it is high. */
  private leans = new Float32Array(this.room * 2);
  private next = new Int32Array(this.room);
  private near = new Float32Array(this.room);
  private mays = new Uint16Array(this.room);
  private seen = new Uint16Array(this.room);
  /** Of one mesh, those that a pass takes in, and which sides each of them shows. */
  private taken = new Int32Array(this.room);
  private shows = new Uint8Array(this.room);
  private keys = new Float64Array(this.room);
  private readonly used: Handle[] = [];
  private readonly other: Handle[] = [];
  // the table as it goes to the chip, and the draws of all the passes
  private table = new Float32Array(WIDE * 4 * (HEAD + 4));
  private readonly tables: { tex: WebGLTexture; rows: number }[] = [];
  private turn = 0;
  private laid = 0;
  private draws = 0;
  private readonly counts = new Int32Array(DRAWS);
  private readonly offsets = new Int32Array(DRAWS);
  private readonly instances = new Int32Array(DRAWS);
  private readonly stretch = new Int32Array(8);
  /** Level ground, all of it the same mesh: the rows of the table for so many squares of it, as they
   * go there. */
  private floor: Handle | null = null;
  private floors = levels(64);
  private flat = 0;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly store: Store,
    private readonly many: Many | null,
    /** Which of the batches that are put together at a time it is. */
    private readonly id: 0 | 1,
  ) {
    for (let i = 0; i < 3; i++) this.tables.push({ tex: texture(gl, gl.NEAREST), rows: 0 });
  }

  /** The table as it was last sent. */
  get tex(): WebGLTexture {
    return this.tables[this.turn]!.tex;
  }

  /** Whether there is hardly any room left for more draws: time to send what there is. */
  get full(): boolean {
    return this.draws > DRAWS / 2;
  }

  draw(h: Handle, m: Mat4, lx = 0, ly = 0): void {
    if (h.glass) this.draw(h.glass, m, lx, ly);
    if (!h.count) return;
    const { heads } = h;
    const { id } = this;
    if (heads[id]! < 0) {
      this.used.push(h);
      h.seen = h.passes;
    }
    const i = this.count++;
    if (i === this.room) this.grow();
    this.next[i] = heads[id]!;
    heads[id] = i;
    const t = this.things;
    const o = i * FLOATS;
    const { middle } = h;
    const a = middle[0];
    const b = middle[1];
    const c = middle[2];
    const m0 = (t[o] = m[0]!);
    const m4 = (t[o + 1] = m[4]!);
    const m10 = (t[o + 10] = m[10]!);
    const m8 = (t[o + 2] = m[8]! + lx * m10);
    const m12 = (t[o + 3] = m[12]!);
    const m1 = (t[o + 4] = m[1]!);
    const m5 = (t[o + 5] = m[5]!);
    const m9 = (t[o + 6] = m[9]! + ly * m10);
    const m13 = (t[o + 7] = m[13]!);
    const m2 = (t[o + 8] = m[2]!);
    const m6 = (t[o + 9] = m[6]!);
    const m14 = (t[o + 11] = m[14]!);
    const { own } = this;
    t[o + 12] = own[0]!;
    t[o + 13] = own[1]!;
    t[o + 14] = own[2]!;
    t[o + 15] = own[3]!;
    const k = i * 4;
    const l = this.middles;
    l[k] = m0 * a + m4 * b + m8 * c + m12;
    l[k + 1] = m1 * a + m5 * b + m9 * c + m13;
    l[k + 2] = m2 * a + m6 * b + m10 * c + m14;
    let big = m0 * m0 + m1 * m1 + m2 * m2;
    const wide = m4 * m4 + m5 * m5 + m6 * m6;
    const high = m8 * m8 + m9 * m9 + m10 * m10;
    if (wide > big) big = wide;
    if (high > big) big = high;
    l[k + 3] = h.reach * Math.sqrt(big) * (1 + Math.abs(lx) + Math.abs(ly));
    this.leans[i * 2] = lx;
    this.leans[i * 2 + 1] = ly;
    this.mays[i] = this.may;
  }

  /**
   * A square of ground that is as level as a table, on page `own` of what is painted. Nearly all of
   * an arena is made of those, and none of them ever stands before another: so they need not be
   * looked over and put in order one by one with all else. Whoever hands one over has seen to it that
   * it is in the picture. Whether it is such a one: else it is to be drawn like anything.
   */
  level(h: Handle, x: number, y: number, z: number, own: number): boolean {
    if (h.count !== 1 || h.glass || (this.floor && this.floor !== h)) return false;
    this.floor = h;
    const o = this.flat++ * FLOATS;
    if (o === this.floors.length) {
      const more = levels(this.flat * 2);
      more.set(this.floors);
      this.floors = more;
    }
    const l = this.floors;
    l[o + 3] = l[o + 12] = x;
    l[o + 7] = l[o + 13] = y;
    l[o + 11] = z;
    l[o + 14] = 0;
    l[o + 15] = own;
    return true;
  }

  /** The draw of all of those, with others. */
  levels(runs: Run[]): void {
    const { floor, flat } = this;
    if (!floor) return;
    const on = (HEAD * WIDE + this.laid * (FLOATS / 4)) * 4;
    const much = flat * FLOATS;
    while (on + much > this.table.length) this.lengthen(this.table.length * 2);
    this.table.set(this.floors.subarray(0, much), on);
    const first = this.laid;
    this.laid += flat;
    this.call(runs, floor, TOPS, first, false);
  }

  private grow(): void {
    this.room *= 2;
    const more = <T extends Float32Array | Int32Array | Uint16Array | Uint8Array>(
      was: T,
      each: number,
    ): T => {
      const all = new (was.constructor as new (n: number) => T)(this.room * each);
      all.set(was);
      return all;
    };
    this.things = more(this.things, FLOATS);
    this.middles = more(this.middles, 4);
    this.leans = more(this.leans, 2);
    this.next = more(this.next, 1);
    this.near = more(this.near, 1);
    this.mays = more(this.mays, 1);
    this.seen = more(this.seen, 1);
    this.taken = more(this.taken, 1);
    this.shows = more(this.shows, 1);
    this.keys = new Float64Array(this.room);
  }

  /** Nothing of a mesh is drawn after all: it is about to go. */
  forget(h: Handle): void {
    if (h === this.floor) {
      this.floor = null;
      this.flat = 0;
    }
    if (h.heads[this.id]! < 0) return;
    h.heads[this.id] = -1;
    this.used.splice(this.used.indexOf(h), 1);
  }

  /** Forget all that was handed over: more may come, for another pass. */
  clear(): void {
    for (const h of this.used) h.heads[this.id] = -1;
    this.used.length = this.count = this.flat = 0;
    this.floor = null;
  }

  /**
   * Which passes each thing is seen in: the picture, by the planes that shut it in, and the sun's
   * map, by where its shadow falls. What only throws its shadow outside the picture is left out.
   */
  look(planes: Float64Array, sun: Vec3, below: number): void {
    const { middles: l, mays, seen, count } = this;
    const [ux, uy, uz] = sun;
    for (let i = 0, k = 0; i < count; i++, k += 4) {
      const x = l[k]!;
      const y = l[k + 1]!;
      const z = l[k + 2]!;
      const far = l[k + 3]!;
      // the way its shadow falls, down to the ground: it only counts if that comes into the picture
      const down = Math.max(z + below, 0) / uz;
      let bits = 0xffff;
      for (let p = 0; p < 20; p += 4) {
        const a = planes[p]!;
        const b = planes[p + 1]!;
        const c = planes[p + 2]!;
        const d = a * x + b * y + c * z + planes[p + 3]!;
        if (d >= -far) continue;
        bits &= PASS.sun | CUT;
        if (d - (a * ux + b * uy + c * uz) * down < -far) bits = 0;
      }
      seen[i] = bits & mays[i]!;
    }
  }

  /** Which of the things stand over a stretch of the ground, or have their shadows fall there, that
   * going so far to both sides for each block of height: seen in `pass`, and in no other. */
  over(pass: number, { x0, y0, x1, y1 }: Area, sx: number, sy: number): void {
    const { things: t, middles: l, seen, id } = this;
    for (const h of this.used) {
      const [a, b, c] = h.middle;
      for (let i = h.heads[id]!; i >= 0; i = this.next[i]!) {
        const o = i * FLOATS;
        const ex = Math.abs(t[o]!) * a + Math.abs(t[o + 1]!) * b + Math.abs(t[o + 2]!) * c;
        const ey = Math.abs(t[o + 4]!) * a + Math.abs(t[o + 5]!) * b + Math.abs(t[o + 6]!) * c;
        const ez = Math.abs(t[o + 8]!) * a + Math.abs(t[o + 9]!) * b + Math.abs(t[o + 10]!) * c;
        const x = l[i * 4]! - l[i * 4 + 2]! * sx;
        const y = l[i * 4 + 1]! - l[i * 4 + 2]! * sy;
        const wide = ex + ez * Math.abs(sx);
        const deep = ey + ez * Math.abs(sy);
        const there = x + wide > x0 && x - wide < x1 && y + deep > y0 && y - deep < y1;
        seen[i] = there ? pass : 0;
      }
    }
  }

  /** All of them are seen in some passes, wherever they are. */
  all(passes: number): void {
    this.seen.fill(passes, 0, this.count);
  }

  /**
   * Mark in a grid where the shadows fall of all that is seen in `pass`, then tell each thing that
   * is seen in `of` whether any may fall on it: 1 or 0, as the second of its own numbers; a square
   * of the ground, as the third.
   */
  shaded(pass: number, of: number, g: Shades): void {
    const { things: t, middles: l, seen, next, used, id } = this;
    for (let turn = 0; turn < 2; turn++) {
      const bits = turn ? of : pass;
      for (const h of used) {
        if (!(h.seen & bits)) continue;
        const { middle } = h;
        const a = middle[0];
        const b = middle[1];
        const c = middle[2];
        for (let i = h.heads[id]!; i >= 0; i = next[i]!) {
          const is = seen[i]! & bits;
          if (!is) continue;
          const o = i * FLOATS;
          const w = Math.abs(t[o]!) * a + Math.abs(t[o + 1]!) * b + Math.abs(t[o + 2]!) * c;
          const d = Math.abs(t[o + 4]!) * a + Math.abs(t[o + 5]!) * b + Math.abs(t[o + 6]!) * c;
          const u = Math.abs(t[o + 8]!) * a + Math.abs(t[o + 9]!) * b + Math.abs(t[o + 10]!) * c;
          const x = l[i * 4]!;
          const y = l[i * 4 + 1]!;
          const z = l[i * 4 + 2]!;
          if (!turn) g.put(x, y, z, w, d, u);
          else t[o + (is & PASS.back ? 14 : 13)] = g.any(x, y, z, w, d, u) ? 1 : 0;
        }
      }
    }
    const { floor, floors } = this;
    if (!floor || !(of & PASS.back)) return;
    const [a, b, c] = floor.middle;
    for (let o = 0; o < this.flat * FLOATS; o += FLOATS) {
      const [x, y, z] = [floors[o + 3]!, floors[o + 7]!, floors[o + 11]!];
      floors[o + 14] = g.any(x + a, y + b, z + c, a, b, c) ? 1 : 0;
    }
  }

  /** Put them in order, those nearest to the eye first: what they hide need not be lit then. What
   * is seen in no pass, as `look` found out, is forgotten. */
  sort(eye: Vec3, way: Vec3): void {
    const { used, middles: l, next, near, seen, id, keys, other } = this;
    const [wx, wy, wz] = way;
    const off = eye[0] * wx + eye[1] * wy + eye[2] * wz;
    let n = 0;
    for (const h of used) {
      let head = -1;
      let least = Infinity;
      let most = -Infinity;
      let bits = 0;
      let many = 0;
      for (let i = h.heads[id]!; i >= 0;) {
        const after = next[i]!;
        if (seen[i]) {
          bits |= seen[i]!;
          const k = i * 4;
          const d = l[k]! * wx + l[k + 1]! * wy + l[k + 2]! * wz - off;
          near[i] = d;
          if (near[i]! > most) most = near[i]!;
          if (near[i]! < least) least = near[i]!;
          keys[many++] = i;
          if (many > FEW) {
            // no matter where: a lot of them are put in order at the end
            next[i] = head;
            head = i;
          } else if (head < 0 || d <= near[head]!) {
            next[i] = head;
            head = i;
          } else {
            let p = head;
            while (next[p]! >= 0 && near[next[p]!]! < d) p = next[p]!;
            next[i] = next[p]!;
            next[p] = i;
          }
        }
        i = after;
      }
      if (many > FEW) head = this.order(many);
      h.heads[id] = head;
      if (head < 0) continue;
      h.near = least;
      h.most = most;
      h.seen = bits;
      used[n++] = h;
    }
    used.length = n;
    // those that share a page side by side, and of those the nearest first
    if (keys.length < n) return void used.sort(nearer);
    for (let k = 0; k < n; k++) {
      const h = used[k]!;
      keys[k] = (h.order * PAGED + Math.round((h.near + 1e5) * 16)) * ROOMY + k;
      other[k] = h;
    }
    const sorted = keys.subarray(0, n).sort();
    for (let k = 0; k < n; k++) used[k] = other[sorted[k]! % ROOMY]!;
    other.length = 0;
  }

  /** Put so many things in order whose numbers are in `keys`, and tie them together: the first. */
  private order(n: number): number {
    const { keys, near, next } = this;
    // how near each is and then its number, as one
    for (let k = 0; k < n; k++) {
      const i = keys[k]!;
      keys[k] = Math.round((near[i]! + 1e5) * 32) * ROOMY + i;
    }
    const l = keys.subarray(0, n).sort();
    let after = -1;
    for (let k = n - 1; k >= 0; k--) {
      const i = l[k]! % ROOMY;
      next[i] = after;
      after = i;
    }
    return after;
  }

  /** The same without an eye: only those that share a page side by side. */
  group(): void {
    this.used.sort(paged);
  }

  /**
   * The draws of one pass: what of the things it takes in, those with a hole in them (`CUT`) or the
   * others, each mesh's one after another in the table, those out of one page together. Only those
   * `sides` of them, and only what is no nearer to the eye than `from` and nearer than `to`; `but`:
   * those that bear this mark are left out; `plain`: what each was told of itself is.
   */
  pick(pass: number, from: From, how: Which = ALL): Run[] {
    const { used, middles: l, things: t, leans, next, near, seen, taken, shows, id } = this;
    const { far = false, both = false, all = false } = from;
    const [ex, ey, ez] = from.at;
    const {
      cut = 0,
      but = 0,
      sides = 63,
      from: least = -Infinity,
      to = Infinity,
      plain = false,
    } = how;
    const runs: Run[] = [];
    const every = least === -Infinity && to === Infinity;
    const mask = pass | CUT | but;
    const is = pass | cut;
    for (const h of used) {
      if (!(h.passes & h.seen & pass) || (cut && !(h.seen & cut))) continue;
      if (!every && (h.most < least || h.near >= to)) continue;
      const { middle } = h;
      let n = 0;
      let any = 0;
      for (let i = h.heads[id]!; i >= 0; i = next[i]!) {
        if ((seen[i]! & mask) !== is) continue;
        if (!every) {
          const off = near[i]!;
          if (off < least) continue;
          if (off >= to) continue;
        }
        let bits = 63;
        if (!all) {
          const o = i * FLOATS;
          // to one that leans it is as if the eye had moved over the other way
          const lx = leans[i * 2]!;
          const ly = leans[i * 2 + 1]!;
          if (far) {
            bits = lit(t, o, ex - lx * ez, ey - ly * ez, ez);
            if (both) bits |= lit(t, o, -ex - lx * ez, ey - ly * ez, ez);
          } else {
            const k = i * 4;
            const z = ez - l[k + 2]!;
            bits = facing(t, o, middle, ex - l[k]! - lx * z, ey - l[k + 1]! - ly * z, z);
          }
        }
        taken[n] = i;
        shows[n++] = bits &= sides;
        any |= bits;
      }
      if (!n) continue;
      // those turned another way show other sides: each lot by itself, if that saves anything
      if (n === 1 || n * h.count < SPLIT) {
        const first = this.laid;
        for (let j = 0; j < n; j++) this.lay(taken[j]! * FLOATS, plain);
        this.call(runs, h, any, first, sides === SIDES.all);
        continue;
      }
      for (let i = 0; i < n; i++) {
        const bits = shows[i]!;
        if (bits === DONE) continue;
        const first = this.laid;
        for (let j = i; j < n; j++) {
          if (shows[j] !== bits) continue;
          shows[j] = DONE;
          this.lay(taken[j]! * FLOATS, plain);
        }
        this.call(runs, h, bits, first, sides === SIDES.all);
      }
    }
    return runs;
  }

  /** One more thing at the end of the table. */
  private lay(o: number, plain: boolean): void {
    const on = (HEAD * WIDE + this.laid++ * (FLOATS / 4)) * 4;
    if (on + FLOATS > this.table.length) this.lengthen(this.table.length * 2);
    const { table, things: t } = this;
    for (let j = 0; j < FLOATS; j++) table[on + j] = t[o + j]!;
    if (!plain) return;
    table[on + 12] = table[on + 13] = table[on + 14] = 1;
    table[on + 15] = 0;
  }

  /** The draws of a mesh for all that was laid down since `first`: some of its sides. */
  private call(runs: Run[], h: Handle, bits: number, first: number, loose: boolean): void {
    const { stretch, tally } = this;
    const n = this.laid - first;
    const parts = stretches(h.sides, bits, stretch, loose ? WORTH / n : 0);
    const { quadTex, faceTex } = h.page;
    let run = runs[runs.length - 1];
    if (run?.quadTex !== quadTex) runs.push((run = { quadTex, faceTex, first: this.draws, n: 0 }));
    for (let i = 0; i < parts && this.draws < DRAWS; i++) {
      const d = this.draws++;
      const much = stretch[i * 2 + 1]!;
      this.table[d * 4] = first;
      this.offsets[d] = (h.first + stretch[i * 2]!) * 24;
      this.counts[d] = much * 6;
      this.instances[d] = n;
      tally.rectangles += much * n;
      run!.n++;
    }
  }

  private lengthen(to: number): void {
    const more = new Float32Array(to);
    more.set(this.table);
    this.table = more;
  }

  /** The table of what was picked to the chip, on a unit: three by turns, as it may still read the
   * last. The next that is picked goes into another. */
  send(unit: number): void {
    const { gl } = this;
    this.turn = (this.turn + 1) % 3;
    const t = this.tables[this.turn]!;
    bind(gl, unit, t.tex);
    const rows = HEAD + Math.ceil(this.laid / (WIDE / 4));
    if (t.rows < rows) {
      t.rows = Math.max(rows + 4, t.rows * 2);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, WIDE, t.rows, 0, gl.RGBA, gl.FLOAT, null);
    }
    if (this.table.length < rows * WIDE * 4) this.lengthen(rows * WIDE * 4);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WIDE, rows, gl.RGBA, gl.FLOAT, this.table);
    this.laid = this.draws = 0;
  }

  /** Draw what was picked, with a program that is at work already. */
  run(p: Program, runs: readonly Run[], quads: number, faces: number): void {
    if (!runs.length) return;
    const { gl, many, tally } = this;
    gl.bindVertexArray(this.store.corners());
    for (const { quadTex, faceTex, first, n } of runs) {
      shows(gl, quads, quadTex);
      shows(gl, faces, faceTex);
      if (many) {
        gl.uniform1i(p.u('u_draws'), first);
        many.multiDrawElementsInstancedWEBGL(
          gl.TRIANGLES,
          this.counts,
          first,
          gl.UNSIGNED_INT,
          this.offsets,
          first,
          this.instances,
          first,
          n,
        );
        tally.calls++;
        continue;
      }
      gl.uniform1i(p.u('u_draws'), 0);
      for (let d = first; d < first + n; d++) {
        gl.uniform1i(p.u('u_draw'), d);
        gl.drawElementsInstanced(
          gl.TRIANGLES,
          this.counts[d]!,
          gl.UNSIGNED_INT,
          this.offsets[d]!,
          this.instances[d]!,
        );
        tally.calls++;
      }
    }
    gl.bindVertexArray(null);
  }
}
