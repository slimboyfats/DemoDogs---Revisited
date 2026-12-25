import { bind, Program, texture } from './gl';
import { HEAD } from './shaders';

/** One picture on the sheet: its upper left corner there and how wide and high it is, in the sheet's own
 * points; how big it is on the page; and where in it the place is that is put somewhere there, from that
 * corner. */
export interface Stamp {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly wide: number;
  readonly high: number;
  readonly ox: number;
  readonly oy: number;
}

/** Numbers to one of them: its middle and half its size; which way it is turned, how round its corners
 * and how broad its edge; where on the sheet it is, or how its sides lean and what part of a ring it is;
 * its colour and that of its edge. */
const SIZE = 12;
/** What a box leans and how broad a ring is goes to the chip in so many parts of a point. */
const PARTS = 16;
/** For how many there is room at first. */
const ROOM = 256;

/**
 * What goes about over the picture: names, arrows, what is counted. All of it lies on one sheet that is
 * painted before a round (ui/ink.ts), and is drawn in one go once the picture is on the screen, as sharp
 * as that is, however sharp the picture.
 *
 * As parts of the page the same cost a tenth of all the page's work: for each one that has moved the
 * browser puts all there is over the picture together anew, sixty times a second or more.
 */
export class Signs {
  private readonly program: Program;
  private readonly tex: WebGLTexture;
  /** How big the sheet is. */
  private sheet = { w: 1, h: 1 };
  private floats = new Float32Array(SIZE * ROOM);
  private ints = new Uint32Array(this.floats.buffer);
  private halves = new Uint16Array(this.floats.buffer);
  private readonly vaos: { vao: WebGLVertexArrayObject; buffer: WebGLBuffer }[] = [];
  private turn = 0;
  /** How many there are in this picture. */
  n = 0;
  /** The page, and how many points of the screen there are to one of it. */
  private page = { w: 1, h: 1, fine: 1 };
  /** Where what comes next stands, how big and how much of it one sees, and which way it is turned. */
  private x = 0;
  private y = 0;
  private size = 1;
  private much = 255;
  private c = 1;
  private s = 0;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly units: { readonly u_sheet: number },
  ) {
    this.program = new Program(gl, 'signs', SIGN_VS, SIGN_FS, units);
    this.tex = texture(gl, gl.LINEAR);
    gl.texImage2D(
      ...([gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE] as const),
      new Uint8Array(4),
    );
    // three buffers, so that none is written to while the chip still draws from it
    for (let i = 0; i < 3; i++) {
      const vao = gl.createVertexArray();
      const buffer = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      const [step, bytes] = [SIZE * 4, gl.UNSIGNED_BYTE];
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, step, 0);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, step, 16);
      gl.vertexAttribPointer(2, 4, gl.UNSIGNED_SHORT, false, step, 32);
      gl.vertexAttribPointer(3, 4, bytes, true, step, 40);
      gl.vertexAttribPointer(4, 4, bytes, true, step, 44);
      for (let k = 0; k < 5; k++) {
        gl.enableVertexAttribArray(k);
        gl.vertexAttribDivisor(k, 1);
      }
      this.vaos.push({ vao, buffer });
    }
    gl.bindVertexArray(null);
  }

  /** Whether what draws them has been made ready. */
  get done(): boolean {
    return this.program.done;
  }

  /** How wide and high the picture on the screen is, in its own points. */
  get screen(): { readonly width: number; readonly height: number } {
    return this.gl.canvas;
  }

  /** All that is on the sheet, so many points across and down of what is painted there. */
  paper(from: HTMLCanvasElement, w: number, h: number): void {
    const { gl } = this;
    this.sheet = { w, h };
    this.spoken(() =>
      gl.texImage2D(
        ...([gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE] as const),
        from,
      ),
    );
  }

  /** Something more on it, its upper left corner there. */
  adds(from: HTMLCanvasElement, x: number, y: number): void {
    const { gl } = this;
    const { width, height } = from;
    this.spoken(() =>
      gl.texSubImage2D(
        ...([gl.TEXTURE_2D, 0, x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE] as const),
        from,
      ),
    );
  }

  /** What is half see-through keeps as much of its colour as there is of it, or what is white would have a
   * dark seam. */
  private spoken(does: () => void): void {
    const { gl } = this;
    bind(gl, this.units.u_sheet, this.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    does();
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }

  /** Those of another picture come now, on a page so wide and high. */
  begins(w: number, h: number): void {
    this.n = 0;
    this.page = { w, h, fine: this.gl.canvas.width / w };
    this.at(0, 0);
  }

  /** What comes next stands there on the page, so big, turned like that, and `much` of it is to be seen.
   * What is neither goes by whole points of the screen, or it would be blurred. */
  at(x: number, y: number, size = 1, turned = 0, much = 1): void {
    const { fine } = this.page;
    this.x = Math.round(x * fine) / fine;
    this.y = Math.round(y * fine) / fine;
    this.size = size;
    this.much = Math.round(much * 255);
    this.c = Math.cos(turned);
    this.s = Math.sin(turned);
  }

  /** One off the sheet, its own place there, in the colour it is to have if it is white itself; `more`:
   * so many times as big as it is. */
  stamp(s: Stamp, x: number, y: number, color = 0xffffffff, more = 1): void {
    const { fine } = this.page;
    if (this.size === 1 && more === 1 && !this.s) {
      x = Math.round(x * fine) / fine;
      y = Math.round(y * fine) / fine;
    }
    const [w, h] = [(s.wide / 2) * more, (s.high / 2) * more];
    const o = this.add(x - s.ox * more + w, y - s.oy * more + h, w, h, 0, -1, color, 0);
    this.more(o, s.x, s.y, s.x + s.w, s.y + s.h);
  }

  /** One off the sheet made so wide and high, its upper left corner there. */
  spread(s: Stamp, x: number, y: number, wide: number, high: number, color = 0xffffffff): void {
    const o = this.add(x + wide / 2, y + high / 2, wide / 2, high / 2, 0, -1, color, 0);
    this.more(o, s.x, s.y, s.x + s.w, s.y + s.h);
  }

  /** A plain box with its upper left corner there, `round` at its corners, and an edge about it. */
  box(
    x: number,
    y: number,
    wide: number,
    high: number,
    round: number,
    color: number,
    edge = 0,
    rim = 0,
  ): void {
    const [w, h] = [wide / 2, high / 2];
    // (where there is no edge the box itself ends softly)
    const o = this.add(x + w, y + h, w, h, round, edge, color, edge ? rim : color);
    this.more(o, 0, 0, 0, 0);
  }

  /** The same with sides that lean: by so much its left one comes in on the way down, and its right
   * one. */
  leans(
    x: number,
    y: number,
    wide: number,
    high: number,
    left: number,
    right: number,
    color: number,
  ): void {
    const [w, h] = [wide / 2, high / 2];
    const o = this.add(x + w, y + h, w, h, 0, 0, color, color);
    const k = this.size * PARTS;
    this.more(o, left * k, right * k, 0, 0);
  }

  /** A ring about there, so far out to its outer side and so broad: `part` of it from the top and round
   * with the clock in one colour, and in the other one what is left. */
  ring(
    x: number,
    y: number,
    out: number,
    broad: number,
    part: number,
    color: number,
    rest: number,
  ): void {
    const o = this.add(x, y, out, out, out, 0, color, rest);
    const k = this.size * PARTS;
    this.more(o, 0, 0, Math.max(0, Math.min(1, part)) * 65535, Math.max(1, broad * k));
  }

  private more(o: number, a: number, b: number, c: number, d: number): void {
    const { halves } = this;
    const k = o * 2 + 16;
    halves[k] = a;
    halves[k + 1] = b;
    halves[k + 2] = c;
    halves[k + 3] = d;
  }

  private add(
    x: number,
    y: number,
    w: number,
    h: number,
    round: number,
    edge: number,
    color: number,
    rim: number,
  ): number {
    const o = this.n++ * SIZE;
    if (o === this.floats.length) this.grows();
    const { floats: f, ints, size, c, s } = this;
    f[o] = this.x + (x * c - y * s) * size;
    f[o + 1] = this.y + (x * s + y * c) * size;
    f[o + 2] = w * size;
    f[o + 3] = h * size;
    f[o + 4] = c;
    f[o + 5] = s;
    f[o + 6] = round * size;
    f[o + 7] = edge * size;
    ints[o + 10] = this.thin(color);
    ints[o + 11] = this.thin(rim);
    return o;
  }

  /** As much of a colour as there is to be seen of what comes now. */
  private thin(color: number): number {
    const { much } = this;
    if (much === 255) return color;
    return ((color & 0xffffff) | (Math.round(((color >>> 24) * much) / 255) << 24)) >>> 0;
  }

  private grows(): void {
    const more = new Float32Array(this.floats.length * 2);
    more.set(this.floats);
    this.floats = more;
    this.ints = new Uint32Array(more.buffer);
    this.halves = new Uint16Array(more.buffer);
  }

  /** Draw them over the picture that is on the screen by now: once more, if that was drawn once more. */
  draw(): void {
    const { gl, n, page, sheet, tex, units } = this;
    if (!n) return;
    const { width, height } = gl.canvas;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    this.turn = (this.turn + 1) % 3;
    const { vao, buffer } = this.vaos[this.turn]!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, n * SIZE * 4, gl.DYNAMIC_DRAW);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.floats, 0, n * SIZE);
    bind(gl, units.u_sheet, tex);
    const p = this.program.use();
    gl.uniform3f(p.u('u_page'), 2 / page.w, 2 / page.h, width / page.w);
    gl.uniform2f(p.u('u_one'), 1 / sheet.w, 1 / sheet.h);
    for (const what of [gl.DEPTH_TEST, gl.CULL_FACE]) gl.disable(what);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  }

  /** Draw one nobody sees, so that the first one that is seen is not the first there is. */
  rehearse(): void {
    this.begins(1, 1);
    this.box(0, 0, 0, 0, 0, 0);
    this.draw();
    this.n = 0;
  }
}

