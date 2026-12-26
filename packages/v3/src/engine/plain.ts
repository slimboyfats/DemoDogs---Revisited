import type { Area } from './area';
import { ROUGHLY } from './digits';
import { bind, corners, Program, texture } from './gl';
import { M, materialTable } from './materials';
import type { Mat4 } from './math';
import { SQUARE } from './painter';
import { CLOUDED, HAZE, HEAD, ICE, LIGHTS, LIVING, PLAINLY, SHOWN } from './shaders';
import type { Distant } from './shaped';
import { spent } from './spent';

/**
 * The ground of a world that is too big to be painted block by block all at once. What lies about
 * the eye is (engine/kept.ts); of the rest there is one picture, every point of it as broad as a few
 * blocks, with the shadows of what stands on it. It is drawn wherever the ground itself is not, and
 * that goes over into it before it ends.
 */

/** What the ground is at a place: the material on top, and how light it is among its kind (0 to 15)
 * times 256. */
export type Floor = (x: number, y: number) => number;

/** Some of its rows, from below up: four bytes a point, the root of its colour and whether the sun
 * gets there. */
export interface Rows {
  readonly from: number;
  readonly colours: Uint8Array;
  /** Whether that is only about what it looks like. */
  readonly quick: boolean;
}

/** How many blocks broad a point of it is. */
export const POINT = 4;
/** How far down its sides go: deeper than any hollow or hole the ground next to it has. */
const DOWN = 16;
/** How often ground seen at a slant is read, at the most. */
const SLANT = 4;

/** So many points it has, across and up. */
export const pointsOf = ({ x0, y0, x1, y1 }: Area): readonly [number, number] => [
  Math.round((x1 - x0) / POINT),
  Math.round((y1 - y0) / POINT),
];

/** How many points to a side have the colour of one place at a quick look, and at one that is only to be
 * better than none. */
const QUICK = { quick: 2, rough: 8 } as const;

/** Look the ground over for some of its rows: four places to a point, or, to have a picture of it
 * soon, one place to four points; `rough`: to sixty-four. */
export function rowsOf(
  floor: Floor,
  whole: Area,
  from: number,
  rows: number,
  quick = false,
  rough = false,
): Rows {
  const [wide] = pointsOf(whole);
  const points = new Uint32Array(wide * rows);
  const colours = new Uint8Array(points.buffer);
  const paint = materialTable();
  const looks = quick ? 1 : 4;
  const every = quick ? QUICK[rough ? 'rough' : 'quick'] : 1;
  for (let j = 0, o = 0; j < rows; j++) {
    if (j % every) {
      points.copyWithin(o, o - wide, o);
      o += wide;
      continue;
    }
    for (let i = 0; i < wide; i += every, o += every) {
      const x = whole.x0 + i * POINT + 0.5;
      const y = whole.y0 + (from + j) * POINT + 0.5;
      let r = 0;
      let g = 0;
      let b = 0;
      for (let k = 0; k < looks; k++) {
        const f = floor(x + (k & 1) * 2, y + (k >> 1) * 2);
        const at = ((3 + (f >> 8)) * 256 + (f & 255)) * 4;
        r += paint[at]!;
        g += paint[at + 1]!;
        b += paint[at + 2]!;
      }
      const c = o * 4;
      colours[c] = r / looks;
      colours[c + 1] = g / looks;
      colours[c + 2] = b / looks;
      colours[c + 3] = 255;
      // (the last of a row may be less than so many)
      for (let n = 1; n < every && i + n < wide; n++) points[o + n] = points[o]!;
    }
    o = (j + 1) * wide;
  }
  return { from, colours, quick };
}

