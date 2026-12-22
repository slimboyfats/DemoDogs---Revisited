import { bindTurn, TURN_GLSL, walks } from '../turn';
import { compile, type Sources, texture, uniforms } from './gl';
import { MARCH_GLSL, RELIEF_GLSL, type ReliefLayer } from './relief-layer';

const VS = `#version 300 es
void main() {
  int id = gl_VertexID % 3;
  gl_Position = vec4(id == 1 ? 3.0 : -1.0, id == 2 ? 3.0 : -1.0, 0.0, 1.0);
}`;

/**
 * The walk down to the ground (MARCH_GLSL) for one cell of the picture: how far south the ground
 * seen there lies, as 16 bits of the most it can be (r high, a low), its shade (g) and what kind
 * of face it is (b: none, a bank's, the raised road's wall).
 */
const FS = `#version 300 es
precision highp float;
${RELIEF_GLSL}${TURN_GLSL}${MARCH_GLSL}
uniform vec3 u_mbox;
uniform sampler2D u_map;   // the map baked for the view from the south (relief-map.ts)
uniform float u_baked;     // 1: that is the view, so what the map says is where to look
out vec4 o;
vec4 baked(vec2 q) {
  return texelFetch(u_map, ivec2(clamp(floor(q), vec2(0.0), vec2(textureSize(u_map, 0)) - 1.0)), 0);
}
void main() {
  vec2 q = (floor(gl_FragCoord.xy) + u_mbox.xy + 0.5) / u_mbox.z;
  float s;
  vec4 rl;
  if (u_baked > 0.5) {
    // the map is an art px a texel: where the ground goes on as it is all round, it is right;
    // where it breaks off, the edge is found to the cell between the heights round it
    rl = baked(q);
    s = rl.r * 255.0;
    float lo = s, hi = s;
    bool face = rl.b > 0.5;
    bool mixed = face;
    vec2 near = fract(q) - 0.5;
    float shade = rl.g;
    vec4 nb[4];
    for (int i = 0; i < 4; i++) {
      vec2 to = i == 0 ? vec2(1.0, 0.0) : i == 1 ? vec2(-1.0, 0.0) : i == 2 ? vec2(0.0, 1.0) : vec2(0.0, -1.0);
      vec4 n = baked(q + to);
      nb[i] = n;
      float r = n.r * 255.0;
      lo = min(lo, r);
      hi = max(hi, r);
      mixed = mixed || (n.b > 0.5) != face || abs(n.g - rl.g) > 0.07;
      shade += (n.g - rl.g) * max(0.0, dot(near, to));
    }
    // (and a drop within a few px shapes how the ground beside it is lit, to its lip and its foot)
    bool by = mixed || hi - lo > 1.5;
    float under = lo;
    for (int i = 0; i < 4; i++) {
      vec4 n = baked(q + (i == 0 ? vec2(6.0, 0.0) : i == 1 ? vec2(-6.0, 0.0) : i == 2 ? vec2(0.0, 7.0) : vec2(0.0, -7.0)));
      by = by || n.b > 0.5 || abs(n.r * 255.0 - s) > 4.0;
      under = min(under, n.r * 255.0);
    }
    // (its heights are whole rows, so a slope is looked for between them too: on rolling country
    // the height at the place it says is all but the height there; flat ground needs no looking)
    if (by) {
      float was = shade, off = face ? 1e3 : 0.0;
      if (hi > 0.0) s = marchFrom(q, min(u_march.x, hi + 1.5), max(0.0, lo - 1.5), hi - lo > 1.5 ? 5 : 1);
      // (past the far lip of a drop the ray goes on down, to ground lower than any beside it)
      if (rowsUp(q, s) < -0.3) s = marchFrom(q, s, max(0.0, under - 1.5), 5);
      off += abs(rl.r * 255.0 - s);
      for (int i = 0; i < 4; i++) {
        float d = abs(nb[i].r * 255.0 - s) + (nb[i].b > 0.5 ? 1e3 : 0.0);
        if (d < off - 0.5) {
          off = d;
          was = nb[i].g;
        }
      }
      // (a texel just past a lip has some of the lip's light in it: the ground there is as dark as
      // it is a little further up)
      for (int i = 1; i < 5; i++) {
        vec4 n = baked(q - vec2(0.0, float(i)));
        if (n.b < 0.5 && abs(n.r * 255.0 - s) < 5.0) was = min(was, n.g);
      }
      rl = reliefLook(vec2(q.x, q.y + s), s / u_march.y);
      // (the ground behind a drop, seen past its far lip, lies in a shade only the map knows)
      float v = s / u_march.y;
      if (rl.b < 0.5 && (max(groundAt(vec2(q.x, q.y + s + 4.0)), max(groundAt(vec2(q.x, q.y + s + 12.0)), groundAt(vec2(q.x, q.y + s + 22.0)))) - v > 3.0)) rl.g = min(rl.g, was);
    } else {
      if (hi > 0.0) {
        s = groundAt(vec2(q.x, q.y + s)) * u_march.y;
        s = groundAt(vec2(q.x, q.y + s)) * u_march.y;
      }
      rl.g = shade;
    }
  } else {
    s = marchShift(q);
    vec2 g = under(q, s);
    // (under the 3D camera, with north still up: how the ground there looks is what the baked map
    // says of the same spot, wherever that map has it, soft shade and all)
    bool same = false;
    if (u_turn.w == 0.0 && u_turn.z == 1.0) {
      vec2 f = vec2(g.x, g.y - s) - 0.5;
      vec2 i = floor(f);
      f -= i;
      float sum = 0.0;
      same = true;
      for (int k = 0; k < 4; k++) {
        vec2 o = vec2(float(k & 1), float(k >> 1));
        vec4 n = baked(i + o + 0.5);
        same = same && n.b < 0.5 && abs(n.r * 255.0 - s) < 1.8;
        sum += n.g * (o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y);
      }
      rl = vec4(0.0, sum, 0.0, 0.0);
      if (!same) {
        // (beside a face the edge is found by the ground's own slope, as fine as the cells are,
        // and what is no face has the shade of the nearest ground the map knows)
        rl = reliefLook(g, s / u_march.y);
        same = true;
        if (rl.b < 0.5) {
          float all = 0.0;
          sum = 0.0;
          for (int k = 0; k < 25; k++) {
            vec2 o = vec2(float(k % 5), float(k / 5)) - 2.0;
            vec4 n = baked(i + o + 0.5);
            if (n.b > 0.5 || abs(n.r * 255.0 - s) > 3.0) continue;
            vec2 d = o - f;
            float w = exp(-dot(d, d));
            sum += n.g * w;
            all += w;
          }
          if (all > 0.01) rl.g = sum / all;
        }
      }
    }
    if (!same) rl = reliefLook(toWorld(g), s / u_march.y);
  }
  float v = floor(clamp(s / u_march.x, 0.0, 1.0) * 65535.0 + 0.5);
  float hi = floor(v / 256.0);
  o = vec4(hi / 255.0, rl.g, rl.b > 0.5 ? (rl.a > 0.5 ? 1.0 : 0.5) : 0.0, (v - hi * 256.0) / 255.0);
}`;

