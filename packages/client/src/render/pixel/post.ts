import { DEEP_GLSL } from '../deep';
import { compile, type Sources, texture, uniforms } from './gl';

export const MAX_RIPPLES = 8;

const VS = `#version 300 es
void main() {
  int id = gl_VertexID % 3;
  gl_Position = vec4(id == 1 ? 3.0 : -1.0, id == 2 ? 3.0 : -1.0, 0.0, 1.0);
}`;

/**
 * The shockwave lens, from mudders' post pass (POST_FS in its render/pixel/shaders.ts): pixels are
 * pushed by a moving lens band, evaluated per cell and displaced by whole cells, so the picture
 * bulges and slides as the ring passes and still stays on the pixel grid. No light is added.
 * Ripples: xy = centre (device px, y down), z = radius, w = strength; band widths in u_rippleW.
 *
 * The one change from mudders: the ring lies on the ground, which this camera looks down on at an
 * angle, so distances up the screen are stretched by 1 / u_ys before the band is worked out and
 * the push is squashed back by u_ys. The band is a circle on the ground, an ellipse on screen.
 */
export const POST_FS = `#version 300 es
precision highp float;
uniform sampler2D u_scene;
uniform vec2 u_view;
uniform int u_rippleCount;
uniform vec4 u_ripple[${MAX_RIPPLES}];
uniform float u_rippleW[${MAX_RIPPLES}];
uniform vec2 u_origin;
uniform float u_scale;
uniform float u_ys;
${DEEP_GLSL}
uniform float u_blur;
uniform float u_zoom;
uniform sampler2D u_prev;
uniform float u_mix;
out vec4 o;
// the scene as it is seen at screen px p (y down)
vec3 shot(vec2 px) {
  // (u_view is the scene's own size; the screen is u_canvas, which differs only in the 3D view)
  float haze = 0.0;
  if (u_deep.w > 0.5) {
    // (over the horizon: the sky, pale at its foot, where the ground fades into it, deeper up)
    float sv = px.y / u_canvas.y;
    if (sv <= u_deep.y) return deepSky(vec2(px.x / u_canvas.x - 0.5, 1.0 - sv / max(u_deep.y, 1e-3)));
    vec3 under = deepUnder(px, u_view);
    px = under.xy;
    haze = under.z;
  } else px = u_view * 0.5 + (px - u_canvas * 0.5) * u_zoom;
  // evaluate the wave per cell so the ripple reads as pixels, like everything else
  vec2 cellPx = u_origin + (floor((px - u_origin) / u_scale) + 0.5) * u_scale;
  vec2 disp = vec2(0.0);
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    if (i >= u_rippleCount) break;
    vec4 r = u_ripple[i];
    vec2 d = cellPx - r.xy;
    d.y /= u_ys;
    float dist = length(d);
    float w = u_rippleW[i];
    // a lens band (inner and outer edges eased in) that pulls the image toward the centre, so
    // ground and scenery visibly bulge and slide as the ring passes; no added light
    float band = smoothstep(r.z - w, r.z - w * 0.4, dist) * (1.0 - smoothstep(r.z - w * 0.2, r.z, dist));
    vec2 push = (d / max(dist, 0.001)) * band * r.w * w * 0.9;
    push.y *= u_ys;
    disp += push;
  }
  // displace by whole cells so the refraction stays on the pixel grid
  disp = floor(disp / u_scale + 0.5) * u_scale;
  vec2 tp = px - disp;
  if (u_deep.w > 0.5) {
    // (close up the picture is drawn larger than it is: its pixels are kept hard-edged, as
    // pixels are everywhere else, and not smeared into each other)
    vec2 fw = min(fwidth(tp), vec2(1.0));
    vec2 cell = floor(tp - 0.5);
    tp = cell + 0.5 + clamp((tp - 0.5 - cell - 0.5) / max(fw, vec2(1e-4)) + 0.5, 0.0, 1.0);
  }
  vec2 uv = tp / u_view;
  uv.y = 1.0 - uv.y;
  return mix(texture(u_scene, clamp(uv, vec2(0.0), vec2(1.0))).rgb, u_haze, haze);
}
// a cut: the frame kept from before it dissolves into this one
vec3 kept(vec3 now) {
  if (u_mix <= 0.0) return now;
  return mix(now, texture(u_prev, gl_FragCoord.xy / u_canvas).rgb, u_mix);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, u_canvas.y - gl_FragCoord.y);
  if (u_blur <= 0.0) {
    o = vec4(kept(shot(p)), 1.0);
    return;
  }
  // a drift turn: the picture is smeared round its middle, more the nearer the edge, and the
  // middle, where the car is, stays sharp
  vec2 mid = u_canvas * 0.5;
  vec2 d = p - mid;
  float edge = smoothstep(0.22, 0.95, length(d / mid));
  float a = u_blur * edge * 0.05;
  vec3 sum = vec3(0.0);
  for (int i = -3; i <= 3; i++) {
    float t = a * float(i) / 3.0;
    float c = cos(t), s = sin(t);
    sum += shot(mid + vec2(d.x * c - d.y * s, d.x * s + d.y * c) * (1.0 + abs(t) * 0.6));
  }
  o = vec4(kept(sum / 7.0 * (1.0 - 0.18 * u_blur * edge)), 1.0);
}`;