const VS = `${HEAD}
// a run of squares: its first, how many there are; or, with none across or up, the side of some,
// where the ground next to them may lie lower
layout(location=0) in vec4 a_run;
out highp vec2 v_at;
void main() {
  int k = int[6](0, 1, 2, 0, 2, 3)[gl_VertexID];
  bool on = k == 1 || k == 2;
  bool up = k >= 2;
  v_at = (a_run.xy + vec2(on, up) * a_run.zw) * ${SQUARE.toFixed(1)};
  bool down = a_run.z == 0.0 ? on : a_run.w == 0.0 && up;
  gl_Position = u_vp * vec4(v_at, down ? -${DOWN.toFixed(1)} : 0.0, 1.0);
}`;
const FS = `${HEAD}
${LIGHTS}
${SHOWN}
${HAZE}
${PLAINLY}
${LIVING}
${CLOUDED}
${ICE}
in highp vec2 v_at;
out vec4 o_color;
${ROUGHLY}
void main() {
  vec3 c = living(plainly(v_at), v_at, vec3(v_at, 0.0) - u_eye, 9.0);
  highp float far = distance(vec3(v_at, 0.0), u_eye);
  float a = u_ice.y > 0.0 ? clear(c, u_eye.z / far) * (1.0 - haze(far)) : 0.0;
  c *= clouded(v_at);
  o_color = vec4(hazed(c, far) * (1.0 - a), a);
}`;

/** Points a side of the bits of it that are put away before something burns on them. */
const TILE = 16;
/** Two stretches that changed go to the chip as one if that is no more than so many points above what
 * they are by themselves: two holes at either end of a world once had nearly all of it sent for them.
 * More are joined then, as each is one more thing to ask of the chip; and no more than so many go one
 * by one in a picture. */
const JOINED = { spare: 4096, most: 12 } as const;
/** All its smaller copies are made anew each time any of it goes there, so what changes a little here and
 * there does so in no more than one of so many pictures. */
const EVERY = 12;

const sizeOf = ({ x0, y0, x1, y1 }: Area): number => (x1 - x0) * (y1 - y0);
const joined = (a: Area, b: Area): Area => ({
  x0: Math.min(a.x0, b.x0),
  y0: Math.min(a.y0, b.y0),
  x1: Math.max(a.x1, b.x1),
  y1: Math.max(a.y1, b.y1),
});

/** Give a point the colour of another; whether the sun gets there stays as it is. */
function dye(to: Uint8Array, k: number, from: ArrayLike<number>, o: number): void {
  to[k] = from[o]!;
  to[k + 1] = from[o + 1]!;
  to[k + 2] = from[o + 2]!;
}

/*
 * What goes over many points is done by the row here, for the same reason as in the mesher: it is all
 * done once as a world opens, before a browser has found out how to go about it.
 */

/** Have the sun shine on some points in a row. */
function lighten(points: Uint8Array, from: number, many: number): void {
  for (let k = from + 3, e = from + many * 4; k < e; k += 4) points[k] = 255;
}

/** Give some in a row other colours, but leave the sun as it is. */
function recolour(
  to: Uint8Array,
  at: number,
  colours: Uint8Array,
  from: number,
  many: number,
): void {
  for (let e = from + many * 4; from < e; from += 4, at += 4) {
    to[at] = colours[from]!;
    to[at + 1] = colours[from + 1]!;
    to[at + 2] = colours[from + 2]!;
  }
}

/** So many blocks of a thing throw their shadows at a time. */
const SOME = 256;
/** The points, and the stretch of them that is looked at. */
interface Into extends Area {
  readonly points: Uint8Array;
  readonly wide: number;
}
/** How many blocks each of a thing's goes for; how far on in points one step along each of its sides
 * takes one, and where its corner is; and the corner of the world. */
type Steps = Readonly<
  Record<'n' | 'ax' | 'ay' | 'bx' | 'by' | 'cx' | 'cy' | 'ox' | 'oy' | 'x' | 'y', number>
>;

