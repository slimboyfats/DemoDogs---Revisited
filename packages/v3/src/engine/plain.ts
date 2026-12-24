import type { Area } from './area';
import { bind, Program, texture } from './gl';
import { M, materialTable } from './materials';
import type { Mat4 } from './math';
import { SQUARE } from './painter';
import { CLOUDED, HAZE, HEAD, ICE, LIGHTS, LIVING, PLAINLY, SHOWN } from './shaders';
import type { Distant } from './shaped';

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

/** Look the ground over for some of its rows: four places to a point, or, to have a picture of it
 * soon, one place to four points. */
export function rowsOf(floor: Floor, whole: Area, from: number, rows: number, quick = false): Rows {
  const [wide] = pointsOf(whole);
  const colours = new Uint8Array(wide * rows * 4);
  const paint = materialTable();
  const looks = quick ? 1 : 4;
  for (let j = 0, o = 0; j < rows; j++) {
    if (quick && j & 1) {
      colours.copyWithin(o, o - wide * 4, o);
      o += wide * 4;
      continue;
    }
    for (let i = 0; i < wide; i++, o += 4) {
      if (quick && i & 1) {
        colours.copyWithin(o, o - 4, o);
        continue;
      }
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
      colours[o] = r / looks;
      colours[o + 1] = g / looks;
      colours[o + 2] = b / looks;
      colours[o + 3] = 255;
    }
  }
  return { from, colours };
}

const VS = `${HEAD}
// a run of squares: its first, how many there are; or, with none across or up, the side of some,
// where the ground next to them may lie lower
layout(location=0) in vec4 a_run;
uniform mat4 u_vp;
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
uniform vec3 u_sun;
uniform vec3 u_eye;
${HAZE}
${PLAINLY}
${LIVING}
${CLOUDED}
${ICE}
in highp vec2 v_at;
out vec4 o_color;
void main() {
  vec3 c = living(plainly(v_at, dFdx(v_at), dFdy(v_at)), v_at, vec3(v_at, 0.0) - u_eye, 9.0);
  float far = distance(vec3(v_at, 0.0), u_eye);
  float a = u_ice.y > 0.0 ? clear(c, u_eye.z / far) * (1.0 - haze(far)) : 0.0;
  c *= clouded(v_at);
  o_color = vec4(hazed(c, far) * (1.0 - a), a);
}`;

/** Whoever throws a shadow on it: what shows of a thing, and where it stands. */
export type Throws = (casts: Distant['casts'], m: Mat4) => void;