/** The part of the picture a frame shows, for the map: its size and origin in device px. */
export interface MarchView {
  w: number;
  h: number;
  ox: number;
  oy: number;
  scale: number;
  ys: number;
  zk: number;
}

/**
 * Raised ground in a turned view, found once a frame for the whole picture.
 *
 * A turned view cannot use the picture-to-ground map baked for the view from the south, so the
 * ground under a point of the picture is found by walking its ray down the heights: some forty
 * reads of the heights for the walk and for how the ground found is lit. The ground, its shadows
 * and the sun's shadows each did that walk for every pixel of the screen, which was three
 * quarters of a turned frame's cost. Now the walk is done here, once for each cell of the picture
 * (`cells` to the art pixel, so one walk does for the many screen pixels in a cell and for all
 * three passes), into a small map the passes read with one fetch (MARCHED_GLSL).
 */
export class MarchMap {
  private prog: WebGLProgram | null = null;
  private u!: Record<
    'u_relief' | 'u_rgrid' | 'u_rface' | 'u_march' | 'u_mbox' | 'u_map' | 'u_baked',
    WebGLUniformLocation | null
  >;
  private readonly tex: WebGLTexture;
  private readonly fbo: WebGLFramebuffer;
  private w = 0;
  private h = 0;
  /** The first cell of the picture the map holds, and how many cells there are to the art pixel. */
  x0 = 0;
  y0 = 0;
  cells = 1;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.tex = texture(gl, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.fbo = gl.createFramebuffer();
  }