/** Have the shadows of some blocks fall where they do. */
function darken(
  { points, wide, x0, y0, x1, y1 }: Into,
  cells: Uint8Array,
  from: number,
  to: number,
  { n, ax, ay, bx, by, cx, cy, ox, oy, x, y }: Steps,
): void {
  const row = wide * 4;
  let lastU = NaN;
  let lastV = NaN;
  for (let i = from; i < to; i += 3) {
    const a = (cells[i]! + 0.5) * n;
    const b = (cells[i + 1]! + 0.5) * n;
    const c = (cells[i + 2]! + 0.5) * n;
    const u = Math.floor(ox + ax * a + bx * b + cx * c - x - 0.5);
    const v = Math.floor(oy + ay * a + by * b + cy * c - y - 0.5);
    if (u === lastU && v === lastV) continue;
    lastU = u;
    lastV = v;
    // (half a million of them in a stadium, and nearly all fall right into it)
    if (u >= x0 && v >= y0 && u + 1 < x1 && v + 1 < y1) {
      const k = (u + v * wide) * 4 + 3;
      points[k] = points[k + 4] = points[k + row] = points[k + row + 4] = 0;
      continue;
    }
    for (let q = Math.max(v, y0); q <= v + 1 && q < y1; q++)
      for (let p = Math.max(u, x0); p <= u + 1 && p < x1; p++) points[(p + q * wide) * 4 + 3] = 0;
  }
}

/** Whoever throws a shadow on it: what shows of a thing, and where it stands. */
export type Throws = (casts: Distant['casts'], m: Mat4) => void;

