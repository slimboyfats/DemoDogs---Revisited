import { THINGS, WHOSE, WIDE, type Batch, type Call } from './batch';
import { around, stretches } from './facing';
import { bind, texture } from './gl';
import type { Mat4, Vec3 } from './math';
import { RUN, type Handle, type Page } from './store';

/** The table of where things stand is as broad as that of a picture (engine/batch.ts), and there is room for
 * so many of them: a run says whose it is with twelve bits. */
const MOST = 4096;
const FLOATS = 16;
/** A run says as well how many of a thing's own blocks go to one of its picture, in quarters. */
const QUARTERS = 4;

/** What there is to see of a thing is worked out anew once the eye has gone so much of the way to it from
 * where it was, or so far where that is more. */
const ROOM = { much: 1 / 16, least: 8 } as const;

/** Runs that are no longer than this go in a call of their own: a chip goes through the corners of all of
 * a run, as long as the longest of its call, whether they are there or not. */
const SHORT = RUN / 2;

/** What is nearer goes first, for what it hides: in steps of so many blocks. */
const STEP = 400;
const STEPS = 8;

/** So many new ones are told of one by one, more of them by whole rows of the table. */
const FEW = 8;

/** What a thing is from afar, as `Afar` in world/solid.ts has it: its pictures in bigger and bigger blocks. */
type Looks = readonly { readonly size: number; readonly n: number; readonly h: Handle }[];

/** Some runs of one thing that go in the same call: those of one mesh that are short, or the others. */
interface Part {
  h: Handle;
  /** Which call that is: two to a page, first the one for those that are long. */
  lot: number;
  from: number;
  n: number;
  long: number;
  /** How many rectangles they are. */
  much: number;
}

/** What goes in one call. */
interface Lot {
  readonly page: Page;
  /** Its number. */
  readonly k: number;
  /** How many runs there are of each step, and then where the next one of that goes. */
  readonly at: Int32Array;
  long: number;
}

const stretch = new Int32Array(8);

/**
 * Something that stands where it stands, and what there is to draw of it as it is seen from afar. That
 * holds until it looks another way, or the eye has gone some of the way to it.
 */
export class Site {
  readonly parts: Part[] = [];
  /** How many of those parts hold. */
  n = 0;
  runs = new Float32Array(16);
  /** What of it one sees through, and how many of its own blocks go to one of that along each side: that is
   * drawn with all other glass (`Renderer.glazes`). */
  glass: { readonly h: Handle; readonly n: number } | null = null;
  /** How near it was. */
  step = 0;
  /** What it was worked out from: its picture and those of it from afar as they were; for blocks bigger
   * than `over` and no bigger than `to`; and where the eye was, and how far off that it may be. */
  private h: Handle | null = null;
  private looks: Looks | null = null;
  private over = 0;
  private to = 0;
  private readonly eye: [number, number, number] = [0, 0, 0];
  private room = 0;
  private many = 0;

  constructor(
    /** Its place in the table. */
    readonly at: number,
    private readonly m: Mat4,
  ) {}

  /** Whether what was worked out is right for these pictures of it, from there, where blocks may be so big. */
  holds(h: Handle, looks: Looks | null, least: number, eye: Vec3): boolean {
    if (h !== this.h || looks !== this.looks || least <= this.over || least > this.to) return false;
    const { eye: was, room } = this;
    const x = eye[0] - was[0];
    const y = eye[1] - was[1];
    const z = eye[2] - was[2];
    return x * x + y * y + z * z < room * room;
  }

  /** Forget what there was of it: these are its pictures now, its middle is at `x`, `y`, `z`, and the eye there. */
  begins(h: Handle, looks: Looks | null, x: number, y: number, z: number, eye: Vec3): void {
    this.h = h;
    this.looks = looks;
    this.over = -1;
    this.to = Infinity;
    this.n = this.many = 0;
    this.glass = null;
    for (let i = 0; i < 3; i++) this.eye[i] = eye[i]!;
    const off = Math.hypot(x - eye[0], y - eye[1], z - eye[2]);
    this.room = Math.max(off * ROOM.much, ROOM.least);
    this.step = Math.min(STEPS - 1, Math.floor(off / STEP));
  }

  /** What there is of it holds only where blocks may be bigger than `over` and no bigger than `to`. */
  within(over: number, to: number): void {
    if (over > this.over) this.over = over;
    if (to < this.to) this.to = to;
  }

  /** It is drawn as the first of these whose blocks are as big as they may be. */
  as(looks: Looks, least: number): void {
    const last = looks.length - 1;
    let k = 0;
    while (k < last && looks[k]!.size < least) k++;
    this.within(k ? looks[k - 1]!.size : -1, k < last ? looks[k]!.size : Infinity);
    this.shows(looks[k]!.h, looks[k]!.n);
  }

  /** It is drawn as that, `n` of its own blocks to one of those along each side: the sides of it one may see
   * from about there. */
  shows(h: Handle, n: number): void {
    if (h.glass) this.glass = { h: h.glass, n };
    if (!h.count) return;
    const bits = around(this.m, n, h.middle, this.eye, this.room);
    const many = stretches(h.sides, bits, stretch, RUN);
    const whose = (this.at * WHOSE + n * QUARTERS) * WHOSE;
    for (let turn = 0; turn < 2; turn++) {
      const from = this.many;
      let long = 0;
      let much = 0;
      for (let p = 0; p < many; p++) {
        let q = h.first + stretch[p * 2]!;
        for (const to = q + stretch[p * 2 + 1]!; q < to; q += RUN) {
          const l = Math.min(to - q, RUN);
          if (l > SHORT === turn > 0) continue;
          this.run(q, whose + l);
          long = Math.max(long, l);
          much += l;
        }
      }
      if (!much) continue;
      const part = { h, lot: h.page.id * 2 + turn, from, n: this.many - from, long, much };
      const was = this.parts[this.n++];
      if (was) Object.assign(was, part);
      else this.parts.push(part);
    }
  }

