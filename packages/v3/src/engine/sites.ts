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

/** What is kept of each thing for the next picture is a row of so many numbers, as looking for those in some
 * hundreds of small objects all over the place takes far longer than what is done with them. First comes how
 * near it is (in steps), how many parts there are of it, and of how many rectangles. */
const KEPT = 32;
const [NEAR, MANY, MUCH, HEAD] = [0, 1, 2, 4] as const;
/** Then its parts: some runs of one mesh that go in the same call, those that are short or the others. Of each it
 * is told in which call it goes (two to a page, first the one for those that are long), where in the list its runs
 * begin, how many there are and how long the longest is. There are no more of them than there is room for: a thing,
 * its glass and those who sit on it come to six. */
const PART = 4;
const [LOT, FROM, RUNS, LONG] = [0, 1, 2, 3] as const;
/** And how long all that holds is in another list: for blocks that may be bigger than the first of these
 * numbers and no bigger than the second, and for an eye that is not so far (squared) from where it was. */
const HOLDS = 6;
const [OVER, UP_TO, EYE, SO_FAR] = [0, 1, 2, 5] as const;

/** What a thing is from afar, as `Afar` in world/solid.ts has it: its pictures in bigger and bigger blocks. */
type Looks = readonly { readonly size: number; readonly n: number; readonly h: Handle }[];

const stretch = new Int32Array(8);

/** The lists of all of them, for so many things and runs. */
class Lists {
  /** `KEPT` numbers to a thing. */
  kept = new Int32Array(0);
  /** `HOLDS` to one. */
  holds = new Float64Array(0);
  /** Two to a run, as they go to the chip: its first rectangle, and whose it is and how many there are. */
  runs = new Float32Array(1 << 13);
  /** How many runs there are in there, those of things that were worked out anew since among them. */
  end = 0;
  private spare = new Float32Array(1 << 13);

  /** Have room for the `at`th thing. */
  has(at: number): void {
    const n = this.holds.length / HOLDS;
    if (at < n) return;
    const more = Math.max(256, n * 2);
    const { kept, holds } = this;
    this.kept = new Int32Array(more * KEPT);
    this.kept.set(kept);
    this.holds = new Float64Array(more * HOLDS);
    this.holds.set(holds);
  }

  /** Have room for so many runs more: where it runs out, those nobody needs any more are left out, and the list is
   * made longer if it is still not half empty then. */
  fits(more: number): void {
    const { kept, runs, end } = this;
    if ((end + more) * 2 <= runs.length) return;
    let { spare: to } = this;
    let all = more;
    for (let o = 0; o < kept.length; o += KEPT)
      for (let k = o + HEAD, last = k + kept[o + MANY]! * PART; k < last; k += PART)
        all += kept[k + RUNS]!;
    let { length } = to;
    while (all * 4 > length) length *= 2;
    if (length > to.length) to = new Float32Array(length);
    let at = 0;
    for (let o = 0; o < kept.length; o += KEPT)
      for (let k = o + HEAD, last = k + kept[o + MANY]! * PART; k < last; k += PART) {
        const from = kept[k + FROM]! * 2;
        const n = kept[k + RUNS]!;
        for (let i = 0; i < n * 2; i++) to[at * 2 + i] = runs[from + i]!;
        kept[k + FROM] = at;
        at += n;
      }
    this.spare = runs.length === to.length ? runs : new Float32Array(to.length);
    this.runs = to;
    this.end = at;
  }

  /** One run more. */
  add(first: number, word: number): void {
    const o = this.end++ * 2;
    this.runs[o] = first;
    this.runs[o + 1] = word;
  }
}

/**
 * Something that stands where it stands, and what there is to draw of it as it is seen from afar. That
 * holds until it looks another way, or the eye has gone some of the way to it.
 */
export class Site {
  /** What of it one sees through, and how many of its own blocks go to one of that along each side: that is
   * drawn with all other glass (`Renderer.glazes`). */
  glass: { readonly h: Handle; readonly n: number } | null = null;
  /** What it was worked out from: its picture, and those of it from afar. */
  private h: Handle | null = null;
  private looks: Looks | null = null;

