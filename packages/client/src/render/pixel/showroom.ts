/**
 * The menu's car stand drawn in WebGL, so the car shines as it turns: its windows show the hall
 * and the stand round it, and its paint is metallic, throwing back what is round it in its own
 * colour, with flakes that glint. The stand's queue is the canvas renderer's (`StackRenderer`:
 * the same slices, rows and places, so the car stands exactly where it did), but the slices go
 * to a depth buffer instead of a sort, and each texel is lit from what the strip knows of it
 * (its facing and how it shines, pixel/aux.ts).
 *
 * What a mirror shows here is a studio worked out in the shader: the yellow stand under the car
 * (its stripes where the ray meets the floor), the blue hall round it, a long soft light overhead
 * and a band of light low down. It stays still while the car turns, so the reflections slide
 * over the car as they would on a real one. One context for the page, shared by every stand.
 * Where there is no WebGL2 the stand draws on the canvas as before (see ui/garage.ts).
 */

import { SHINE_FLAKE, SHINE_PANE } from '@demodogs/shared';
import { sliceX, sliceY, type Strip } from '../stack';
import { settle } from '../strips';
import { AZS, ELS, bakeAux } from './aux';
import { BANDS_GLSL, SHINE_GLSL } from './glass-bands';

const VS = `#version 300 es
layout(location = 0) in vec4 a_pos;   // device x, y of the slice's middle, its height (for depth), turn
layout(location = 1) in vec4 a_uv;    // texel x, y, width, height of what is drawn of the slice
layout(location = 2) in vec4 a_kw;    // device px a texel, alpha, texels an art px
layout(location = 3) in vec4 a_world; // the slice's middle on the stand (art px) and its height
uniform vec2 u_view;
uniform float u_ys;
out vec2 v_tex;
out vec3 v_world;
out vec2 v_scr;
flat out vec4 v_uv;
flat out vec2 v_cs;
flat out float v_alpha;
void main() {
  int id = gl_VertexID % 6;
  vec2 corner = vec2(id == 1 || id == 2 || id == 4 ? 1.0 : 0.0, id == 2 || id == 4 || id == 5 ? 1.0 : 0.0);
  vec2 L = (corner - 0.5) * a_uv.zw;
  float c = cos(a_pos.w), s = sin(a_pos.w);
  vec2 lk = L * a_kw.x;
  vec2 dev = a_pos.xy + vec2(c * lk.x - s * lk.y, u_ys * (s * lk.x + c * lk.y));
  gl_Position = vec4(dev.x / u_view.x * 2.0 - 1.0, 1.0 - dev.y / u_view.y * 2.0, 1.0 - a_pos.z / 4096.0, 1.0);
  vec2 la = L / a_kw.z;
  v_world = vec3(a_world.xy + vec2(c * la.x - s * la.y, s * la.x + c * la.y), a_world.z);
  // (where it is on the stand's picture from its middle, in texels: for the banded highlights)
  v_scr = (dev - u_view * 0.5) / a_kw.x;
  v_tex = corner * a_uv.zw;
  v_uv = a_uv;
  v_cs = vec2(c, s);
  v_alpha = a_kw.y;
}`;