/** The corners of one: turned, and put where it stands. */
export const SIGN_VS = `${HEAD}
layout(location = 0) in vec4 a_at;     // its middle on the page, and half of how wide and high it is
layout(location = 1) in vec4 a_turn;   // which way its upper edge runs; how round, and how broad its edge
layout(location = 2) in vec4 a_from;   // where on the sheet it is: left, top, right and bottom; of a
                                       // box how its sides lean, what part of a ring, and how broad
layout(location = 3) in vec4 a_color;
layout(location = 4) in vec4 a_rim;
uniform vec3 u_page;                   // two over its width and its height, points of the screen to one of it
uniform vec2 u_one;                    // one over the width and the height of the sheet
out vec2 v_uv;
out vec2 v_off;                        // how far from its middle, in points of the screen
flat out vec4 v_box;                   // half of how wide and high, how round, how broad its edge, in those
flat out vec4 v_more;                  // how a box leans; what part of it a ring is, and how broad
flat out vec4 v_color;
flat out vec4 v_rim;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  // a box ends softly, so it takes a point more to all sides
  vec2 half_ = a_at.zw + (a_turn.w < 0.0 ? 0.0 : a_turn.w + 1.0 / u_page.z);
  vec2 p = (c * 2.0 - 1.0) * half_;
  vec2 q = a_at.xy + vec2(p.x * a_turn.x - p.y * a_turn.y, p.x * a_turn.y + p.y * a_turn.x);
  gl_Position = vec4(q.x * u_page.x - 1.0, 1.0 - q.y * u_page.y, 0.0, 1.0);
  v_uv = mix(a_from.xy, a_from.zw, c) * u_one;
  v_off = p * u_page.z;
  v_box = vec4(a_at.zw, a_turn.zw) * u_page.z;
  v_more = a_from * vec4(vec2(u_page.z / ${PARTS}.0), 1.0 / 65535.0, u_page.z / ${PARTS}.0);
  v_color = vec4(a_color.rgb * a_color.a, a_color.a);
  v_rim = vec4(a_rim.rgb * a_rim.a, a_rim.a);
}`;