  constructor(
    /** Its place in the table. */
    readonly at: number,
    private readonly m: Mat4,
    private readonly lists: Lists,
    /** Told of each call something of it goes in, before it does. */
    private readonly goes: (page: Page, lot: number) => void,
  ) {
    lists.has(at);
    lists.kept.fill(0, at * KEPT, (at + 1) * KEPT);
  }

  /** Whether what was worked out is right for these pictures of it, from there, where blocks may be so big. */
  holds(h: Handle, looks: Looks | null, least: number, eye: Vec3): boolean {
    if (h !== this.h || looks !== this.looks) return false;
    const l = this.lists.holds;
    const o = this.at * HOLDS;
    if (least <= l[o + OVER]! || least > l[o + UP_TO]!) return false;
    const x = eye[0] - l[o + EYE]!;
    const y = eye[1] - l[o + EYE + 1]!;
    const z = eye[2] - l[o + EYE + 2]!;
    return x * x + y * y + z * z < l[o + SO_FAR]!;
  }

  /** Forget what there was of it: these are its pictures now, its middle is at `x`, `y`, `z`, and the eye there. */
  begins(h: Handle, looks: Looks | null, x: number, y: number, z: number, eye: Vec3): void {
    this.h = h;
    this.looks = looks;
    this.glass = null;
    const { holds, kept } = this.lists;
    const off = Math.hypot(x - eye[0], y - eye[1], z - eye[2]);
    const room = Math.max(off * ROOM.much, ROOM.least);
    const o = this.at * HOLDS;
    holds[o + OVER] = -1;
    holds[o + UP_TO] = Infinity;
    for (let i = 0; i < 3; i++) holds[o + EYE + i] = eye[i]!;
    holds[o + SO_FAR] = room * room;
    const k = this.at * KEPT;
    kept[k + NEAR] = Math.min(STEPS - 1, Math.floor(off / STEP));
    kept[k + MANY] = kept[k + MUCH] = 0;
  }

  /** What there is of it holds only where blocks may be bigger than `over` and no bigger than `to`. */
  within(over: number, to: number): void {
    const l = this.lists.holds;
    const o = this.at * HOLDS;
    if (over > l[o + OVER]!) l[o + OVER] = over;
    if (to < l[o + UP_TO]!) l[o + UP_TO] = to;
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
    const { lists, at } = this;
    const { holds } = lists;
    const o = at * HOLDS;
    const eye: Vec3 = [holds[o + EYE]!, holds[o + EYE + 1]!, holds[o + EYE + 2]!];
    const bits = around(this.m, n, h.middle, eye, Math.sqrt(holds[o + SO_FAR]!));
    const many = stretches(h.sides, bits, stretch, RUN);
    let most = 0;
    for (let p = 0; p < many; p++) most += Math.ceil(stretch[p * 2 + 1]! / RUN);
    lists.fits(most);
    const { kept } = lists;
    const k = at * KEPT;
    const whose = (at * WHOSE + n * QUARTERS) * WHOSE;
    for (let turn = 0; turn < 2; turn++) {
      const from = lists.end;
      let long = 0;
      let much = 0;
      for (let p = 0; p < many; p++) {
        let q = h.first + stretch[p * 2]!;
        for (const to = q + stretch[p * 2 + 1]!; q < to; q += RUN) {
          const l = Math.min(to - q, RUN);
          if (l > SHORT === turn > 0) continue;
          lists.add(q, whose + l);
          long = Math.max(long, l);
          much += l;
        }
      }
      if (!much) continue;
      const part = k + HEAD + kept[k + MANY]! * PART;
      if (part === k + KEPT) throw new Error('too many parts of one thing');
      const lot = h.page.id * 2 + turn;
      this.goes(h.page, lot);
      kept[part + LOT] = lot;
      kept[part + FROM] = from;
      kept[part + RUNS] = lists.end - from;
      kept[part + LONG] = long;
      kept[k + MANY]!++;
      kept[k + MUCH]! += much;
    }
  }
}

