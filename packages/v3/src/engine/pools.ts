import { corners, sets } from './gl';
import { HEAD } from './shaders';

/** Numbers to one: where its middle is and how it is turned; half its sizes, how far beyond them it
 * fades out, and whether it is light; its colour. */
const SIZE = 11;

/**
 * Pools of shade and of light on the ground, there for a frame: how dark it is under a vehicle, how
 * bright about something that burns. What lies there is made so many times as dark or as bright.
 */
export class Pools {
  n = 0;
  private data = new Float32Array(SIZE * 64);
  private on: { vao: WebGLVertexArrayObject; buffer: WebGLBuffer }[] | null = null;
  private turn = 0;

  /** Shade over `long` by `wide` blocks (half of each) turned by `a`, gone `soft` blocks further
   * out; in the middle what is there is left `much` of its brightness. */
  shade(
    x: number,
    y: number,
    z: number,
    a: number,
    long: number,
    wide: number,
    soft: number,
    much: number,
  ): void {
    this.put(x, y, z, a, long, wide, soft, 0, much, much, much);
  }

  /** Light out to `r` blocks from a place: in the middle what is there gets so much brighter. */
  light(
    x: number,
    y: number,
    z: number,
    r: number,
    red: number,
    green: number,
    blue: number,
  ): void {
    this.put(x, y, z, 0, 0, 0, r, 1, red, green, blue);
  }

  /** A wave that runs through what lies there: its crest `r` blocks out from a place and `wide`
   * from there to where nothing is left of it, paler by so much (grass that is pressed flat shows its
   * silver side; it is never brighter, as by day nothing on the ground glows), with the dark of a
   * hollow behind it. */
  wave(x: number, y: number, z: number, r: number, wide: number, much: number): void {
    this.put(x, y, z, 0, r, r, wide * 2, 2, much * 0.3, much * 0.36, much);
  }

  private put(...of: readonly number[]): void {
    const o = this.n++ * SIZE;
    if (o === this.data.length) {
      const more = new Float32Array(o * 2);
      more.set(this.data);
      this.data = more;
    }
    this.data.set(of, o);
  }

  /** Hand them to the chip. */
  send(gl: WebGL2RenderingContext): void {
    if (!this.n) return;
    this.on ??= [0, 1, 2].map(() => {
      const vao = gl.createVertexArray();
      const buffer = gl.createBuffer();
      corners(gl, vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      for (const [k, n, at] of [
        [0, 4, 0],
        [1, 4, 4],
        [2, 3, 8],
      ] as const) {
        gl.enableVertexAttribArray(k);
        gl.vertexAttribDivisor(k, 1);
        gl.vertexAttribPointer(k, n, gl.FLOAT, false, SIZE * 4, at * 4);
      }
      return { vao, buffer };
    });
    this.turn = (this.turn + 1) % 3;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.on[this.turn]!.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.data, gl.DYNAMIC_DRAW, 0, this.n * SIZE);
  }

  /** Lay them over what has been drawn, with their own program at work, and forget them; no depth is written
   * meanwhile, and what they are laid over with stays on. */
  draw(gl: WebGL2RenderingContext): void {
    if (!this.n) return;
    // what is there, times this; and, for light, as it was besides
    sets(gl, gl.BLEND, true);
    gl.blendFuncSeparate(gl.DST_COLOR, gl.SRC_ALPHA, gl.ZERO, gl.ONE);
    sets(gl, gl.POLYGON_OFFSET_FILL, true);
    gl.polygonOffset(-1, -60);
    corners(gl, this.on![this.turn]!.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.n);
    sets(gl, gl.POLYGON_OFFSET_FILL, false);
    this.n = 0;
  }
}

export const POOL_VS = `${HEAD}
layout(location=0) in vec4 a_at;
layout(location=1) in vec4 a_size;
layout(location=2) in vec3 a_color;
out vec2 v_p;
flat out vec4 v_size;
flat out vec3 v_color;
void main() {
  int k = int[6](0, 1, 2, 0, 2, 3)[gl_VertexID];
  v_p = vec2(k == 1 || k == 2 ? 1.0 : -1.0, k >= 2 ? 1.0 : -1.0) * (a_size.xy + a_size.z);
  float c = cos(a_at.w), s = sin(a_at.w);
  v_size = a_size;
  v_color = a_color;
  gl_Position = u_vp * vec4(a_at.xy + vec2(v_p.x * c - v_p.y * s, v_p.x * s + v_p.y * c), a_at.z, 1.0);
}`;
export const POOL_FS = `${HEAD}
in vec2 v_p;
flat in vec4 v_size;
flat in mediump vec3 v_color;
out vec4 o_color;
void main() {
  if (v_size.w > 1.5) {
    float d = (length(v_p) - v_size.x) / v_size.z;   // from its crest, -1 to 1 for as wide as it is
    float crest = max(1.0 - d * d * 4.0, 0.0), hollow = max(1.0 - (d + 0.6) * (d + 0.6) * 4.0, 0.0);
    o_color = vec4(v_color * crest * crest, 1.0 - 0.35 * v_color.b * hollow);
    return;
  }
  // a box with round corners, and what is as broad as it is long is as good as a circle
  float round = min(v_size.x, v_size.y) * 0.6;
  float e = max(length(max(abs(v_p) - v_size.xy + round, 0.0)) - round, 0.0) / v_size.z;
  float k = max(1.0 - e * e, 0.0);
  k *= k;
  o_color = v_size.w > 0.5 ? vec4(v_color * k, 1.0) : vec4(mix(vec3(1.0), v_color, k), 0.0);
}`;
