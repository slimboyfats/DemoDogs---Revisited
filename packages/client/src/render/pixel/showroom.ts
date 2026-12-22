/**
 * The menu's car stand, on the race's own idea of a car: solid blocks of pixels, each found by
 * walking the eye's ray through its cells (voxel-shaders.ts is the race's; this is the small one
 * for one car, with a hall of its own round it).
 *
 * A frame is four draws of the same boxes: from the key light, how high the car stands along each
 * of its rays (`MAP`: the car's shadow on the stand, and on itself); upside down under the stand,
 * for its reflection in the gloss; the shadow laid on the stand; and the car, lit. What a mirror
 * shows is a studio worked out in the shader: the yellow stand under the car (its stripes where
 * the ray meets the floor), the blue hall round it, a long soft light overhead and a band of
 * light low down. It stays still while the car turns, so the reflections slide over the car as
 * they would on a real one. One context for the page, shared by every stand. Where there is no
 * WebGL2 the stand is drawn on the canvas, slice by slice (see ui/garage.ts).
 */

import { SHINE_FLAKE, SHINE_PANE } from '@demodogs/shared';
import type { Strip } from '../stack';
import { settle } from '../strips';
import { AZS, ELS, bakeAux } from './aux';
import { BANDS_GLSL, SHINE_GLSL } from './glass-bands';
import { compile, prelink } from './gl';

/** The stand's own light: the way to it, and how far a shadow is thrown for each px of height. */
const KEY = [-0.55, -0.35, 1] as const;
/** The shadow map: this many texels a side over this many art px of the stand, as high as that. */
const MAP = 384;
const MAP_OF = 64;
const MAP_HIGH = 48;

