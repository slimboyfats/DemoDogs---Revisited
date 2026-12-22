import { compile, type Sources, uniforms } from './gl';
import { CKind } from './cells';
import { RELIEF_GLSL } from './relief-layer';
import { TURN_GLSL } from '../turn';

/**
 * How much smoke hangs where, as a small picture of the screen: every cell of gas is one soft
 * spot added into it. The gas is drawn as single hard cells (gas-gpu.ts); this is what makes a
 * cloud of them a body. A cell asks it how much smoke lies between it and the sun, so a cloud is
 * bright on top and dark in its belly, and how much fire burns beside it; and the ground asks it
 * for the cloud's shadow.
 */

/** Device px a texel of the picture covers. */
const FINE = 4;
/** Heights are kept against this, in art px. */
const HIGH = 80;

const BULK_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec4 a0; // x y z vx
layout(location = 1) in vec4 a1; // vy vz age life
uniform float u_lag; // seconds this frame is behind the last tick (between.ts)
layout(location = 2) in vec4 a2; // th kind rgb seed
uniform vec2 u_view;
uniform vec2 u_origin;
uniform float u_scale;
uniform float u_ys;
uniform float u_cosP;${RELIEF_GLSL}${TURN_GLSL}
out vec4 v_much;
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = 0.0;
  v_much = vec4(0.0);
  float life = a1.w;
  float age = a1.z;
  if (age >= life) return;
  int k = int(a2.y + 0.5);
  float t = age / life;
  float big = 2.4;
  float fade = min(1.0, (1.0 - t) * 2.2);
  float hot = 0.0;
  if (k == ${CKind.Fire}) hot = t < 0.42 ? 1.0 : 0.0;
  else if (k == ${CKind.Bang}) hot = 1.0;
  else if (k != ${CKind.Wisp} && k != ${CKind.Fog} && k != ${CKind.Tyre}) return;
  float d = (hot > 0.5 ? 0.0 : k == ${CKind.Fog} ? 0.11 : 0.1) * fade;
  v_much = vec4(d, d * clamp(a0.z / ${HIGH}.0, 0.0, 1.0), hot * 0.045 * fade, 0.0);
  if (k == ${CKind.Tyre}) {
    // tyre smoke is all body: big soft spots that swell as they thin (see CLOUD_FS)
    big = mix(5.0, 13.0, sqrt(t)) * (0.75 + a2.x * 0.5);
    v_much = vec4(0.0, 0.0, 0.0, 0.3 * min(1.0, t * 9.0 + 0.35) * pow(1.0 - t, 1.3));
  }
  vec3 p = vec3(a0.xy - vec2(a0.w, a1.x) * u_lag, max(0.0, a0.z - a1.y * u_lag));
  vec2 vp = over(toView(p.xy), (p.z + groundAt(p.xy)) * u_cosP / u_ys);
  vec2 px = u_origin + vec2(vp.x, vp.y * u_ys) * u_scale;
  gl_Position = vec4(px.x / u_view.x * 2.0 - 1.0, 1.0 - px.y / u_view.y * 2.0, 0.0, 1.0);
  gl_PointSize = max(3.0, u_scale * big / ${FINE}.0);
}`;

const BULK_FS = `#version 300 es
precision mediump float;
in vec4 v_much;
out vec4 o;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  o = v_much * max(0.0, 1.0 - dot(q, q));
}`;

/**
 * How far from its shadow on the ground at screen px `p` (y up) a puff of smoke is seen, per px of
 * its height: the sun's throw, and the height itself, which leans away from the spot the 3D camera
 * stands over (`u_lean`: that spot in px, y up, and the lift a px over the eye's height; 0: the
 * plain view, where height goes straight up the picture and is in `u_reach` already).
 */
const LEAN_GLSL = `vec2 thrown(vec2 p) {
  vec2 r = vec2(u_reach.x, -u_reach.y);
  return u_lean.z > 0.0 ? r - (p - u_lean.xy) * u_lean.z : r;
}`;

/** The shadow is drawn in tiles of the screen, and a tile no cloud shades is left out. */
const TILES = 24;

const VEIL_VS = `#version 300 es
precision highp float;
uniform sampler2D u_bulk;
uniform vec2 u_view;
uniform vec2 u_reach; // screen px a shadow is thrown per px of height, y down
uniform vec3 u_lean;  // how a height leans on the screen: see thrown()
${LEAN_GLSL}
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vec2 n = vec2(${TILES}.0, ${TILES / 2}.0);
  vec2 tile = vec2(gl_InstanceID % ${TILES}, gl_InstanceID / ${TILES});
  float any = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 to = (tile + 0.5) / n - thrown((tile + 0.5) / n * u_view) * (5.0 + float(i) * 11.0) / u_view;
    any += textureLod(u_bulk, to, 4.0).r + textureLod(u_bulk, to + 0.4 / n, 4.0).r + textureLod(u_bulk, to - 0.4 / n, 4.0).r
      + textureLod(u_bulk, to + vec2(0.4, -0.4) / n, 4.0).r + textureLod(u_bulk, to + vec2(-0.4, 0.4) / n, 4.0).r;
  }
  if (any < 0.03) return;
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  gl_Position = vec4((tile + corner) / n * 2.0 - 1.0, 0.0, 1.0);
}`;

const CLOUD_VS = `#version 300 es
void main() {
  gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0);
}`;

/** The cloud's shadow, laid over what it falls on. */
const VEIL_FS = `#version 300 es
precision highp float;
uniform highp sampler2D u_bulk;
uniform highp vec2 u_view;
uniform highp vec2 u_reach;
uniform highp vec3 u_lean;
uniform float u_shade;
out vec4 o;
${LEAN_GLSL}
void main() {
  // (looked for where a cloud hanging at each of a few heights would throw it here, a little
  // blurred, as a shadow from up there is)
  float d = 0.0;
  vec2 by = thrown(gl_FragCoord.xy);
  for (int i = 0; i < 4; i++)
    d += textureLod(u_bulk, (gl_FragCoord.xy - by * (5.0 + float(i) * 11.0)) / u_view, 1.6).r;
  float a = (1.0 - exp(-d * 0.6)) * u_shade;
  if (a < 0.004) discard;
  o = vec4(vec3(0.02, 0.035, 0.1) * a, a);
}`;

/**
 * Tyre smoke: a thick pale cloud, drawn from how much of it hangs at each place and not cell by
 * cell. It is as pixelly as the rest (looked at once a fine cell, its edge and its shades in hard
 * steps with a little grain between them), bright on the sun's side and grey on the other.
 */
const CLOUD_FS = `#version 300 es
precision highp float;
uniform highp sampler2D u_bulk;
uniform highp vec2 u_view;
uniform highp vec4 u_grid; // the fine grid: where it starts (px, y up) and its step
uniform vec3 u_ray;
uniform vec3 u_amb;
out vec4 o;
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  vec2 cell = floor((gl_FragCoord.xy - u_grid.xy) / u_grid.z);
  vec2 uv = (u_grid.xy + (cell + 0.5) * u_grid.z) / u_view;
  float d = textureLod(u_bulk, uv, 0.0).a;
  if (d < 0.03) discard;
  float g = grain(cell);
  float a = floor((1.0 - exp(-d * 3.0)) * 7.0 + g * 0.8) / 7.0;
  if (a <= 0.0) discard;
  vec2 st = u_ray.xy / u_view;
  float over = textureLod(u_bulk, uv + st * 9.0, 0.0).a + textureLod(u_bulk, uv + st * 22.0, 0.0).a;
  float under = textureLod(u_bulk, uv - st * 12.0, 0.0).a;
  float l = clamp(0.62 + 0.42 * exp(-over * 1.5) + clamp((under - over * 0.5) * 0.35, -0.16, 0.16), 0.0, 1.0);
  l = floor(l * 6.0 + g) / 6.0;
  vec3 c = mix(vec3(0.5, 0.52, 0.6), vec3(0.98, 0.97, 0.95), l) * u_amb;
  a = min(0.9, a);
  o = vec4(c * a, a);
}`;

/** For a vertex shader that draws the cells: how the sun and the fire beside it light one. */
export const BULK_GLSL = `
uniform sampler2D u_bulk;
uniform vec3 u_ray; // screen px towards the light, y up; how much there is of all this
vec3 bodied(vec3 c, vec2 uv, float z, float th, float lit) {
  if (u_ray.z <= 0.0) return c;
  vec4 here = textureLod(u_bulk, uv, 0.0);
  vec2 st = u_ray.xy / u_view;
  float over = textureLod(u_bulk, uv + st * 7.0, 0.0).r + textureLod(u_bulk, uv + st * 16.0, 0.0).r + textureLod(u_bulk, uv + st * 30.0, 0.0).r;
  float under = textureLod(u_bulk, uv - st * 12.0, 0.0).r;
  float clear = exp(-over * 0.85);
  // which way this part of the cloud faces: out towards the light, or away from it
  float face = clamp((under - over * 0.4) * 0.7, -0.35, 0.35);
  float high = clamp((z - here.g / max(here.r, 0.004) * ${HIGH}.0) / 14.0, -1.0, 1.0);
  float l = 0.5 + 0.62 * clear + face * 0.5 + high * 0.12;
  // in the same hard steps as the rest
  l = floor(l * 7.0 + th) / 7.0;
  // (soot in the sun is grey, not black: only what lies in its own shade is that dark)
  c = mix(c, c * 0.8 + vec3(0.24, 0.225, 0.22), u_ray.z * 0.8);
  c *= mix(vec3(1.0), mix(vec3(0.62, 0.68, 0.86), vec3(1.05, 1.03, 0.98), clamp(l, 0.0, 1.0)) * l, u_ray.z * lit);
  float fire = here.b + 0.5 * textureLod(u_bulk, uv - vec2(0.0, 14.0) / u_view, 0.0).b;
  return c + vec3(1.0, 0.42, 0.1) * min(0.8, fire * 1.5) * (0.5 + 0.5 * th);
}
// A flame is white hot only where there is a lot of it: it goes to orange and red at its edges.
vec3 burning(vec3 c, vec2 uv, float th) {
  if (u_ray.z <= 0.0) return c;
  float heat = textureLod(u_bulk, uv, 0.0).b + 0.4 * textureLod(u_bulk, uv - vec2(0.0, 16.0) / u_view, 0.0).b;
  float k = floor((heat * 1.6 + th * 0.35) * 4.0) / 4.0;
  return c * mix(vec3(0.95, 0.5, 0.2), vec3(1.0), clamp(k, 0.0, 1.0));
}`;

export class GasBulk {
  private readonly fbo: WebGLFramebuffer;
  private tex: WebGLTexture | null = null;
  private w = 0;
  private h = 0;
  private readonly prog: WebGLProgram;
  private readonly veil: WebGLProgram;
  private readonly vu;
  private readonly cloudy: WebGLProgram;
  private readonly cu;
  private readonly empty: WebGLVertexArrayObject;
  readonly u;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.fbo = gl.createFramebuffer();
    this.empty = gl.createVertexArray();
    this.prog = compile(gl, BULK_VS, BULK_FS);
    this.veil = compile(gl, VEIL_VS, VEIL_FS);
    this.cloudy = compile(gl, CLOUD_VS, CLOUD_FS);
    this.cu = uniforms(gl, this.cloudy, ['u_bulk', 'u_view', 'u_grid', 'u_ray', 'u_amb'] as const);
    this.u = uniforms(gl, this.prog, [
      'u_view',
      'u_lag',
      'u_origin',
      'u_scale',
      'u_ys',
      'u_cosP',
      'u_relief',
      'u_rgrid',
      'u_rface',
    ] as const);
    this.vu = uniforms(gl, this.veil, [
      'u_bulk',
      'u_view',
      'u_reach',
      'u_shade',
      'u_lean',
    ] as const);
  }

  /** The picture, cleared and bound to be added into, with the program that adds to it in use. */
  begin(W: number, H: number): WebGLProgram {
    const gl = this.gl;
    const w = Math.ceil(W / FINE);
    const h = Math.ceil(H / FINE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    if (!this.tex || w !== this.w || h !== this.h) {
      this.w = w;
      this.h = h;
      this.tex ??= gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ] as const)
        gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.prog);
    return this.prog;
  }

  /** The picture on texture unit `unit`. */
  bind(unit: number): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.activeTexture(gl.TEXTURE0);
  }

  /** Lay the shadow of the smoke over the frame bound (blending premultiplied). */
  shadow(
    W: number,
    H: number,
    reach: readonly [number, number],
    shade: number,
    lean: readonly [number, number, number] = [0, 0, 0],
  ): void {
    const gl = this.gl;
    gl.useProgram(this.veil);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1i(this.vu.u_bulk, 0);
    gl.uniform2f(this.vu.u_view, W, H);
    gl.uniform2f(this.vu.u_reach, reach[0], reach[1]);
    gl.uniform1f(this.vu.u_shade, shade);
    gl.uniform3f(this.vu.u_lean, lean[0], lean[1], lean[2]);
    gl.bindVertexArray(this.empty);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, (TILES * TILES) / 2);
    gl.bindVertexArray(null);
  }

  /** Lay the tyre smoke over the frame bound (blending premultiplied), on the grid of `v`. */
  cloud(
    v: { w: number; h: number; ox: number; oy: number; scale: number; grid: number },
    ray: Float32Array,
    amb: Float32Array | readonly number[],
  ): void {
    const gl = this.gl;
    const u = this.cu;
    const step = v.scale / v.grid;
    gl.useProgram(this.cloudy);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(u.u_bulk, 0);
    gl.uniform2f(u.u_view, v.w, v.h);
    // (the grid starts at the world's own corner, so the grain moves with the road)
    const at = (o: number) => ((o % step) + step) % step;
    gl.uniform4f(u.u_grid, at(v.ox), at(v.h - v.oy), step, 0);
    gl.uniform3fv(u.u_ray, ray);
    gl.uniform3f(u.u_amb, amb[0]!, amb[1]!, amb[2]!);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  dispose(): void {
    this.gl.deleteFramebuffer(this.fbo);
    this.gl.deleteTexture(this.tex);
    this.gl.deleteVertexArray(this.empty);
  }
}

export const GAS_BULK_PROGRAMS: readonly Sources[] = [
  [BULK_VS, BULK_FS],
  [VEIL_VS, VEIL_FS],
  [CLOUD_VS, CLOUD_FS],
];