const FS = `#version 300 es
precision highp float;
precision highp int;
in vec2 v_tex;
in vec3 v_world;
in vec2 v_scr;
flat in vec4 v_uv;
flat in vec2 v_cs;
flat in float v_alpha;
uniform highp sampler2D u_px;
uniform highp sampler2D u_aux;
uniform vec3 u_view3;    // towards the eye
uniform vec3 u_key;      // towards the stand's key light
uniform float u_on;      // 0: the colours as they are (the shine turned off)
out vec4 o;${BANDS_GLSL}${SHINE_GLSL}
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
void main() {
  ivec2 t = ivec2(v_uv.xy) + ivec2(clamp(floor(v_tex), vec2(0.0), v_uv.zw - 1.0));
  vec4 c = texelFetch(u_px, t, 0);
  if (c.a < 0.5) discard;
  if (v_alpha < 1.0 && bayer(ivec2(gl_FragCoord.xy)) >= v_alpha) discard;
  vec3 rgb = c.rgb;
  ivec2 a = ivec2(texelFetch(u_aux, t, 0).rg * 255.0 + 0.5);
  int gloss = (a.y >> 3) & 3;
  if (u_on > 0.5 && a.x > 0 && gloss > 0 && (a.y & 7) == 0) {
    int v = a.x - 1;
    float nz = float(v % ${ELS}) / ${(ELS - 1).toFixed(1)};
    float az = float(v / ${ELS}) * ${((Math.PI * 2) / AZS).toFixed(6)};
    float h = sqrt(max(0.0, 1.0 - nz * nz));
    vec2 l = vec2(cos(az), sin(az)) * h;
    vec3 n = vec3(l.x * v_cs.x - l.y * v_cs.y, l.x * v_cs.y + l.y * v_cs.x, nz);
    bool pane = (a.y & ${SHINE_PANE << 3}) != 0;
    bool flake = (a.y & ${SHINE_FLAKE << 3}) != 0;
    // (a face the coarse facing turns away from the eye is taken as seen edge on)
    float nv = dot(n, u_view3);
    if (nv < 0.12) n = normalize(n + u_view3 * (0.12 - nv));
    vec3 r = reflect(-u_view3, n);
    vec3 env = studio(r, v_world);
    float edge = 1.0 - max(0.0, dot(n, u_view3));
    float key = max(0.0, dot(r, u_key));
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
      rgb = mix(rgb, vec3(0.8, 0.88, 1.0), glassBands(v_scr, vec2(u_key.x, u_key.y * u_view3.z)) * 0.45);
    } else if (flake) {
      // metallic paint: what is round it in the paint's own colour, a clear coat over that, and
      // flakes that each catch the light at their own angle as the car turns
      // (what it shows is the paint lit by it: bright where a light is, deep where the hall is)
      float lum = dot(env, vec3(0.3, 0.55, 0.15));
      vec3 tint = min(vec3(1.0), c.rgb * 1.4 + 0.04);
      rgb = c.rgb * (0.56 + 0.8 * lum) + env * (0.02 + 0.12 * edge * edge * edge);
      rgb += tint * pow(key, 10.0) * 0.18 + vec3(1.0) * pow(key, 110.0) * 0.35;
      // metal reads from its edges: a paler, less coloured edge of light on the bevels round
      // the roof and bonnet that turn to the key light
      float bevel = step(0.3, n.z) * step(n.z, 0.93);
      float kh = max(0.0, dot(n, normalize(u_key + u_view3)));
      vec3 pale = mix(rgb, vec3(dot(rgb, vec3(0.3, 0.55, 0.15))), 0.4) * 1.45 + 0.06;
      rgb = mix(rgb, min(vec3(1.0), pale), floor(pow(kh, 6.0) * 3.0 + 0.5) / 3.0 * (0.3 + 0.45 * bevel));
      rgb *= mix(0.86, 1.0, clamp(v_world.z / 3.0, 0.0, 1.0));
      float fl = hash(vec2(t) * 0.37 + 3.0);
      if (fl > 0.93) {
        vec3 j = vec3(hash(vec2(t) + 5.1), hash(vec2(t) + 9.7), 0.5) - 0.5;
        vec3 fr = reflect(-u_view3, normalize(n + j * 0.6));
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
  o = vec4(min(vec3(1.0), rgb), 1.0);
}`;

/** Floats an instance: where, which texels, how big, where on the stand. */
const F = 16;

interface Tex {
  px: WebGLTexture;
  aux: WebGLTexture;
}