  /** Walk the picture `v` shows down to relief `R`, `cells` cells to the art pixel. */
  build(R: ReliefLayer, v: MarchView, cells: number): void {
    const gl = this.gl;
    // the cells the picture shows (view space: art px across, ground rows down), and two more
    const k = cells / v.scale;
    const x0 = Math.floor(-v.ox * k) - 2;
    const y0 = Math.floor((-v.oy * k) / v.ys) - 2;
    const w = Math.ceil((v.w - v.ox) * k) + 2 - x0;
    const h = Math.ceil(((v.h - v.oy) * k) / v.ys) + 2 - y0;
    this.x0 = x0;
    this.y0 = y0;
    this.cells = cells;
    // (kept a little larger than asked, so a picture growing by a cell is not a new texture)
    if (w > this.w || h > this.h || w < this.w - 64 || h < this.h - 64) {
      this.w = w + 16;
      this.h = h + 16;
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.w, this.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    }
    if (!this.prog) {
      this.prog = compile(gl, VS, FS);
      this.u = uniforms(gl, this.prog, [
        'u_relief',
        'u_rgrid',
        'u_rface',
        'u_march',
        'u_mbox',
        'u_map',
        'u_baked',
      ]);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.prog);
    bindTurn(gl, this.prog);
    R.bind(3, this.u.u_relief, this.u.u_rgrid, this.u.u_rface);
    const rise = v.zk / v.scale / v.ys;
    gl.uniform2f(this.u.u_march, R.top * rise, rise);
    gl.uniform3f(this.u.u_mbox, x0, y0, cells);
    gl.uniform1f(this.u.u_baked, walks() ? 0 : 1);
    gl.uniform1i(this.u.u_map, 2);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, R.map);
    gl.activeTexture(gl.TEXTURE0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    MARCHED.map = this;
  }

  /** Hand the map to a pass that reads it (MARCHED_GLSL), on texture unit `unit`. */
  bind(prog: WebGLProgram, unit: number): void {
    const gl = this.gl;
    let at = this.places.get(prog);
    if (!at) {
      at = uniforms(gl, prog, ['u_mmap', 'u_mbox']);
      this.places.set(prog, at);
    }
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(at.u_mmap, unit);
    gl.uniform3f(at.u_mbox, this.x0, this.y0, this.cells);
    gl.activeTexture(gl.TEXTURE0);
  }
  private readonly places = new WeakMap<
    WebGLProgram,
    Record<'u_mmap' | 'u_mbox', WebGLUniformLocation | null>
  >();
}

/** This frame's map, for the passes that read it. */
export const MARCHED: { map: MarchMap | null } = { map: null };

/** Bind this frame's walk for a pass that reads it (after `useProgram`), on texture unit `unit`. */
export function marchedOn(gl: WebGL2RenderingContext, prog: WebGLProgram, unit: number): void {
  if (MARCHED.map) MARCHED.map.bind(prog, unit);
  // (none yet: its sampler still wants a unit of its own, away from what is being drawn into)
  else gl.uniform1i(gl.getUniformLocation(prog, 'u_mmap'), unit);
}

export const MARCH_PROGRAMS: readonly Sources[] = [[VS, FS]];