export class Plain {
  private readonly p: Program;
  private readonly vao: WebGLVertexArrayObject;
  private readonly runs: WebGLBuffer;
  private readonly slant: EXT_texture_filter_anisotropic | null;
  private list = new Int16Array(4 * 256);
  private n = 0;
  tex: WebGLTexture | null = null;
  /** The corner of the world, and one over its size, as the shaders are told. */
  readonly at = new Float32Array(4);
  private whole: Area | null = null;
  private wide = 0;
  private high = 0;
  /** It as it is, and, of the bits of it something burnt on since, how they were before that, by
   * their number. */
  private points = new Uint8Array(0);
  private readonly before = new Map<number, Uint8Array>();
  /** Which of the world's squares are drawn for themselves in this frame. */
  private own = new Uint8Array(0);
  private cols = 0;
  /** In which rows of them any is. */
  private some = new Uint8Array(0);
  /** What of it is not on the graphics chip yet, in points; and what only looks a little better there,
   * and can wait: a stretch of that goes there at a time. */
  private readonly late: Area[] = [];
  private readonly finer: Area[] = [];
  /** How many pictures ago the last of it went there. */
  private ago: number = EVERY;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    units: Readonly<Record<string, number>>,
  ) {
    this.p = new Program(gl, 'plain', VS, FS, units);
    this.vao = gl.createVertexArray();
    this.runs = gl.createBuffer();
    corners(gl, this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.runs);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.SHORT, false, 0, 0);
    gl.vertexAttribDivisor(0, 1);
    this.slant = gl.getExtension('EXT_texture_filter_anisotropic');
  }

  get done(): boolean {
    return this.p.done;
  }

  /** Another world: this is all there is of it; or one that has no need of a picture. */
  lay(whole: Area | null): void {
    const { gl } = this;
    const [wide, high] = whole ? pointsOf(whole) : [0, 0];
    this.whole = whole;
    this.late.length = this.finer.length = 0;
    this.ago = EVERY;
    this.before.clear();
    // most are as big as each other: then it is the same room
    const same = wide === this.wide && high === this.high;
    if (this.tex && !same) {
      gl.deleteTexture(this.tex);
      this.tex = null;
    }
    [this.wide, this.high] = [wide, high];
    if (!same) {
      spent(this.points);
      this.points = new Uint8Array(wide * high * 4);
    }
    if (!whole) return;
    this.cols = Math.ceil((whole.x1 - whole.x0) / SQUARE);
    this.some = new Uint8Array(Math.ceil((whole.y1 - whole.y0) / SQUARE));
    this.own = new Uint8Array(this.cols * this.some.length);
    this.at.set([whole.x0, whole.y0, 1 / (whole.x1 - whole.x0), 1 / (whole.y1 - whole.y0)]);
    if (this.tex) return;
    this.tex = texture(gl, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
    const halves = 32 - Math.clz32(Math.max(wide, high));
    gl.texStorage2D(gl.TEXTURE_2D, halves, gl.RGBA8, wide, high);
    const { slant } = this;
    if (slant) gl.texParameteri(gl.TEXTURE_2D, slant.TEXTURE_MAX_ANISOTROPY_EXT, SLANT);
  }

  /** The same world once more, and nothing ever burnt on it. */
  anew(): void {
    const { wide, high } = this;
    this.back(0, 0, wide, high);
    this.before.clear();
    this.late.length = this.finer.length = 0;
    this.changed(0, 0, wide, high);
    this.ago = EVERY;
  }

  /** The points of a stretch have the colours again that they had before something burnt there. */
  private back(x0: number, y0: number, x1: number, y1: number): void {
    const { wide, before, points } = this;
    const cols = Math.ceil(wide / TILE);
    for (let v = Math.floor(y0 / TILE) * TILE; v < y1; v += TILE)
      for (let u = Math.floor(x0 / TILE) * TILE; u < x1; u += TILE) {
        const was = before.get(u / TILE + (v / TILE) * cols);
        if (!was) continue;
        const i = Math.max(u, x0);
        const many = Math.min(u + TILE, x1) - i;
        for (let j = Math.max(v, y0); j < Math.min(v + TILE, y1); j++)
          recolour(points, (i + j * wide) * 4, was, (i - u + (j - v) * TILE) * 4, many);
      }
  }

  /** Every point of some rows that lies in a bit of which it is known how it was before something
   * burnt there: where that is told, and which point of all, both in bytes. */
  private bits(y0: number, y1: number, f: (was: Uint8Array, k: number, o: number) => void): void {
    const { wide, before } = this;
    const cols = Math.ceil(wide / TILE);
    for (const [n, was] of before) {
      const u = (n % cols) * TILE;
      const v = Math.floor(n / cols) * TILE;
      for (let j = Math.max(v, y0); j < Math.min(v + TILE, y1); j++)
        for (let i = u; i < Math.min(u + TILE, wide); i++)
          f(was, (i + j * wide) * 4, (i - u + (j - v) * TILE) * 4);
    }
  }

  /** Put away how a stretch is now, as something is about to burn on it. */
  private saves(x0: number, y0: number, x1: number, y1: number): void {
    const { wide, high, points, before } = this;
    const cols = Math.ceil(wide / TILE);
    for (let v = Math.floor(y0 / TILE); v * TILE < y1; v++)
      for (let u = Math.floor(x0 / TILE); u * TILE < x1; u++) {
        const n = u + v * cols;
        if (before.has(n)) continue;
        const was = new Uint8Array(TILE * TILE * 4);
        const long = Math.min(TILE, wide - u * TILE) * 4;
        for (let j = 0; j < TILE && v * TILE + j < high; j++) {
          const from = (u * TILE + (v * TILE + j) * wide) * 4;
          was.set(points.subarray(from, from + long), j * TILE * 4);
        }
        before.set(n, was);
      }
  }

  /** Some rows of it have come. */
  put({ from, colours }: Rows): void {
    if (!this.whole) return;
    this.points.set(colours, from * this.wide * 4);
    this.changed(0, from, this.wide, from + colours.length / 4 / this.wide);
  }

  /** Better ones have come: whatever burnt on them meanwhile stays, and so do the shadows. */
  refine({ from, colours }: Rows): void {
    if (!this.whole) return;
    const { points, wide } = this;
    const first = from * wide * 4;
    const rows = colours.length / 4 / wide;
    const burnt: (readonly [k: number, r: number, g: number, b: number])[] = [];
    this.bits(from, from + rows, (was, k, o) => {
      const [r, g, b] = [points[k]!, points[k + 1]!, points[k + 2]!];
      if (r !== was[o] || g !== was[o + 1] || b !== was[o + 2]) burnt.push([k, r, g, b]);
      dye(was, o, colours, k - first);
    });
    for (let j = 0; j < rows; j++)
      recolour(points, first + j * wide * 4, colours, j * wide * 4, wide);
    for (const [k, ...c] of burnt) dye(points, k, c, 0);
    this.finer.push({ x0: 0, y0: from, x1: wide, y1: from + rows });
  }

  /** Work out the shadows on a stretch of it anew, or on all of it: `each` hands over what may
   * throw one there. */
  shade(slope: ArrayLike<number>, area: Area, each: (area: Area, to: Throws) => void): void {
    const on = this.within(area);
    if (!on) return;
    const { points, wide } = this;
    const { x0, y0, x1, y1 } = on;
    for (let j = y0; j < y1; j++) lighten(points, (x0 + j * wide) * 4, x1 - x0);
    each(area, (casts, m) => this.throws(slope, on, casts, m));
    this.changed(x0, y0, x1, y1);
  }

  /** Something stands there from now on: its shadow falls on that stretch as well. */
  darkens(slope: ArrayLike<number>, area: Area, casts: Distant['casts'], m: Mat4): void {
    const on = this.within(area);
    if (!on) return;
    this.throws(slope, on, casts, m);
    this.changed(on.x0, on.y0, on.x1, on.y1);
  }

  /** Which points a stretch of the world is, if it is any. */
  private within(area: Area): Area | null {
    const { whole, wide, high } = this;
    if (!whole) return null;
    const x0 = Math.max(0, Math.floor((area.x0 - whole.x0) / POINT));
    const y0 = Math.max(0, Math.floor((area.y0 - whole.y0) / POINT));
    const x1 = Math.min(wide, Math.ceil((area.x1 - whole.x0) / POINT));
    const y1 = Math.min(high, Math.ceil((area.y1 - whole.y0) / POINT));
    return x0 < x1 && y0 < y1 ? { x0, y0, x1, y1 } : null;
  }

  /** The shadow of one thing on some of the points. */
  private throws(slope: ArrayLike<number>, on: Area, casts: Distant['casts'], m: Mat4): void {
    const { points, wide } = this;
    const { x0, y0 } = this.whole!;
    const { n, cells } = casts;
    const sx = slope[0]!;
    const sy = slope[1]!;
    // its middle and its steps, right in points of the picture where the shadow of each falls
    const to = (i: number): readonly [number, number] => [
      (m[i]! - m[i + 2]! * sx) / POINT,
      (m[i + 1]! - m[i + 2]! * sy) / POINT,
    ];
    const [ax, ay] = to(0);
    const [bx, by] = to(4);
    const [cx, cy] = to(8);
    const [ox, oy] = to(12);
    const into = { points, wide, ...on };
    const steps = { n, ax, ay, bx, by, cx, cy, ox, oy, x: x0 / POINT, y: y0 / POINT };
    for (let i = 0; i < cells.length; i += SOME * 3)
      darken(into, cells, i, Math.min(cells.length, i + SOME * 3), steps);
  }

  /** Something burst on it: it is black there from now on, or a dark hole with white about it where
   * that is ice. */
  burn(x: number, y: number, r: number, cold = false): void {
    const { whole, wide, high, points } = this;
    if (!whole) return;
    const [u, v, n] = [(x - whole.x0) / POINT, (y - whole.y0) / POINT, r / POINT];
    const paint = materialTable();
    const [inner, outer] = cold ? [M.iceDark, M.iceWhite] : [M.dirtDark, M.ash];
    const [x0, y0] = [Math.max(0, Math.floor(u - n)), Math.max(0, Math.floor(v - n))];
    const [x1, y1] = [Math.min(wide, Math.ceil(u + n)), Math.min(high, Math.ceil(v + n))];
    this.saves(x0, y0, x1, y1);
    for (let j = y0; j < y1; j++)
      for (let i = x0; i < x1; i++) {
        const far = Math.hypot(i + 0.5 - u, j + 0.5 - v) / n;
        if (far >= 1) continue;
        const much = Math.min(1, (1 - far) * 2.2);
        const k = (i + j * wide) * 4;
        for (let c = 0; c < 3; c++) {
          const to = paint[(8 * 256 + (far < 0.5 ? inner : outer)) * 4 + c]!;
          points[k + c] = points[k + c]! + (to - points[k + c]!) * much;
        }
      }
    if (x0 < x1 && y0 < y1) this.changed(x0, y0, x1, y1);
  }

  /** It is as it was before that. */
  mend(x: number, y: number, r: number): void {
    const { whole, wide, high } = this;
    if (!whole) return;
    const [u, v, n] = [(x - whole.x0) / POINT, (y - whole.y0) / POINT, r / POINT + 1];
    const [x0, y0] = [Math.max(0, Math.floor(u - n)), Math.max(0, Math.floor(v - n))];
    const [x1, y1] = [Math.min(wide, Math.ceil(u + n)), Math.min(high, Math.ceil(v + n))];
    if (x0 >= x1 || y0 >= y1) return;
    this.back(x0, y0, x1, y1);
    this.changed(x0, y0, x1, y1);
  }

  private changed(x0: number, y0: number, x1: number, y1: number): void {
    const { late } = this;
    let next: Area = { x0, y0, x1, y1 };
    let least: number = late.length < JOINED.most ? JOINED.spare : Infinity;
    let by = late.length;
    for (const [i, l] of late.entries()) {
      const more = sizeOf(joined(l, next)) - sizeOf(l) - sizeOf(next);
      if (more >= least) continue;
      least = more;
      by = i;
    }
    if (by < late.length) next = joined(late[by]!, next);
    late[by] = next;
  }

  /** Have the graphics chip know what changed, with this picture or one of the next; `now`: with this. */
  send(unit: number, now = false): void {
    const { gl, late, finer, tex } = this;
    if (!tex) return;
    bind(gl, unit, tex);
    this.ago++;
    if ((!late.length && !finer.length) || (this.ago < EVERY && !now)) return;
    this.ago = 0;
    late.push(...finer.splice(0, 1));
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, this.wide);
    for (const { x0, y0, x1, y1 } of late.splice(0)) {
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x0);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y0);
      const [w, h] = [x1 - x0, y1 - y0];
      const { TEXTURE_2D: to, RGBA, UNSIGNED_BYTE } = gl;
      gl.texSubImage2D(to, 0, x0, y0, w, h, RGBA, UNSIGNED_BYTE, this.points);
    }
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  /** A square of the ground is drawn for itself this time. */
  leave(a: number, b: number): void {
    const { whole, cols, own } = this;
    if (!whole) return;
    const i = a - whole.x0 / SQUARE;
    if (i < 0 || i >= cols) return;
    const j = b - whole.y0 / SQUARE;
    own[i + j * cols] = this.some[j] = 1;
  }

  /** A stretch of it is drawn, or a side of a square (one of the two is nothing then). */
  private run(a: number, b: number, wide: number, high: number): void {
    const o = this.n++ * 4;
    if (o === this.list.length) {
      const more = new Int16Array(o * 2);
      more.set(this.list);
      this.list = more;
    }
    const { list } = this;
    list[o] = a;
    list[o + 1] = b;
    list[o + 2] = wide;
    list[o + 3] = high;
  }

  /** It is to be drawn wherever that is not so: tell the chip where. */
  tells(): void {
    const { gl, whole, cols, own, some } = this;
    this.n = 0;
    if (!whole) return;
    const a0 = whole.x0 / SQUARE;
    const b0 = whole.y0 / SQUARE;
    for (let j = 0; j < some.length; j++) {
      const b = b0 + j;
      if (!some[j]) {
        this.run(a0, b, cols, 1);
        continue;
      }
      some[j] = 0;
      const row = j * cols;
      for (let i = 0; i < cols;) {
        const k = row + i;
        const a = a0 + i;
        if (own[k]) {
          // its sides, each seen from this one
          if (i + 1 < cols && !own[k + 1]) this.run(a + 1, b + 1, 0, -1);
          if (i > 0 && !own[k - 1]) this.run(a, b, 0, 1);
          if (own[k + cols] === 0) this.run(a + 1, b + 1, -1, 0);
          if (own[k - cols] === 0) this.run(a, b, 1, 0);
          i++;
          continue;
        }
        let long = 1;
        while (i + long < cols && !own[k + long]) long++;
        this.run(a, b, long, 1);
        i += long;
      }
    }
    own.fill(0);
    const { n } = this;
    if (!n) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.runs);
    gl.bufferData(gl.ARRAY_BUFFER, this.list, gl.STREAM_DRAW, 0, n * 4);
  }

  /** Draw it there; `lit` tells the program of the light and the eye. */
  draw(lit: (p: Program) => void): void {
    const { gl, n } = this;
    if (!n) return;
    lit(this.p.use());
    corners(gl, this.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
  }
}