export class Showroom {
  readonly cv = document.createElement('canvas');
  private readonly gl: WebGL2RenderingContext;
  private readonly prog: WebGLProgram;
  private readonly u: Record<string, WebGLUniformLocation | null> = {};
  private readonly buf: WebGLBuffer;
  private readonly vao: WebGLVertexArrayObject;
  private readonly tex = new WeakMap<Strip, Tex>();
  private data = new Float32Array(F * 1024);
  /** The queue: an instance's floats, and which strip it reads. */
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
    const sh = (type: number, src: string): WebGLShader => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
        throw new Error(`showroom shader: ${gl.getShaderInfoLog(s) ?? ''}`);
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw new Error(`showroom link: ${gl.getProgramInfoLog(p) ?? ''}`);
    this.prog = p;
    for (const n of ['u_view', 'u_ys', 'u_px', 'u_aux', 'u_view3', 'u_key', 'u_on'])
      this.u[n] = gl.getUniformLocation(p, n);
    this.buf = gl.createBuffer();
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, F * 4, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);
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

  /** Queue slice i of a strip, as `StackRenderer.slice` does (the same rows, the same places). */
  slice(
    s: Strip,
    i: number,
    x: number,
    y: number,
    z: number,
    rot: number,
    thick = 1,
    alpha = 1,
  ): void {
    const sx = this.ox + Math.round((x - this.camX) * this.scale);
    const sy = this.oy + Math.round((y - this.camY) * this.scale * this.ys);
    const up = Math.round(z * this.zk);
    const rows = Math.max(1, Math.ceil((this.zk * thick) / s.res - 0.02));
    const cut = this.cut;
    const cw = cut ? cut[2] - cut[0] : s.cw;
    const ch = cut ? cut[3] - cut[1] : s.ch;
    const u0 = sliceX(s, i) + (cut ? cut[0] : 0);
    const v0 = sliceY(s, i) + (cut ? cut[1] : 0);
    // (a cut block's middle is where it is queued; its texels' place on the stand follows)
    const k = this.scale / s.res;
    for (let r = 0; r < rows; r++) {
      if ((this.count + 1) * F > this.data.length) {
        const d = new Float32Array(this.data.length * 2);
        d.set(this.data);
        this.data = d;
      }
      const o = this.count * F;
      const d = this.data;
      d[o] = sx;
      d[o + 1] = sy - up - r;
      d[o + 2] = up + r;
      d[o + 3] = rot;
      d[o + 4] = u0;
      d[o + 5] = v0;
      d[o + 6] = cw;
      d[o + 7] = ch;
      d[o + 8] = k;
      d[o + 9] = alpha;
      d[o + 10] = s.res;
      d[o + 11] = 0;
      d[o + 12] = x;
      d[o + 13] = y;
      d[o + 14] = z;
      d[o + 15] = 0;
      this.strips[this.count++] = s;
    }
  }

  /** A strip's two textures, sent again when its pixels have changed. */
  private texOf(s: Strip): Tex {
    const gl = this.gl;
    let t = this.tex.get(s);
    const W = s.cw * s.cols;
    const H = s.ch * Math.ceil(s.n / s.cols);
    if (t && !s.stale) return t;
    if (!t) {
      const mk = (): WebGLTexture => {
        const x = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, x);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return x;
      };
      t = { px: mk(), aux: mk() };
      this.tex.set(s, t);
    }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.bindTexture(gl.TEXTURE_2D, t.px);
    if (s.px)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA8,
        W,
        H,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array(s.px.buffer, s.px.byteOffset, s.px.byteLength),
      );
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, settle(s));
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
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const n = this.count;
    if (n > 0) {
      // (in strip order, each strip's slices in the order queued: equal heights go as queued)
      const order = [...Array(n).keys()].sort(
        (a, b) => this.ids(this.strips[a]!) - this.ids(this.strips[b]!) || a - b,
      );
      const out = new Float32Array(n * F);
      order.forEach((q, j) => out.set(this.data.subarray(q * F, q * F + F), j * F));
      gl.useProgram(this.prog);
      gl.uniform2f(this.u.u_view!, w, h);
      gl.uniform1f(this.u.u_ys!, this.ys);
      gl.uniform3f(this.u.u_view3!, 0, Math.cos(this.pitch), Math.sin(this.pitch));
      const L = Math.hypot(0.55, 0.35, 1);
      gl.uniform3f(this.u.u_key!, -0.55 / L, -0.35 / L, 1 / L);
      gl.uniform1f(this.u.u_on!, this.on ? 1 : 0);
      gl.uniform1i(this.u.u_px!, 0);
      gl.uniform1i(this.u.u_aux!, 1);
      gl.bindVertexArray(this.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
      gl.bufferData(gl.ARRAY_BUFFER, out, gl.STREAM_DRAW);
      let j = 0;
      while (j < n) {
        const s = this.strips[order[j]!]!;
        let e = j + 1;
        while (e < n && this.strips[order[e]!] === s) e++;
        const t = this.texOf(s);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, t.px);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, t.aux);
        for (let i = 0; i < 4; i++)
          gl.vertexAttribPointer(i, 4, gl.FLOAT, false, F * 4, j * F * 4 + i * 16);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, e - j);
        j = e;
      }
      gl.bindVertexArray(null);
    }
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