/** One ring for the pass, in device pixels. */
export interface Lens {
  x: number;
  y: number;
  r: number;
  width: number;
  strength: number;
}

/** The 3D chase view's lay-out for the pass (render/deep.ts): the screen's size, and the haze. */
export interface DeepView {
  cw: number;
  ch: number;
  near: number;
  vh: number;
  /** Scene px up from its bottom edge per unit of depth. */
  reach: number;
  haze: readonly [number, number, number];
  /** Which way the view looks (radians), how wide it sees, and how far the clouds have drifted. */
  turn: number;
  fov: number;
  drift: number;
}

/**
 * The post pass. Most frames draw straight to the canvas and never touch this; while a shockwave
 * is on screen the frame is drawn into a texture instead (`begin`) and put on the canvas through
 * the lens (`end`).
 */
export class LensPass {
  private readonly prog: WebGLProgram;
  private readonly u;
  private readonly fbo: WebGLFramebuffer;
  private readonly scene: WebGLTexture;
  /** The scene's depth, for whatever else is drawn into it. */
  readonly depth: WebGLRenderbuffer;
  private readonly vao: WebGLVertexArrayObject;
  private readonly buf = new Float32Array(MAX_RIPPLES * 4);
  private readonly widths = new Float32Array(MAX_RIPPLES);
  private w = 0;
  private h = 0;
  private smooth = 0;
  /** The frame kept for a cut's dissolve (the canvas as it was drawn), and whether there is one. */
  private readonly prev: WebGLTexture;
  private kept = false;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.prog = compile(gl, VS, POST_FS);
    this.u = uniforms(gl, this.prog, [
      'u_scene',
      'u_view',
      'u_rippleCount',
      'u_ripple',
      'u_rippleW',
      'u_origin',
      'u_scale',
      'u_ys',
      'u_deep',
      'u_canvas',
      'u_haze',
      'u_sky',
      'u_blur',
      'u_zoom',
      'u_prev',
      'u_mix',
    ]);
    this.fbo = gl.createFramebuffer();
    this.scene = texture(gl);
    this.prev = texture(gl, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array(3));
    this.depth = gl.createRenderbuffer();
    this.vao = gl.createVertexArray();
  }

  /** Draw what follows into the scene texture (W by H device px). */
  begin(W: number, H: number): void {
    const gl = this.gl;
    if (W !== this.w || H !== this.h) {
      this.w = W;
      this.h = H;
      gl.bindTexture(gl.TEXTURE_2D, this.scene);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, H);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.scene, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depth);
    }
    this.bind();
  }

  /** Back to the scene, after a pass that drew somewhere else. */
  bind(): void {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.fbo);
    this.gl.viewport(0, 0, this.w, this.h);
  }

  /**
   * Put the scene on the canvas through the lens rings. `origin` and `cell` give the grid the
   * push snaps to (device px), `ys` how much the ground is squashed up the screen.
   */
  end(
    lenses: readonly Lens[],
    origin: readonly [number, number],
    cell: number,
    ys: number,
    deep?: DeepView,
    blur = 0,
    screen?: readonly [w: number, h: number, zoom: number],
    hold = false,
    mix = 0,
  ): void {
    const gl = this.gl;
    const n = Math.min(MAX_RIPPLES, lenses.length);
    for (let i = 0; i < n; i++) {
      const l = lenses[i]!;
      this.buf[i * 4] = l.x;
      this.buf[i * 4 + 1] = l.y;
      this.buf[i * 4 + 2] = l.r;
      this.buf[i * 4 + 3] = l.strength;
      this.widths[i] = l.width;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, deep?.cw ?? screen?.[0] ?? this.w, deep?.ch ?? screen?.[1] ?? this.h);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.vao);
    gl.useProgram(this.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.scene);
    // (laid out in depth the far rows are many scene px to one of the screen's: smoothed, or
    // they sparkle; close up it stays the hard pixels it is everywhere else)
    // (and a picture pulled back is fitted to the screen smoothly, or its pixels crawl)
    const smooth = deep ? 2 : screen ? 1 : 0;
    if (smooth !== this.smooth) {
      this.smooth = smooth;
      const f = smooth === 2 ? gl.LINEAR_MIPMAP_LINEAR : smooth ? gl.LINEAR : gl.NEAREST;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, smooth ? gl.LINEAR : gl.NEAREST);
    }
    if (deep) gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform2f(
      this.u.u_canvas,
      deep?.cw ?? screen?.[0] ?? this.w,
      deep?.ch ?? screen?.[1] ?? this.h,
    );
    gl.uniform4f(this.u.u_deep, deep?.near ?? 0, deep?.vh ?? 0, deep?.reach ?? 0, deep ? 1 : 0);
    gl.uniform3f(this.u.u_haze, deep?.haze[0] ?? 0, deep?.haze[1] ?? 0, deep?.haze[2] ?? 0);
    gl.uniform3f(this.u.u_sky, deep?.turn ?? 0, deep?.fov ?? 1, deep?.drift ?? 0);
    gl.uniform1f(this.u.u_blur, blur);
    gl.uniform1f(this.u.u_zoom, screen?.[2] ?? 1);
    gl.uniform1f(this.u.u_mix, this.kept ? mix : 0);
    gl.uniform1i(this.u.u_prev, 1);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.prev);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(this.u.u_scene, 0);
    gl.uniform2f(this.u.u_view, this.w, this.h);
    gl.uniform2f(this.u.u_origin, origin[0], origin[1]);
    gl.uniform1f(this.u.u_scale, cell);
    gl.uniform1f(this.u.u_ys, ys);
    gl.uniform1i(this.u.u_rippleCount, n);
    gl.uniform4fv(this.u.u_ripple, this.buf);
    gl.uniform1fv(this.u.u_rippleW, this.widths);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    if (hold) {
      // (the canvas as it now is, kept for the dissolve that follows)
      gl.bindTexture(gl.TEXTURE_2D, this.prev);
      gl.copyTexImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGB,
        0,
        0,
        deep?.cw ?? screen?.[0] ?? this.w,
        deep?.ch ?? screen?.[1] ?? this.h,
        0,
      );
      this.kept = true;
    }
  }
}

/**
 * Where a ripple is at `k` (0 to 1) through its life, as mudders runs them: the radius eases out
 * (fast at first), the strength fades to nothing and the band widens a little as it goes.
 */
export function rippleAt(
  k: number,
  maxR: number,
  width: number,
  strength: number,
): { r: number; width: number; strength: number } {
  return { r: maxR * Math.sqrt(k), width: width * (0.7 + 0.6 * k), strength: strength * (1 - k) };
}

/** Every program this file draws with, to start building before any is needed (`prelink`). */
export const POST_PROGRAMS: readonly Sources[] = [[VS, POST_FS]];