/** A box of cells, by the instance: see `Showroom.slice` for what is in it. */
const BOX_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec4 a_at;    // the middle of its lowest slice on the stand (art px), its turn
layout(location = 1) in vec4 a_part;  // the cells drawn: x0, y0, x1, y1
layout(location = 2) in vec4 a_run;   // first slice, one past its last, cells an art px, how solid
layout(location = 3) in vec4 a_strip; // a slice's size, slices to a row, the middle of the part (x)
uniform int u_mode;    // 0 the car, 1 its reflection, 2 from the key light
uniform vec2 u_view;
uniform vec4 u_cam;    // device px of the stand's middle, device px an art px, how squashed
uniform float u_zk;    // device px a px of height lifts
uniform vec3 u_eye;    // towards the eye
uniform vec3 u_key;    // towards the light
out vec3 v_loc;
flat out vec3 v_dir;
flat out vec3 v_lo;
flat out vec3 v_hi;
flat out vec3 v_strip;
flat out vec2 v_cs;
flat out vec3 v_org;
flat out float v_res;
flat out float v_alpha;
flat out int v_face;
void main() {
  float c = cos(a_at.w), s = sin(a_at.w);
  float res = a_run.z;
  vec3 lo = vec3(a_part.xy, a_run.x), hi = vec3(a_part.zw, a_run.y);
  vec3 to = u_mode == 2 ? u_key : u_mode == 1 ? vec3(u_eye.xy, -u_eye.z) : u_eye;
  // the way the ray goes, in cells
  vec3 d = -vec3(c * to.x + s * to.y, -s * to.x + c * to.y, to.z);
  d /= max(abs(d.x), max(abs(d.y), abs(d.z)));
  int f = gl_VertexID / 6, k = gl_VertexID % 6;
  vec2 q = vec2(k == 1 || k == 2 || k == 4 ? 1.0 : 0.0, k == 2 || k == 4 || k == 5 ? 1.0 : 0.0);
  float near = d[f] > 0.0 ? 0.0 : 1.0;
  vec3 loc = mix(lo, hi, f == 0 ? vec3(near, q) : f == 1 ? vec3(q.x, near, q.y) : vec3(q, near));
  vec2 mid = a_strip.w < 0.0 ? a_strip.xy * 0.5 : (a_part.xy + a_part.zw) * 0.5;
  vec3 org = vec3(a_at.xyz);
  vec3 l = (loc - vec3(mid, a_run.x)) / res;
  vec3 w = org + vec3(c * l.x - s * l.y, s * l.x + c * l.y, l.z);
  if (u_mode == 2) gl_Position = vec4((w.xy - w.z * u_key.xy / u_key.z) / ${MAP_OF / 2}.0, 0.0, 1.0);
  else {
    float z = u_mode == 1 ? -w.z : w.z;
    vec2 px = u_cam.xy + vec2(w.x * u_cam.z, w.y * u_cam.z * u_cam.w - z * u_zk);
    gl_Position = vec4(px.x / u_view.x * 2.0 - 1.0, 1.0 - px.y / u_view.y * 2.0, 0.0, 1.0);
  }
  v_loc = loc;
  v_dir = d;
  v_lo = lo;
  v_hi = hi;
  v_strip = a_strip.xyz;
  v_cs = vec2(c, s);
  v_org = org - vec3(c * mid.x - s * mid.y, s * mid.x + c * mid.y, a_run.x) / res;
  v_res = res;
  v_alpha = a_run.w;
  v_face = f;
}`;

const WALK = `
in vec3 v_loc;
flat in vec3 v_dir;
flat in vec3 v_lo;
flat in vec3 v_hi;
flat in vec3 v_strip;
flat in vec2 v_cs;
flat in vec3 v_org;
flat in float v_res;
flat in float v_alpha;
flat in int v_face;
uniform highp sampler2D u_px;
ivec2 texelOf(ivec3 c) {
  int cols = int(v_strip.z);
  return ivec2((c.z % cols) * int(v_strip.x) + c.x, (c.z / cols) * int(v_strip.y) + c.y);
}
// The ray through the cells (as the race's: see voxel-shaders.ts): which one it meets, by which face.
bool walk(inout int axis, out ivec3 c, out float t) {
  vec3 d = v_dir;
  vec3 up = step(vec3(0.0), d);
  ivec3 way = ivec3(up * 2.0 - 1.0);
  vec3 inv = 1.0 / mix(d, vec3(1e-6), lessThan(abs(d), vec3(1e-6)));
  ivec3 L = ivec3(v_lo), H = ivec3(v_hi) - 1;
  t = 0.0;
  c = clamp(ivec3(floor(v_loc + d * 1e-3)), L, H);
  for (int i = 0; i < 112; i++) {
    float a = texelFetch(u_px, texelOf(c), 0).a;
    if (a >= 0.5) return true;
    float free = floor(a * 255.0 + 0.5);
    if (free > 2.0) {
      t += free - 1.0;
      c = ivec3(floor(v_loc + d * t));
    }
    vec3 to = (vec3(c) + up - v_loc) * inv;
    axis = to.x < to.y && to.x < to.z ? 0 : to.y < to.z ? 1 : 2;
    t = max(t, to[axis]);
    c[axis] += way[axis];
    if (any(lessThan(c, L)) || any(greaterThan(c, H))) return false;
  }
  return false;
}
vec3 placeOf(float t) {
  vec3 l = (v_loc + v_dir * t) / v_res;
  return v_org + vec3(v_cs.x * l.x - v_cs.y * l.y, v_cs.y * l.x + v_cs.x * l.y, l.z);
}`;

const MAP_FS = `#version 300 es
precision highp float;
precision highp int;${WALK}
out vec4 o;
void main() {
  int axis = v_face;
  ivec3 c;
  float t;
  if (!walk(axis, c, t)) discard;
  float h = placeOf(t).z / ${MAP_HIGH}.0;
  gl_FragDepth = clamp(1.0 - h, 0.0, 1.0);
  // (a block still flying in throws the more of a shadow the nearer it is to being whole)
  o = vec4(clamp(h, 0.0, 1.0), v_alpha, 0.0, 1.0);
}`;

/** How much of the light is kept from a place: looked for wider the further off what does it. */
const SHADOW = `
uniform highp sampler2D u_map;
float shadeAt(vec3 p, vec3 key, float soft) {
  vec2 at = (p.xy - p.z * key.xy / key.z) / ${MAP_OF}.0 + 0.5;
  float z = p.z / ${MAP_HIGH}.0 + 0.012;
  float gap = 0.0, n = 0.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 2.399;
    vec2 m = texture(u_map, at + vec2(cos(a), sin(a)) * sqrt(float(i) + 0.5) * 0.0085 * soft).rg;
    if (m.r > z) {
      gap += m.r - z;
      n += 1.0;
    }
  }
  if (n < 0.5) return 0.0;
  float wide = clamp(gap / n * 0.16, 0.0018, 0.03) * soft;
  float s = 0.0;
  for (int i = 0; i < 28; i++) {
    float a = float(i) * 2.399 + 0.6;
    vec2 m = texture(u_map, at + vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / 28.0) * wide).rg;
    if (m.r > z) s += m.g;
  }
  return s / 28.0;
}`;

const FLOOR_VS = `#version 300 es
void main() {
  gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0);
}`;

/** The car's shadow on the stand. */
const FLOOR_FS = `#version 300 es
precision highp float;
uniform vec2 u_view;
uniform vec4 u_cam;
uniform vec3 u_key;
out vec4 o;${SHADOW}
void main() {
  vec2 px = vec2(gl_FragCoord.x, u_view.y - gl_FragCoord.y);
  vec3 p = vec3((px - u_cam.xy) / vec2(u_cam.z, u_cam.z * u_cam.w), 0.0);
  if (max(abs(p.x), abs(p.y)) > ${MAP_OF / 2 - 1}.0) discard;
  float a = shadeAt(p, u_key, 1.0) * 0.5;
  // and the dark right under it, where no light of the hall gets in either
  float close = 0.0;
  for (int i = 0; i < 8; i++) {
    float r = float(i) * 0.785;
    float h = texture(u_map, (p.xy + vec2(cos(r), sin(r)) * 1.4) / ${MAP_OF}.0 + 0.5).r * ${MAP_HIGH}.0;
    close += h > 0.0 ? max(0.0, 1.0 - h / 9.0) : 0.0;
  }
  a = 1.0 - (1.0 - a) * (1.0 - close / 8.0 * 0.3);
  if (a < 0.004) discard;
  o = vec4(vec3(0.04, 0.08, 0.25) * a, a);
}`;

const FS = `#version 300 es
precision highp float;
precision highp int;
uniform int u_mode;
uniform highp sampler2D u_aux;
uniform vec4 u_cam;
uniform vec3 u_eye;
uniform vec3 u_key;
uniform float u_on;      // 0: the colours as they are (the shine turned off)
out vec4 o;${WALK}${SHADOW}${BANDS_GLSL}${SHINE_GLSL}
float bayer(ivec2 p) {
  int i = (p.y & 3) * 4 + (p.x & 3);
  int t[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(t[i]) + 0.5) / 16.0;
}
float hash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
// What is seen the way r goes from p: the stand's floor, the hall, the lights.
vec3 studio(vec3 r, vec3 p) {
  if (r.z < -0.02) {
    // the stand: yellow, striped across, where the ray meets the floor
    vec2 f = p.xy + r.xy * (p.z / -r.z);
    if (length(f * vec2(0.8, 1.0)) > 26.0) return vec3(0.1, 0.2, 0.62);
    float band = step(0.5, fract((f.x + f.y) * 0.11));
    return mix(vec3(1.0, 0.86, 0.36), vec3(0.98, 0.76, 0.24), band);
  }
  // the hall: pale blue low down, deep blue overhead
  float up = max(0.0, r.z);
  vec3 c = mix(vec3(0.48, 0.6, 1.0), vec3(0.13, 0.25, 0.82), sqrt(up));
  // a band of light round the hall, low down
  c += vec3(0.55, 0.62, 0.7) * smoothstep(0.1, 0.14, up) * (1.0 - smoothstep(0.24, 0.3, up));
  // a long soft light overhead, along the stand's x
  float across = abs(r.y + 0.2);
  c = mix(c, vec3(1.0), smoothstep(0.62, 0.72, up) * (1.0 - smoothstep(0.16, 0.24, across)));
  // and the key light itself
  float k = max(0.0, dot(r, u_key));
  return c + vec3(1.0, 0.97, 0.9) * (pow(k, 90.0) * 1.2 + pow(k, 12.0) * 0.15);
}
float openAt(vec3 q, float far) {
  if (any(lessThan(q, v_lo)) || any(greaterThanEqual(q, v_hi))) return 1.0;
  float a = texelFetch(u_px, texelOf(ivec3(q)), 0).a * 255.0;
  return a > 127.0 ? 0.0 : a < 0.5 ? 1.0 : min(1.0, a / far);
}
void main() {
  if (v_alpha < 1.0 && bayer(ivec2(gl_FragCoord.xy)) >= v_alpha) discard;
  int axis = v_face;
  ivec3 cell;
  float far;
  if (!walk(axis, cell, far)) discard;
  vec3 v_world = placeOf(far);
  gl_FragDepth = clamp(0.5 - dot(v_world, u_mode == 1 ? vec3(u_eye.xy, -u_eye.z) : u_eye) / 160.0, 0.0, 1.0);
  ivec2 t = texelOf(cell);
  vec4 c = texelFetch(u_px, t, 0);
  vec3 rgb = c.rgb;
  vec4 v_uv = vec4(vec2(t - cell.xy), v_strip.xy);
  vec2 v_scr = vec2(v_world.x, v_world.y * u_cam.w - v_world.z * u_eye.y) * v_res;
  ivec2 a = ivec2(texelFetch(u_aux, t, 0).rg * 255.0 + 0.5);
  int gloss = (a.y >> 3) & 3;
  float lamp = float(a.y & 7) / 7.0;
  // the face the ray met, and the shape's own smooth facing with a little of it in it
  vec3 fl = vec3(0.0);
  fl[axis] = v_dir[axis] > 0.0 ? -1.0 : 1.0;
  vec3 nf = vec3(v_cs.x * fl.x - v_cs.y * fl.y, v_cs.y * fl.x + v_cs.x * fl.y, fl.z);
  vec3 n = nf;
  vec3 nl = fl;
  if (a.x > 0) {
    int v = a.x - 1;
    float nz = float(v % ${ELS}) / ${(ELS - 1).toFixed(1)};
    float az = float(v / ${ELS}) * ${((Math.PI * 2) / AZS).toFixed(6)};
    float h = sqrt(max(0.0, 1.0 - nz * nz));
    nl = vec3(vec2(cos(az), sin(az)) * h, nz);
    n = normalize(mix(vec3(nl.x * v_cs.x - nl.y * v_cs.y, nl.x * v_cs.y + nl.y * v_cs.x, nz), nf, 0.14));
  }
  vec3 mid = vec3(cell) + 0.5;
  float ao = 0.5 + 0.2 * openAt(floor(mid + nl * 1.8), 2.0) + 0.3 * openAt(floor(mid + nl * 5.0), 4.0);
  float lit = max(0.0, dot(n, u_key)) * (1.0 - shadeAt(v_world + nf * 0.35, u_key, 0.6) * 0.92);
  if (lamp < 0.5) {
    // the key light, the blue of the hall from above, and the yellow the stand throws back up
    vec3 hall = mix(vec3(0.56, 0.5, 0.34), vec3(0.5, 0.56, 0.74), n.z * 0.5 + 0.5) * ao;
    rgb *= hall + vec3(0.72, 0.68, 0.6) * lit;
  }
  if (u_mode == 1) {
    // in the gloss of the stand: fainter the higher it stands over it
    float k = 0.22 * max(0.0, 1.0 - v_world.z / 9.0);
    o = vec4(rgb * vec3(1.0, 0.92, 0.7) * k, k);
    return;
  }
  if (u_on > 0.5 && a.x > 0 && gloss > 0 && (a.y & 7) == 0) {
    bool pane = (a.y & ${SHINE_PANE << 3}) != 0;
    bool flake = (a.y & ${SHINE_FLAKE << 3}) != 0;
    // (a face the coarse facing turns away from the eye is taken as seen edge on)
    float nv = dot(n, u_eye);
    if (nv < 0.12) n = normalize(n + u_eye * (0.12 - nv));
    vec3 r = reflect(-u_eye, n);
    vec3 env = studio(r, v_world);
    float edge = 1.0 - max(0.0, dot(n, u_eye));
    float key = max(0.0, dot(r, u_key)) * min(1.0, 0.25 + lit * 2.0);
    env *= 0.45 + 0.55 * ao;
    if (pane) {
      // glass: its own dark, and over it the hall, smoothly: pale low down, deep overhead, the
      // stand's shade below. Nothing sharp in it (no stripes, no edges of lights), since the
      // facing comes in coarse steps and would make the colour jump texel to texel as it turns
      vec3 g = mix(vec3(0.6, 0.72, 1.0), vec3(0.22, 0.36, 0.88), smoothstep(0.05, 0.9, r.z));
      g = mix(vec3(0.16, 0.24, 0.6), g, smoothstep(-0.35, 0.2, r.z));
      g += vec3(0.35) * smoothstep(0.55, 0.95, r.z) * (1.0 - smoothstep(0.0, 0.6, abs(r.y + 0.2)));
      rgb = mix(rgb * 0.8, g, 0.42 + 0.15 * edge);
      rgb += vec3(1.0) * pow(key, 40.0) * 0.25;
      // the hall's pale blue high on the pane, going down to the dark of the inside low down
      float dep = paneDepth(u_aux, t, v_uv) / 3.0;
      rgb = mix(rgb, vec3(0.62, 0.78, 1.0), (1.0 - dep) * 0.5);
      rgb *= 1.0 - 0.22 * dep;
      // and one faint streak pair, the hall's colour
      rgb = mix(rgb, vec3(0.8, 0.88, 1.0), glassBands(v_scr, vec2(u_key.x, u_key.y * u_eye.z)) * 0.45);
    } else if (flake) {
      // metallic paint: what is round it in the paint's own colour, a clear coat over that, and
      // flakes that each catch the light at their own angle as the car turns
      // (what it shows is the paint lit by it: bright where a light is, deep where the hall is)
      float lum = dot(env, vec3(0.3, 0.55, 0.15));
      vec3 tint = min(vec3(1.0), c.rgb * 1.4 + 0.04);
      rgb *= 0.8 + 0.45 * lum;
      rgb = max(vec3(0.0), mix(vec3(dot(rgb, vec3(0.3, 0.55, 0.15))), rgb, 1.14));
      rgb += env * (0.02 + 0.12 * edge * edge * edge);
      rgb += tint * pow(key, 10.0) * 0.18 + vec3(1.0) * pow(key, 110.0) * 0.35;
      // metal reads from its edges: a paler, less coloured edge of light on the bevels round
      // the roof and bonnet that turn to the key light
      float bevel = step(0.3, n.z) * step(n.z, 0.93);
      float kh = max(0.0, dot(n, normalize(u_key + u_eye)));
      vec3 pale = mix(rgb, vec3(dot(rgb, vec3(0.3, 0.55, 0.15))), 0.4) * 1.45 + 0.06;
      rgb = mix(rgb, min(vec3(1.0), pale), floor(pow(kh, 6.0) * 3.0 + 0.5) / 3.0 * (0.08 + 0.42 * bevel));
      float fl = hash(vec2(t) * 0.37 + 3.0);
      if (fl > 0.93) {
        vec3 j = vec3(hash(vec2(t) + 5.1), hash(vec2(t) + 9.7), 0.5) - 0.5;
        vec3 fr = reflect(-u_eye, normalize(n + j * 0.6));
        rgb += tint * pow(max(0.0, dot(fr, u_key)), 30.0) * 0.4 * (1.0 - edge);
      }
    } else if (gloss == 3) {
      // chrome: a mirror, a little dark
      rgb = mix(rgb, env * 1.1, 0.4) + vec3(1.0) * pow(key, 100.0);
    } else if (gloss == 2) {
      // bare metal: what is round it, dull, in its own colour
      rgb = mix(rgb, env * min(vec3(1.0), c.rgb * 1.4 + 0.1), 0.2) + vec3(1.0) * pow(key, 40.0) * 0.4;
    } else {
      // enamel: a soft gleam and a thin coat of what is round it at the edges
      rgb += env * 0.2 * edge * edge * edge + vec3(1.0) * pow(key, 24.0) * 0.18;
    }
    // the key light's sparkle on what shines, popping as the car turns
    if (pane || gloss == 3) rgb = mix(rgb, vec3(1.0), sparkle(v_scr * 0.5, v_cs, 0.0) * 0.8);
  }
  // (what is over white goes over to it, not flat into it)
  rgb = min(rgb, vec3(0.82) + (1.0 - exp(-max(vec3(0.0), rgb - 0.82) * 3.0)) * 0.18);
  o = vec4(rgb, 1.0);
}`;

/** Floats a box: see the attributes of `BOX_VS`. */
const F = 16;

interface Tex {
  px: WebGLTexture;
  aux: WebGLTexture;
}

type Program = { prog: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };

export class Showroom {
  readonly cv = document.createElement('canvas');
  private readonly gl: WebGL2RenderingContext;
  private readonly car: Program;
  private readonly map: Program;
  private readonly floor: Program;
  private readonly buf: WebGLBuffer;
  private readonly vao: WebGLVertexArrayObject;
  private readonly bare: WebGLVertexArrayObject;
  private readonly mapTex: WebGLTexture;
  private readonly mapFbo: WebGLFramebuffer;
  private readonly tex = new WeakMap<Strip, Tex>();
  private data = new Float32Array(F * 256);
  /** The queue: a box's floats, and which strip it is cut from. */
  private count = 0;
  private strips: Strip[] = [];
  /** The view, as the canvas renderer has it. */
  scale = 4;
  ys = 0.8;
  zk = 2.4;
  private pitch = 0.9;
  private ox = 0;
  private oy = 0;
  private camX = 0;
  private camY = 0;
  private cut: readonly [number, number, number, number] | null = null;
  /** Shine on (the colours as they are when off: `?shine=0`). */
  on = !/[?&]shine=0\b/.test(globalThis.location?.search ?? '');

  /** The page's one showroom, or null where WebGL2 cannot be had. */
  static get(): Showroom | null {
    if (shared === undefined) {
      try {
        shared = new Showroom();
      } catch {
        shared = null;
      }
    }
    return shared;
  }

  private constructor() {
    const gl = this.cv.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: true,
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new Error('no webgl2');
    this.gl = gl;
    prelink(gl, [BOX_VS, FS], [BOX_VS, MAP_FS], [FLOOR_VS, FLOOR_FS]);
    const make = (vs: string, fs: string): Program => {
      const prog = compile(gl, vs, fs);
      const u: Program['u'] = {};
      const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) as number;
      for (let i = 0; i < n; i++) {
        const { name } = gl.getActiveUniform(prog, i)!;
        u[name] = gl.getUniformLocation(prog, name);
      }
      return { prog, u };
    };
    this.car = make(BOX_VS, FS);
    this.map = make(BOX_VS, MAP_FS);
    this.floor = make(FLOOR_VS, FLOOR_FS);
    this.buf = gl.createBuffer();
    this.vao = gl.createVertexArray();
    this.bare = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, F * 4, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);
    this.mapTex = this.texture(gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, MAP, MAP, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const deep = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, deep);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, MAP, MAP);
    this.mapFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mapFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.mapTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, deep);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private texture(filter: number): WebGLTexture {
    const gl = this.gl;
    const x = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, x);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return x;
  }

  setView(scale: number, pitch: number): void {
    this.scale = scale;
    this.pitch = pitch;
    this.ys = Math.sin(pitch);
    this.zk = scale * Math.cos(pitch);
  }

  begin(cx: number, cy: number, w: number, h: number): void {
    this.camX = cx;
    this.camY = cy;
    this.ox = w / 2;
    this.oy = h / 2;
    this.count = 0;
    this.strips.length = 0;
  }

  /** (one car on the stand: nothing to sort by, the depth buffer does it) */
  group(): void {}

  sx(x: number): number {
    return this.ox + (x - this.camX) * this.scale;
  }

  sy(y: number, z = 0): number {
    return this.oy + (y - this.camY) * this.scale * this.ys - z * this.zk;
  }

  crop(cut: readonly [number, number, number, number] | null): void {
    this.cut = cut;
  }

  /**
   * Queue slices `i0` up to `i1` of a strip as one solid box, the lowest of them `z` over the
   * stand: all of each, its middle at x, y, or the part `crop` says, that part's middle there.
   */
  box(
    s: Strip,
    i0: number,
    i1: number,
    x: number,
    y: number,
    z: number,
    rot: number,
    alpha = 1,
  ): void {
    if (i1 <= i0) return;
    if ((this.count + 1) * F > this.data.length) {
      const d = new Float32Array(this.data.length * 2);
      d.set(this.data);
      this.data = d;
    }
    const c = this.cut;
    this.data.set(
      [
        x - this.camX,
        y - this.camY,
        z,
        rot,
        ...(c ?? [0, 0, s.cw, s.ch]),
        i0,
        i1,
        s.res,
        alpha,
        s.cw,
        s.ch,
        s.cols,
        c ? 1 : -1,
      ],
      this.count * F,
    );
    this.strips[this.count++] = s;
  }

  /** A strip's two textures, sent again when its pixels have changed. */
  private texOf(s: Strip): Tex {
    const gl = this.gl;
    let t = this.tex.get(s);
    const W = s.cw * s.cols;
    const H = s.ch * Math.ceil(s.n / s.cols);
    if (t && !s.stale) return t;
    if (!t) {
      t = { px: this.texture(gl.NEAREST), aux: this.texture(gl.NEAREST) };
      this.tex.set(s, t);
    }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.bindTexture(gl.TEXTURE_2D, t.px);
    if (s.px) {
      // (an empty texel's alpha says how far the nearest solid one is: see StackAtlas.withAir)
      const px = new Uint8Array(s.px);
      if (s.air) for (let i = 0; i < W * H; i++) if (!px[i * 4 + 3]) px[i * 4 + 3] = s.air[i]!;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, settle(s));
    // (a strip whose shape has changed has lost its lighting bytes: they are worked out again)
    const aux =
      s.aux ?? (s.px ? bakeAux(s.px, W, H, s, s.glow, s.gloss) : new Uint8Array(W * H * 2));
    gl.bindTexture(gl.TEXTURE_2D, t.aux);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, W, H, 0, gl.RG, gl.UNSIGNED_BYTE, aux);
    if (s.stale) settle(s);
    return t;
  }

  /** Draw what is queued into the showroom's canvas, sized w by h, and lay it on `ctx`. */
  flush(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const gl = this.gl;
    const cv = this.cv;
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
    const n = this.count;
    // (in strip order, so each strip is bound once)
    const order = [...Array(n).keys()].sort(
      (a, b) => this.ids(this.strips[a]!) - this.ids(this.strips[b]!),
    );
    const out = new Float32Array(n * F);
    order.forEach((q, j) => out.set(this.data.subarray(q * F, q * F + F), j * F));
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, out, gl.STREAM_DRAW);
    const tex = order.map((q) => this.texOf(this.strips[q]!));
    const L = Math.hypot(...KEY);
    const start = (P: Program, mode: number): void => {
      gl.useProgram(P.prog);
      const u = P.u;
      gl.uniform1i(u.u_mode ?? null, mode);
      gl.uniform2f(u.u_view ?? null, w, h);
      gl.uniform4f(u.u_cam ?? null, this.ox, this.oy, this.scale, this.ys);
      gl.uniform1f(u.u_zk ?? null, this.zk);
      gl.uniform3f(u.u_eye ?? null, 0, Math.cos(this.pitch), Math.sin(this.pitch));
      gl.uniform3f(u.u_key ?? null, KEY[0] / L, KEY[1] / L, KEY[2] / L);
      gl.uniform1f(u.u_on ?? null, this.on ? 1 : 0);
      gl.uniform1i(u.u_px ?? null, 0);
      gl.uniform1i(u.u_aux ?? null, 1);
      gl.uniform1i(u.u_map ?? null, 2);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, P === this.map ? null : this.mapTex);
    };
    const boxes = (): void => {
      gl.bindVertexArray(this.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
      let j = 0;
      while (j < n) {
        let e = j + 1;
        while (e < n && tex[e] === tex[j]) e++;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex[j]!.px);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, tex[j]!.aux);
        for (let i = 0; i < 4; i++)
          gl.vertexAttribPointer(i, 4, gl.FLOAT, false, F * 4, j * F * 4 + i * 16);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 18, e - j);
        j = e;
      }
      gl.bindVertexArray(null);
    };
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mapFbo);
    gl.viewport(0, 0, MAP, MAP);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    start(this.map, 2);
    boxes();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    start(this.car, 1);
    boxes();
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    start(this.floor, 0);
    gl.bindVertexArray(this.bare);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    start(this.car, 0);
    boxes();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(cv, 0, 0);
  }

  private readonly idOf = new WeakMap<Strip, number>();
  private next = 0;
  private ids(s: Strip): number {
    let i = this.idOf.get(s);
    if (i === undefined) this.idOf.set(s, (i = this.next++));
    return i;
  }
}

let shared: Showroom | null | undefined;