  private run(first: number, word: number): void {
    const o = this.many++ * 2;
    if (o === this.runs.length) {
      const more = new Float32Array(o * 2);
      more.set(this.runs);
      this.runs = more;
    }
    this.runs[o] = first;
    this.runs[o + 1] = word;
  }

  /** A mesh is no more: nothing of it is drawn. */
  forget(h: Handle): void {
    for (let k = 0; k < this.n; k++) if (this.parts[k]!.h === h) this.parts[k]!.n = 0;
    if (this.glass?.h === h) this.glass = null;
  }
}

/**
 * All that stands far off. There are some hundreds of such things in a picture of an arena, and next to
 * nothing about them changes from one picture to the next: so where each of them stands is told to the
 * chip once, and what there is to draw of it (`Site`) is worked out only now and then. All that is left to do in
 * a picture is to put the runs of those that are in it one after another.
 */
export class Sites {
  private readonly tex: WebGLTexture;
  /** Where each stands, as it goes to the chip: the three rows of its matrix, and one that is nothing. */
  private readonly rows = new Float32Array(MOST * FLOATS);
  private next = 0;
  private readonly left: number[] = [];
  /** The places the chip has not heard of yet. */
  private readonly fresh: number[] = [];
  private readonly seen: Site[] = [];
  private n = 0;
  /** What there is to be called, by page: those of the pages of what is only far off come last. */
  private readonly lots: Lot[] = [];
  private readonly inOrder: Lot[] = [];

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly unit: number,
  ) {
    this.tex = texture(gl, gl.NEAREST);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, WIDE, MOST / THINGS);
  }

  /** A place for something that stands where `m` puts it for good; null where there is none left. */
  of(m: Mat4): Site | null {
    const at = this.left.pop() ?? (this.next < MOST ? this.next++ : -1);
    if (at < 0) return null;
    const { rows } = this;
    for (let row = 0, o = at * FLOATS; row < 3; row++)
      for (let i = 0; i < 4; i++) rows[o++] = m[i * 4 + row]!;
    this.fresh.push(at);
    return new Site(at, m);
  }

  /** It does not stand there any more. */
  gives(site: Site): void {
    this.left.push(site.at);
    for (let i = 0; i < this.n; i++) if (this.seen[i] === site) this.seen[i]!.n = 0;
    if (!this.n) this.seen.length = 0;
  }

  /** It is in the picture. */
  put(site: Site): void {
    this.seen[this.n++] = site;
  }

  /** A mesh is about to go: nothing of it is drawn after all. */
  forget(h: Handle): void {
    for (let i = 0; i < this.n; i++) this.seen[i]!.forget(h);
  }

  /** Nothing is in the picture. */
  clear(): void {
    this.n = 0;
  }

  /** The calls for all that is in the picture, the runs being put with those that `all` has picked. */
  calls(all: Batch): Call[] {
    const { seen, n, lots, inOrder } = this;
    for (const l of inOrder) {
      l.at.fill(0);
      l.long = 0;
    }
    for (let i = 0; i < n; i++) {
      const { parts, n: many, step } = seen[i]!;
      for (let k = 0; k < many; k++) {
        const p = parts[k]!;
        const l = this.lots[p.lot] ?? this.lot(p);
        l.at[step]! += p.n;
        if (p.long > l.long) l.long = p.long;
        all.tally.rectangles += p.much;
      }
    }
    const calls: Call[] = [];
    for (const { page, at, long } of inOrder) {
      let many = 0;
      for (let s = 0; s < STEPS; s++) many += at[s]!;
      if (!many) continue;
      const call = all.reserves(page, many, long);
      calls.push(call);
      for (let s = 0, to = call.first; s < STEPS; s++) {
        const here = at[s]!;
        at[s] = to;
        to += here;
      }
    }
    for (let i = 0; i < n; i++) {
      const { parts, n: many, step, runs } = seen[i]!;
      for (let k = 0; k < many; k++) {
        const p = parts[k]!;
        const { at } = lots[p.lot]!;
        all.fills(at[step]!, runs, p.from, p.n);
        at[step]! += p.n;
      }
    }
    return calls;
  }

  /** The first of a call there was none of before. */
  private lot({ h: { page }, lot: k }: Part): Lot {
    const l = { page, k, at: new Int32Array(STEPS), long: 0 };
    this.lots[k] = l;
    this.inOrder.push(l);
    const place = ({ page, k }: Lot): number => (page.far ? 1e6 : 0) + k;
    this.inOrder.sort((a, b) => place(a) - place(b));
    return l;
  }

  /** Tell the chip where those stand it has not heard of, and give back the table. */
  send(): WebGLTexture {
    const { gl, fresh, rows, tex } = this;
    if (!fresh.length) return tex;
    bind(gl, this.unit, tex);
    const tell = (at: number, w: number, h: number): void => {
      const [x, y] = [(at % THINGS) * 4, Math.floor(at / THINGS)];
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.FLOAT, rows, at * FLOATS);
    };
    if (fresh.length <= FEW) for (const at of fresh) tell(at, 4, 1);
    else {
      let from = MOST;
      let to = 0;
      for (const at of fresh) {
        from = Math.min(from, Math.floor(at / THINGS));
        to = Math.max(to, Math.floor(at / THINGS) + 1);
      }
      tell(from * THINGS, WIDE, to - from);
    }
    fresh.length = 0;
    return tex;
  }
}