/** What is on the sheet, in its colour; or a box with round corners and an edge, both ending softly, its
 * sides upright or not; or a ring, of which there is so much. */
export const SIGN_FS = `${HEAD}
uniform mediump sampler2D u_sheet;
in vec2 v_uv;
in vec2 v_off;
flat in vec4 v_box;
flat in vec4 v_more;
flat in mediump vec4 v_color;
flat in mediump vec4 v_rim;
out vec4 o_color;
void main() {
  if (v_box.w < 0.0) {
    o_color = textureLod(u_sheet, v_uv, 0.0) * v_color;
    return;
  }
  if (v_more.w > 0.0) {
    float out_ = length(v_off);
    float there = clamp(0.5 + v_box.x - out_, 0.0, 1.0) * clamp(0.5 + out_ - v_box.x + v_more.w, 0.0, 1.0);
    float round_ = fract(atan(v_off.x, -v_off.y) * 0.1591549);
    float is = clamp(0.5 + (v_more.z - round_) * 6.2831853 * out_, 0.0, 1.0);
    o_color = mix(v_rim, v_color, is) * there;
    return;
  }
  vec2 q = abs(v_off) - v_box.xy + v_box.z;
  float far = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - v_box.z;
  // a side that leans: how far over it one is, straight away from it
  float high = max(v_box.y, 0.5);
  float down = 0.5 + 0.5 * v_off.y / high;
  vec2 lean = v_more.xy / (2.0 * high);
  vec2 over = vec2(-v_off.x, v_off.x) - v_box.x + v_more.xy * down;
  far = max(far, max(over.x / sqrt(1.0 + lean.x * lean.x), over.y / sqrt(1.0 + lean.y * lean.y)));
  o_color = mix(v_rim, v_color, clamp(0.5 - far, 0.0, 1.0)) * clamp(0.5 + v_box.w - far, 0.0, 1.0);
}`;