/** What goes in one call: out of which page, and its number. */
interface Lot {
  readonly page: Page;
  readonly k: number;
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
  private readonly lists = new Lists();
  /** Those in the picture, by their places. */
  private seen = new Int32Array(1024);
  private n = 0;
  /** What there may be to call, those of the pages of what is only far off last; of each of them, by its number,
   * how many runs there are of each step, and then where the next one of that goes; and the longest of them. */
  private readonly lots: Lot[] = [];
  private counts = new Int32Array(STEPS * 16);
  private longs = new Int32Array(16);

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
    return new Site(at, m, this.lists, this.goes);
  }

  /** It does not stand there any more. */
  gives({ at }: Site): void {
    this.left.push(at);
    this.lists.kept.fill(0, at * KEPT, (at + 1) * KEPT);
  }

  /** It is in the picture. */
  put({ at }: Site): void {
    if (this.n === this.seen.length) {
      const more = new Int32Array(this.n * 2);
      more.set(this.seen);
      this.seen = more;
    }
    this.seen[this.n++] = at;
  }

  /** A mesh is about to go: nothing of it is drawn after all. */
  forget({ page, first, count }: Handle): void {
    const { seen, n } = this;
    const { kept, runs } = this.lists;
    for (let i = 0; i < n; i++) {
      const o = seen[i]! * KEPT;
      for (let k = o + HEAD, last = k + kept[o + MANY]! * PART; k < last; k += PART) {
        const q = runs[kept[k + FROM]! * 2]! - first;
        if (kept[k + LOT]! >> 1 === page.id && q >= 0 && q < count) kept[k + RUNS] = 0;
      }
    }
  }

  /** Nothing is in the picture. */
  clear(): void {
    this.n = 0;
  }

  /** The calls for all that is in the picture, the runs being put with those that `all` has picked. */
  calls(all: Batch): Call[] {
    const { seen, n, lots, counts, longs } = this;
    const { kept, runs } = this.lists;
    counts.fill(0);
    longs.fill(0);
    let much = 0;
    for (let i = 0; i < n; i++) {
      const o = seen[i]! * KEPT;
      const step = kept[o + NEAR]!;
      much += kept[o + MUCH]!;
      for (let k = o + HEAD, last = k + kept[o + MANY]! * PART; k < last; k += PART) {
        const lot = kept[k + LOT]!;
        const long = kept[k + LONG]!;
        counts[lot * STEPS + step]! += kept[k + RUNS]!;
        if (long > longs[lot]!) longs[lot] = long;
      }
    }
    all.tally.rectangles += much;
    const calls: Call[] = [];
    for (const { page, k } of lots) {
      let many = 0;
      for (let c = k * STEPS; c < (k + 1) * STEPS; c++) many += counts[c]!;
      if (!many) continue;
      const call = all.reserves(page, many, longs[k]!);
      calls.push(call);
      let to = call.first * 2;
      for (let c = k * STEPS; c < (k + 1) * STEPS; c++) {
        const here = counts[c]! * 2;
        counts[c] = to;
        to += here;
      }
    }
    const { list } = all;
    for (let i = 0; i < n; i++) {
      const o = seen[i]! * KEPT;
      const step = kept[o + NEAR]!;
      for (let k = o + HEAD, last = k + kept[o + MANY]! * PART; k < last; k += PART) {
        const c = kept[k + LOT]! * STEPS + step;
        let to = counts[c]!;
        for (let q = kept[k + FROM]! * 2, end = q + kept[k + RUNS]! * 2; q < end; q += 2) {
          list[to++] = runs[q]!;
          list[to++] = runs[q + 1]!;
        }
        counts[c] = to;
      }
    }
    return calls;
  }

  /** Something goes in a call: is it the first in that one? */
  private readonly goes = (page: Page, k: number): void => {
    const { lots } = this;
    for (let i = 0; i < lots.length; i++) if (lots[i]!.k === k) return;
    const place = ({ page, k }: Lot): number => (page.far ? 1e6 : 0) + k;
    lots.push({ page, k });
    lots.sort((a, b) => place(a) - place(b));
    while (k >= this.longs.length) {
      this.longs = new Int32Array(this.longs.length * 2);
      this.counts = new Int32Array(this.counts.length * 2);
    }
  };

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