export class Plain {
  private readonly p: Program;
  private readonly vao: WebGLVertexArrayObject;
  private readonly runs: WebGLBuffer;
  private readonly slant: EXT_texture_filter_anisotropic | null;
  private list = new Int16Array(4 * 256);
  tex: WebGLTexture | null = null;
  /** The corner of the world, and one over its size, as the shaders are told. */
  readonly at = new Float32Array(4);
  private whole: Area | null = null;
  private wide = 0;
  private high = 0;
  /** It as it is, and as it was before anything happened to it. */
  private points = new Uint8Array(0);
  private clean = new Uint8Array(0);
  /** Which of the world's squares are drawn for themselves in this frame. */
  private own = new Uint8Array(0);
  private cols = 0;
  /** What of it is not on the graphics chip yet. */
  private late: { x0: number; y0: number; x1: number; y1: number } | null = null;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    units: Readonly<Record<string, number>>,
  ) {
    this.p = new Program(gl, 'plain', VS, FS, units);
    this.vao = gl.createVertexArray();
    this.runs = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.runs);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.SHORT, false, 0, 0);
    gl.vertexAttribDivisor(0, 1);
    gl.bindVertexArray(null);
    this.slant = gl.getExtension('EXT_texture_filter_anisotropic');
  }

  get done(): boolean {
    return this.p.done;
  }

  /** Another world: this is all there is of it; or one that has no need of a picture. */
  lay(whole: Area | null): void {
    const { gl } = this;
    if (this.tex) gl.deleteTexture(this.tex);
    this.tex = null;
    this.whole = whole;
    this.late = null;
    if (!whole) return;
    [this.wide, this.high] = pointsOf(whole);
    this.points = new Uint8Array(this.wide * this.high * 4);
    this.clean = new Uint8Array(this.wide * this.high * 4);
    this.cols = Math.ceil((whole.x1 - whole.x0) / SQUARE);
    this.own = new Uint8Array(this.cols * Math.ceil((whole.y1 - whole.y0) / SQUARE));
    this.at.set([whole.x0, whole.y0, 1 / (whole.x1 - whole.x0), 1 / (whole.y1 - whole.y0)]);
    this.tex = texture(gl, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
    const halves = 32 - Math.clz32(Math.max(this.wide, this.high));
    gl.texStorage2D(gl.TEXTURE_2D, halves, gl.RGBA8, this.wide, this.high);
    const { slant } = this;
    if (slant) gl.texParameteri(gl.TEXTURE_2D, slant.TEXTURE_MAX_ANISOTROPY_EXT, SLANT);
  }

  /** Some rows of it have come. */
  put({ from, colours }: Rows): void {
    if (!this.whole) return;
    this.clean.set(colours, from * this.wide * 4);
    this.points.set(colours, from * this.wide * 4);
    this.changed(0, from, this.wide, from + colours.length / 4 / this.wide);
  }

  /** Better ones have come: whatever burnt on them meanwhile stays, and so do the shadows. */
  refine({ from, colours }: Rows): void {
    if (!this.whole) return;
    const { clean, points, wide } = this;
    for (let i = 0, k = from * wide * 4; i < colours.length; i += 4, k += 4) {
      const [r, g, b] = [k, k + 1, k + 2] as const;
      if (points[r] === clean[r] && points[g] === clean[g] && points[b] === clean[b]) {
        points[r] = colours[i]!;
        points[g] = colours[i + 1]!;
        points[b] = colours[i + 2]!;
      }
      clean[r] = colours[i]!;
      clean[g] = colours[i + 1]!;
      clean[b] = colours[i + 2]!;
    }
    this.changed(0, from, wide, from + colours.length / 4 / wide);
  }

  /** Work out the shadows on a stretch of it anew, or on all of it: `each` hands over what may
   * throw one there. */
  shade(slope: ArrayLike<number>, area: Area, each: (area: Area, to: Throws) => void): void {
    const { whole, wide, high, points } = this;
    if (!whole) return;
    const [x0, y0] = [
      Math.max(0, Math.floor((area.x0 - whole.x0) / POINT)),
      Math.max(0, Math.floor((area.y0 - whole.y0) / POINT)),
    ];
    const [x1, y1] = [
      Math.min(wide, Math.ceil((area.x1 - whole.x0) / POINT)),
      Math.min(high, Math.ceil((area.y1 - whole.y0) / POINT)),
    ];
    if (x0 >= x1 || y0 >= y1) return;
    for (let j = y0; j < y1; j++)
      for (let k = (x0 + j * wide) * 4 + 3, e = (x1 + j * wide) * 4; k < e; k += 4) points[k] = 255;
    const [sx, sy] = [slope[0]!, slope[1]!];
    each(area, ({ n, cells }, m) => {
      // its middle and its steps, right in points of the picture where the shadow of each falls
      const to = (i: number): readonly [number, number] => [
        (m[i]! - m[i + 2]! * sx) / POINT,
        (m[i + 1]! - m[i + 2]! * sy) / POINT,
      ];
      const [ax, ay] = to(0);
      const [bx, by] = to(4);
      const [cx, cy] = to(8);
      const [ox, oy] = to(12);
      for (let i = 0; i < cells.length; i += 3) {
        const [a, b, c] = [
          (cells[i]! + 0.5) * n,
          (cells[i + 1]! + 0.5) * n,
          (cells[i + 2]! + 0.5) * n,
        ];
        const u = Math.floor(ox + ax * a + bx * b + cx * c - whole.x0 / POINT - 0.5);
        const v = Math.floor(oy + ay * a + by * b + cy * c - whole.y0 / POINT - 0.5);
        for (let q = Math.max(v, y0); q <= v + 1 && q < y1; q++)
          for (let p = Math.max(u, x0); p <= u + 1 && p < x1; p++)
            points[(p + q * wide) * 4 + 3] = 0;
      }
    });
    this.changed(x0, y0, x1, y1);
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
    const { whole, wide, high, points, clean } = this;
    if (!whole) return;
    const [u, v, n] = [(x - whole.x0) / POINT, (y - whole.y0) / POINT, r / POINT + 1];
    const [x0, y0] = [Math.max(0, Math.floor(u - n)), Math.max(0, Math.floor(v - n))];
    const [x1, y1] = [Math.min(wide, Math.ceil(u + n)), Math.min(high, Math.ceil(v + n))];
    if (x0 >= x1 || y0 >= y1) return;
    for (let j = y0; j < y1; j++)
      for (let k = (x0 + j * wide) * 4, e = (x1 + j * wide) * 4; k < e; k += 4)
        for (let c = 0; c < 3; c++) points[k + c] = clean[k + c]!;
    this.changed(x0, y0, x1, y1);
  }

  private changed(x0: number, y0: number, x1: number, y1: number): void {
    const l = this.late;
    this.late = l
      ? {
          x0: Math.min(l.x0, x0),
          y0: Math.min(l.y0, y0),
          x1: Math.max(l.x1, x1),
          y1: Math.max(l.y1, y1),
        }
      : { x0, y0, x1, y1 };
  }

  /** Have the graphics chip know what changed. */
  send(unit: number): void {
    const { gl, late: l, tex } = this;
    if (!tex) return;
    bind(gl, unit, tex);
    if (!l) return;
    this.late = null;
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, this.wide);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, l.x0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, l.y0);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      l.x0,
      l.y0,
      l.x1 - l.x0,
      l.y1 - l.y0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      this.points,
    );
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
    if (i >= 0 && i < cols) own[i + (b - whole.y0 / SQUARE) * cols] = 1;
  }

  /** Draw it wherever that is not so; `lit` tells the program of the light and the eye. */
  draw(lit: (p: Program) => void): void {
    const { gl, whole, cols, own } = this;
    if (!whole) return;
    const [a0, b0] = [whole.x0 / SQUARE, whole.y0 / SQUARE];
    let n = 0;
    const run = (a: number, b: number, wide: number, high: number): void => {
      if ((n + 1) * 4 > this.list.length) {
        const more = new Int16Array(this.list.length * 2);
        more.set(this.list);
        this.list = more;
      }
      const o = n++ * 4;
      this.list[o] = a;
      this.list[o + 1] = b;
      this.list[o + 2] = wide;
      this.list[o + 3] = high;
    };
    for (let k = 0; k < own.length;) {
      const i = k % cols;
      const [a, b] = [a0 + i, b0 + Math.floor(k / cols)];
      if (own[k]) {
        // its sides, each seen from this one
        if (i + 1 < cols && !own[k + 1]) run(a + 1, b + 1, 0, -1);
        if (i > 0 && !own[k - 1]) run(a, b, 0, 1);
        if (own[k + cols] === 0) run(a + 1, b + 1, -1, 0);
        if (own[k - cols] === 0) run(a, b, 1, 0);
        k++;
        continue;
      }
      let long = 1;
      while (i + long < cols && !own[k + long]) long++;
      run(a, b, long, 1);
      k += long;
    }
    own.fill(0);
    if (!n) return;
    lit(this.p.use());
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.runs);
    gl.bufferData(gl.ARRAY_BUFFER, this.list.subarray(0, n * 4), gl.STREAM_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
    gl.bindVertexArray(null);
  }
}
