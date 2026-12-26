import { corners, drop, onto, Program, sets, shows, type Target, texture } from './gl';
import { NEARER, type Tufts } from './kept';
import { linear, materialOf } from './materials';
import type { Vec3 } from './math';
import { SQUARE } from './painter';
import * as S from './sown';
import { Trodden } from './trodden';
import { Turns } from './turns';

const { EACH, LISTS, PART, ROW, SHARES, TILES, TUFT, TUFTS, WIDTHS } = S;
export { BLOWN } from './sown';
/** So many blocks to a side of a quarter of a square. */
const WIDE = SQUARE / 2;
/** How far off there are any, whoever looks from near by, and more of the way for who does from afar. */
const REACH = { least: 420, more: 0.55 } as const;
/** And tufts so many times as far: there are few of them, and one would see where they end. */
const FURTHER = 1.6;
/** They are drawn those far off first: for so many ways to look there is an order of its own. */
const WAYS = 8;
/** They are put in order by how far off they are, in so many steps. */
const STEPS = 256;
/** A picture so many points high has all of them, a coarser one fewer. */
const FINE = 760;
/** The numbers that say where there are more tufts. */
const GROUPS = [0.013, 0.008, -0.006, 0.011] as const;
/** More squares than any world has from its south to its north. */
const SPREAD = 4096;
/** A blade reaches no further than that from its foot, whichever way it leans. */
const LEANS = 12;

/** A blade is two halves of a rectangle: which of its four corners each has. */
const CORNERS = [0, 1, 2, 0, 2, 3] as const;
/** And of each corner, to which side of the middle it is and how far up; the tip is narrower. */
const ON = [
  [-1, 0],
  [1, 0],
  [0.7, 1],
  [-0.7, 1],
] as const;
/** How much brighter grass is at its foot, and a tuft, and both at the tip. */
const TONES = {
  grass: [-0.17, -0.17, -0.17],
  tuft: [-0.38, -0.38, -0.38],
  tip: [0.18, 0.15, 0.04],
};
/** What is told of a corner once and for all: that, and where the blade lies in its quarter (`BLADES_VS`). */
const CORNER = 8;

/** From the middle of a quarter to its corners, and of a square. */
const HALF = WIDE * 0.71;
const ALL = SQUARE * 0.71;
/** How many of the blades there are left so far off, the whole reach being 1. */
const left = (far: number): number => {
  const t = Math.min(1, Math.max(0, far * 2 - 1));
  return (1 - t * t * (3 - 2 * t)) * 1.25;
};

/** Which tufts of a square there are, for so many of them in all: the chip throws the same dice. */
export function tuftsOf(x: number, y: number, many: number): number[] {
  const all: number[] = [];
  for (let k = 0; k < TUFTS * TUFTS; k++) {
    const [i, j] = [k % TUFTS, Math.floor(k / TUFTS)];
    const u = (x / SQUARE) * TUFTS + i;
    const v = (y / SQUARE) * TUFTS + j;
    let n = (Math.imul(u, 6151) + Math.imul(v, 98317) + 7) >>> 0;
    n = (Math.imul(n, 747796405) + 2891336453) >>> 0;
    let w = Math.imul((n >>> ((n >>> 28) + 4)) ^ n, 277803737) >>> 0;
    w = ((w >>> 22) ^ w) >>> 0;
    const size = SQUARE / TUFTS;
    const at = (o: number, roll: number): number => o + (0.2 + (0.6 * roll) / 255) * size;
    const [p, q] = [at(x + i * size, w & 255), at(y + j * size, (w >>> 8) & 255)];
    const [a, b, c, d] = GROUPS;
    const group = 0.5 + 0.5 * Math.sin(p * a + q * b + 2 * Math.sin(p * c + q * d));
    if (((w >>> 16) & 255) / 255 <= many * group * group) all.push(k);
  }
  return all;
}

/** The same list, with twice the room. */
function wider<T extends Int16Array | Uint8Array>(l: T, of: new (n: number) => T): T {
  const more = new of(l.length * 2);
  more.set(l);
  return more;
}

/**
 * Grass that stands: blades about the place the picture is about, no more of them than one can tell
 * apart, each in the colour of the ground at its foot as that was painted, light and shade and all. So
 * there is some wherever the ground is green, and none on a path, a line or in a burnt hole. The chip
 * works out by itself where each stands; it is told only which squares of the ground there are, what
 * is pressed down (`trodden`) and the waves of air that go through it. For show only.
 *
 * On ground that is not green there may be `Tufts`: here and there one, in a colour of its own.
 *
 * They leave no depth behind: what is laid over the ground after them, tracks, rings and shade, lies
 * over them as well, and nothing loose is ever hidden in them.
 */
export class Blades {
  readonly trodden = new Trodden();
  /** Waves of air, for this frame: where each began, how long ago, how hard it is there. The second
   * list says how far each goes. */
  readonly blown = new Float32Array(S.BLOWN * 4);
  readonly far = new Float32Array(S.BLOWN);
  blows = 0;
  /** Where there are none in this picture, as something lies there: its middle, the way it goes, and
   * half of how long and how wide it is. */
  private readonly under = new Float32Array(8);
  /** From how far off the eye there are none, in the picture there is to be; where that is, what shuts the
   * picture in, and how near to each side of it a quarter is when some of it may be in there. */
  private reach = 0;
  private eye: Vec3 = [0, 0, 0];
  private planes: Float64Array = new Float64Array(0);
  private readonly near = new Float64Array(8);
  /** What works each of them out, into a table (engine/sown.ts), and what draws them out of that. */
  private readonly sows: Program;
  private readonly p: Program;
  private table: Target | null = null;
  /** What the first is told; and all there is to the corners of a quarter's blades, and in which order they go. */
  private list: Turns | null = null;
  private corners: WebGLVertexArrayObject | null = null;
  /** What is told of the quarters, or tufts, there are to be; how far off each is, in steps; and all of
   * that once more, those furthest off first. */
  private parts = new Int16Array(EACH * 512);
  private steps = new Uint8Array(512);
  private told = new Int16Array(EACH * 512);
  private n = 0;
  /** How many there are of each step, and by which list those go. */
  private readonly counts = new Int32Array(STEPS);
  private readonly by = new Uint8Array(STEPS);
  /** How many go by each of the lists; how many points to a side each of those has in the table, in which row its first
   * one lies and which of them all that is; and how many rows there are in all. */
  private readonly goes = new Int32Array(LISTS + 1);
  private readonly lies = new Int32Array((LISTS + 1) * 3);
  private rows = 0;
  /** How many of all the blades there can be there are, 0 to 1. */
  private share = 1;
  /** Which tufts each square has, those of them that were asked for, by where it is (`many` is one
   * number for all of a world); and what those of that world are, and the colours of that. */
  private readonly tufts = new Map<number, readonly number[]>();
  private known: Tufts | null = null;
  private sown = false;
  private of = new Float32Array(0);
  /** Where in the order of the corners each list begins, and how many blades it has. */
  private readonly lists: { from: number; n: number }[] = [];
  /** The corner of the world a foot is told from. */
  private readonly base = [0, 0];
  private readonly at = new Float32Array(16);

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly units: Readonly<Record<string, number>>,
  ) {
    this.sows = new Program(gl, 'sown', S.SOWN_VS, S.SOWN_FS, units);
    this.p = new Program(gl, 'blades', S.BLADES_VS, S.BLADES_FS, units);
  }

  /** Whether what draws them is ready. */
  get done(): boolean {
    return this.sows.done && this.p.done;
  }

  /** Begin a picture: where its eye is, what shuts it in, and how far away it is from what it is about.
   * `tufts`: what grows on this world's ground, where that is not green. */
  begin(eye: Vec3, planes: Float64Array, away: number, tufts?: Tufts): void {
    this.sown = tufts !== undefined;
    if (tufts && this.known !== tufts) {
      this.known = tufts;
      this.tufts.clear();
      this.of = Float32Array.from(
        [...tufts.on, ...tufts.of].flatMap((m) => linear(materialOf(m).color)),
      );
    }
    this.reach = (REACH.least + away * REACH.more) * (tufts ? FURTHER : 1);
    this.eye = eye;
    this.planes = planes;
    for (let p = 0; p < planes.length; p += 4)
      this.near[p >> 2] =
        planes[p + 3]! + (Math.abs(planes[p]!) + Math.abs(planes[p + 1]!)) * (WIDE / 2) + LEANS;
    this.none();
  }

  private none(): void {
    this.n = 0;
    this.counts.fill(0);
    this.goes.fill(0);
  }

  /** There is a square of the ground, painted on that page (`NEARER`: and on a fine one). `grows`: in which
   * of its quarters anything does. */
  square(a: number, b: number, page: number, grows: number): void {
    const { reach, eye, sown } = this;
    const own = (page % NEARER) | (Math.floor(page / NEARER) << S.PAGES);
    const x = a * SQUARE;
    const y = b * SQUARE;
    if (sown) {
      const far = Math.hypot(x + WIDE - eye[0], y + WIDE - eye[1], eye[2]);
      if (far >= reach + ALL) return;
      const l = this.on(x, y);
      for (let k = 0; k < l.length; k++) this.put(a, b, l[k]!, own, far / (reach + ALL));
      return;
    }
    const { planes, near } = this;
    for (let k = 0; k < 4; k++) {
      if (!(grows & (1 << k))) continue;
      const u = x + ((k & 1) + 0.5) * WIDE;
      const v = y + ((k >> 1) + 0.5) * WIDE;
      let p = 0;
      while (p < planes.length && planes[p]! * u + planes[p + 1]! * v + near[p >> 2]! >= 0) p += 4;
      if (p < planes.length) continue;
      const far = Math.hypot(u - eye[0], v - eye[1], eye[2]);
      if (far < reach + HALF) this.put(a, b, k, own, far / (reach + HALF));
    }
  }

  /** One of its quarters, or tufts, `far` off: 1 is where there are none any more. */
  private put(a: number, b: number, which: number, own: number, far: number): void {
    const i = this.n++;
    if (i === this.steps.length) {
      this.parts = wider(this.parts, Int16Array);
      this.steps = wider(this.steps, Uint8Array);
      this.told = new Int16Array(this.parts.length);
    }
    const { parts } = this;
    const o = i * EACH;
    parts[o] = a;
    parts[o + 1] = b;
    parts[o + 2] = which;
    parts[o + 3] = own;
    const step = (far * STEPS) | 0;
    this.steps[i] = step;
    this.counts[step]!++;
  }

  /** None are to grow through what lies there, `a` being the way it goes. */
  covers(x: number, y: number, a: number, long: number, wide: number): void {
    this.under.set([x, y, Math.cos(a), Math.sin(a), long / 2, wide / 2]);
  }

  /** Tell the chip where there are to be any, and what lies flat: before anything of the picture is drawn.
   * `high`: how many points high that is. */
  send(high: number, now: number, all: boolean): void {
    const { gl, units, n, parts, steps, counts, by, goes, told, reach } = this;
    if (!n) return;
    this.trodden.send(gl, units['u_trodden']!, now, all);
    this.share = Math.min(1, Math.max(0.35, high / FINE));
    // those far off first, and of those there are fewer blades: where those of each step begin
    let at = 0;
    for (let s = STEPS - 1; s >= 0; s--) {
      const many = counts[s]!;
      counts[s] = at;
      if (!many) continue;
      at += many;
      const list = this.sown ? LISTS : this.shorter((s / STEPS) * (reach + HALF) - HALF);
      by[s] = list << S.ROLE;
      goes[list]! += many;
    }
    for (let i = 0; i < n; i++) {
      const step = steps[i]!;
      const to = counts[step]!++ * EACH;
      const o = i * EACH;
      told[to] = parts[o]!;
      told[to + 1] = parts[o + 1]!;
      told[to + 2] = parts[o + 2]! | by[step]!;
      told[to + 3] = parts[o + 3]!;
    }
    this.list ??= new Turns(gl, () => {
      gl.enableVertexAttribArray(0);
      gl.vertexAttribIPointer(0, EACH, gl.SHORT, 0, 0);
    });
    this.list.send(told, n * EACH);
    // and where each list lies in the table
    let first = 0;
    this.rows = 0;
    for (let list = LISTS; list >= 0; list--) {
      this.lies.set([TILES[list]!, this.rows, first], list * 3);
      this.rows += Math.ceil(goes[list]! / ROW) * TILES[list]!;
      first += goes[list]!;
    }
  }

  /** By which list those go whose nearest blade is so far off: the shortest that has all there are of them. */
  private shorter(far: number): number {
    const stays = this.share * left(Math.max(0, far) / this.reach);
    let l = LISTS - 1;
    while (l > 0 && SHARES[l]! < stays) l--;
    return l;
  }

  /** Have the chip work out each of them, before it begins the picture: the ground is painted by then, and what moves
   * throws its shadows. `ahead`: which way the eye looks; `point`: how broad a point of the picture is one block off. */
  grows(lit: (p: Program) => void, ahead: Vec3, point: number): void {
    const { gl, n, list, base, eye, rows, known } = this;
    if (!n || !list) return;
    if (!this.table || this.table.h < rows) this.makes();
    const table = this.table!;
    shows(gl, this.units['u_trodden']!, this.trodden.tex!);
    const p = this.sows.use();
    lit(p);
    for (const i of [0, 1]) base[i] = Math.floor(eye[i]! / SQUARE) * SQUARE - S.BACK;
    p.two('u_base', base[0]!, base[1]!);
    const flat = Math.hypot(ahead[0], ahead[1]) || 1;
    p.four('u_looks', ahead[0] / flat, ahead[1] / flat, -ahead[2], flat);
    p.one('u_point', point);
    p.one('u_reach', this.reach);
    p.one('u_many', this.share);
    p.one('u_tufts', this.sown ? known!.many : 0);
    p.one('u_rows', table.h);
    gl.uniform3iv(p.u('u_lists'), this.lies);
    if (this.sown) gl.uniform3fv(p.u('u_of'), this.of);
    gl.uniform4fv(p.u('u_under'), this.under);
    p.many('u_blows', this.blows);
    if (this.blows) {
      gl.uniform4fv(p.u('u_blown'), this.blown);
      gl.uniform1fv(p.u('u_far'), this.far);
    }
    onto(gl, table);
    gl.viewport(0, 0, table.w, table.h);
    // (a phone puts back all of it that may have been drawn on)
    sets(gl, gl.SCISSOR_TEST, true);
    gl.scissor(0, 0, table.w, rows);
    list.shows();
    gl.drawArrays(gl.POINTS, 0, n);
    sets(gl, gl.SCISSOR_TEST, false);
  }

  /** Draw them all, no depth being written: `vp` goes from the world into the picture. */
  draw(lit: (p: Program) => void, vp: Float32Array, ahead: Vec3): void {
    const { gl, n, goes, lies, table } = this;
    if (!n || !table) return;
    const { at, base } = this;
    const { foot, tip } = S.FINE;
    for (let i = 0; i < 4; i++) {
      at[i] = vp[i]! / foot;
      at[i + 4] = vp[i + 4]! / foot;
      at[i + 8] = vp[i + 8]! / tip;
      at[i + 12] = vp[i]! * base[0]! + vp[i + 4]! * base[1]! + vp[i + 12]!;
    }
    this.corners ??= this.lay();
    shows(gl, this.units['u_sown']!, table.tex);
    const p = this.p.use();
    lit(p);
    const flat = Math.hypot(ahead[0], ahead[1]) || 1;
    const [x, y] = [ahead[0] / flat, ahead[1] / flat];
    p.two('u_across', y, -x);
    gl.uniformMatrix4fv(p.u('u_at'), false, at);
    corners(gl, this.corners);
    const way = Math.round((Math.atan2(y, x) * WAYS) / (2 * Math.PI) + WAYS) % WAYS;
    for (let list = LISTS; list >= 0; list--) {
      if (!goes[list]) continue;
      const { from, n: blades } = this.lists[way * (LISTS + 1) + list]!;
      gl.uniform2i(p.u('u_list'), lies[list * 3]!, lies[list * 3 + 1]!);
      const { TRIANGLES, UNSIGNED_SHORT } = gl;
      gl.drawElementsInstanced(TRIANGLES, blades * 6, UNSIGNED_SHORT, from * 12, goes[list]!);
    }
  }

  /** A table with room for all rows there are, and as many again. */
  private makes(): void {
    const { gl, rows } = this;
    drop(gl, this.table);
    const [w, h] = [ROW * PART, Math.max(S.TALL, rows * 2)];
    const tex = texture(gl, gl.NEAREST);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, w, h);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    this.table = { fbo, tex, w, h };
  }

  /** Which tufts a square has: asked for each of them in every picture, so by a number. */
  private on(x: number, y: number): readonly number[] {
    const key = (x / SQUARE) * SPREAD + y / SQUARE;
    let l = this.tufts.get(key);
    if (!l) this.tufts.set(key, (l = tuftsOf(x, y, this.known!.many)));
    return l;
  }

  /** What there is to a quarter: four corners a blade, those of a tuft after those of grass. For every way to look
   * there is a list of all of them, one of fewer and so on, and one of those of a tuft. */
  private lay(): WebGLVertexArrayObject {
    const { gl, lists } = this;
    const all = new Int8Array((PART * PART + TUFT * TUFT) * ON.length * CORNER);
    let to = 0;
    for (const [side, tone] of [
      [PART, TONES.grass],
      [TUFT, TONES.tuft],
    ] as const)
      for (let i = 0; i < side * side; i++)
        for (const [aside, up] of ON) {
          const bright = up ? TONES.tip : tone;
          all.set([i % side, Math.floor(i / side)], to);
          all.set(
            [aside, up, ...bright].map((v) => Math.round(v * 127)),
            to + 2,
          );
          to += CORNER;
        }
    // (there is room for all of them in every list)
    const index = new Uint16Array(WAYS * (LISTS * PART * PART + TUFT * TUFT) * 6);
    let from = 0;
    for (let way = 0; way < WAYS; way++) {
      const a = (way * 2 * Math.PI) / WAYS;
      const [dx, dy] = [Math.cos(a), Math.sin(a)];
      /** Those of the first so many by so many points of its square, `cells` saying which blade each is. */
      const put = (
        side: number,
        wide: number,
        first: number,
        cells: (i: number) => number,
      ): void => {
        const l: { i: number; off: number }[] = [];
        for (let y = 0; y < side; y++)
          for (let x = 0; x < side; x++) {
            const cell = cells(x + y * wide);
            l.push({ i: x + y * wide, off: (cell % wide) * dx + Math.floor(cell / wide) * dy });
          }
        l.sort((a, b) => b.off - a.off);
        for (const [n, { i }] of l.entries())
          for (let k = 0; k < 6; k++) index[(from + n) * 6 + k] = (first + i) * 4 + CORNERS[k]!;
        lists.push({ from, n: l.length });
        from += l.length;
      };
      for (const side of WIDTHS) put(side, PART, 0, (i) => S.PLACES[i]!);
      put(TUFT, TUFT, PART * PART, (i) => i);
    }
    const vao = gl.createVertexArray();
    corners(gl, vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, all, gl.STATIC_DRAW);
    for (const i of [0, 1, 2]) gl.enableVertexAttribArray(i);
    gl.vertexAttribIPointer(0, 2, gl.BYTE, CORNER, 0);
    gl.vertexAttribPointer(1, 2, gl.BYTE, true, CORNER, 2);
    gl.vertexAttribPointer(2, 3, gl.BYTE, true, CORNER, 4);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index.subarray(0, from * 6), gl.STATIC_DRAW);
    return vao;
  }

  /** Forget what was told of this picture. */
  end(): void {
    this.none();
    this.blows = 0;
    this.under.fill(0);
  }
}
