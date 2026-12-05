import { compile, type Sources, texture, uniforms } from './gl';
import { GROUND_VS, SMOOTH_LIGHT } from './stack-shaders';
import { MARCHED_GLSL, RELIEF_GLSL, type ReliefLayer } from './relief-layer';
import { marchedOn } from './march-map';
import { bindTurn, TURN_GLSL, turned, worldBox } from '../turn';
import type { StackView } from './stack-batch';
import { SUN_BIAS, SUN_GLSL, SUN_TOP } from './sun-glsl';

export { SUN_BIAS, SUN_GLSL, SUN_TOP };

/** How dark a cast shadow is on the ground. */
const DARK = 0.6;
/** The tallest thing whose shadow is sure to be whole when it stands at the edge of the view. */
const REACH = 130;

/**
 * The sun's own view of the frame: one shadow map every slice is drawn into, read back by the
 * ground and by every slice, so everything throws a shadow of its own shape on everything else,
 * moving things included (a car's shadow turns with it, lies across a kerb and up a wall, and a
 * car under a tree is in the tree's shade).
 *
 * The map is laid out on the ground. The sun's rays are parallel, so a point `h` above the
 * ground is in the same ray as the spot of ground `h * shear` further on: that spot is where
 * the point goes in the map, and what is kept there is the height of the highest thing in that
 * ray. A point is in shade when the map holds something higher than itself. The heights are a
 * depth buffer (the highest wins, 24 bits), so the pass is depth only and what is hidden from
 * the sun is turned away before it is shaded.
 *
 * It covers the view and a margin, `density` texels to the art pixel, and moves in whole texels
 * so shadows do not crawl as the camera does.
 */
export class SunShadow {
  /** The map (a depth texture: 1 at flat ground, less the higher something stands). */
  readonly tex: WebGLTexture;
  private readonly fbo: WebGLFramebuffer;
  private tw = 0;
  private th = 0;
  /** The patch of ground the map covers: x, y, width, height (art px). */
  readonly box = new Float32Array(4);
  /** Ground px a shadow reaches per px of height, east and south; and `SUN_TOP`. */
  readonly shear = new Float32Array([0, 0, SUN_TOP]);
  /** Texels to the art pixel. */
  density = 2;
  /** Passing clouds: drift x, y (art px), how dark their shade is (0: none), 1 / their size. */
  readonly cloud = new Float32Array(4);
  private most = 0;
  private prog: WebGLProgram | null = null;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private readonly vao: WebGLVertexArrayObject;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.tex = texture(gl, gl.NEAREST);
    this.fbo = gl.createFramebuffer();
    this.vao = gl.createVertexArray();
  }

  /**
   * Lay the map over what `v` shows, for a sun that throws shadows `sx`, `sy` ground px per px
   * of height, and bind it to be drawn into (depth cleared, depth test on). Call `end` after.
   */
  begin(v: StackView, sx: number, sy: number): void {
    const gl = this.gl;
    this.shear[0] = sx;
    this.shear[1] = sy;
    // the ground on screen, and as far beyond it as something tall at its edge is thrown; what
    // stands high on screen stands on ground further south than the ground drawn there
    const top = v.top ?? 0;
    const up = ((REACH + top) * v.zk) / v.scale / v.ys;
    // (a turned view shows a turned box of the world: the box round it, see turn.ts)
    const vb = worldBox([
      -v.ox / v.scale - 8,
      -v.oy / (v.scale * v.ys) - 8,
      (v.w - v.ox) / v.scale + 8,
      (v.h - v.oy) / (v.scale * v.ys) + 8 + up,
    ]);
    const left = vb[0]!;
    const north = vb[1]!;
    const x1 = vb[2]! + Math.max(0, sx) * (REACH + top);
    const y1 = vb[3]! + Math.max(0, sy) * (REACH + top);
    // a whole big map at once (the overview) can be more than a texture holds: coarser then
    const most = (this.most ||= gl.getParameter(gl.MAX_TEXTURE_SIZE) as number) - 128;
    let k = this.density;
    while (k > 0.25 && Math.max(x1 - left, y1 - north) * k > most) k /= 2;
    const x0 = Math.floor(left * k) / k;
    const y0 = Math.floor(north * k) / k;
    const w = Math.ceil(((x1 - x0) * k) / 64) * 64;
    const h = Math.ceil(((y1 - y0) * k) / 64) * 64;
    if (w > this.tw || h > this.th) {
      this.tw = Math.max(w, this.tw);
      this.th = Math.max(h, this.th);
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.DEPTH_COMPONENT24,
        this.tw,
        this.th,
        0,
        gl.DEPTH_COMPONENT,
        gl.UNSIGNED_INT,
        null,
      );
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.tex, 0);
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
    }
    this.box[0] = x0;
    this.box[1] = y0;
    this.box[2] = this.tw / k;
    this.box[3] = this.th / k;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.tw, this.th);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
  }

  /**
   * The ground's own heights into the map, as a sheet of `STEP` px squares lifted to the ground
   * and pushed along the sun's rays: a hill, a terrace or a raised road throws its shadow on
   * the level beside it and on whatever stands or drives there. Between `begin` and `end`.
   */
  castGround(relief: ReliefLayer): void {
    if (relief.top <= 0) return;
    const gl = this.gl;
    if (!this.land) {
      const prog = compile(gl, LAND_VS, LAND_FS);
      this.land = {
        prog,
        u: uniforms(gl, prog, ['u_shbox', 'u_shear', 'u_grid', 'u_relief', 'u_rgrid', 'u_rface']),
      };
    }
    const { prog, u } = this.land;
    const [sx, sy] = this.shear as unknown as [number, number];
    const far = relief.top;
    // the ground whose shadow can land in the map: the map's patch, and up the rays from it
    const x0 = Math.floor((this.box[0]! - Math.max(0, sx) * far) / STEP) * STEP;
    const y0 = Math.floor((this.box[1]! - Math.max(0, sy) * far) / STEP) * STEP;
    const x1 = this.box[0]! + this.box[2]! + Math.max(0, -sx) * far;
    const y1 = this.box[1]! + this.box[3]! + Math.max(0, -sy) * far;
    const nx = Math.ceil((x1 - x0) / STEP);
    const ny = Math.ceil((y1 - y0) / STEP);
    gl.useProgram(prog);
    gl.uniform4fv(u.u_shbox!, this.box);
    gl.uniform3fv(u.u_shear!, this.shear);
    gl.uniform4f(u.u_grid!, x0, y0, STEP, nx);
    relief.bind(2, u.u_relief!, u.u_rgrid!, u.u_rface!);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, nx * ny * 6);
    gl.bindVertexArray(null);
  }

  private land: { prog: WebGLProgram; u: Record<string, WebGLUniformLocation | null> } | null =
    null;

  /** Back to the frame itself (`target`: where it is being drawn; null for the canvas). */
  end(target: WebGLFramebuffer | null, w: number, h: number): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, w, h);
  }

  /** Bind the map to texture unit `unit` and give a shader what it needs to read it. */
  bind(
    unit: number,
    sampler: WebGLUniformLocation | null,
    box: WebGLUniformLocation | null,
    shear: WebGLUniformLocation | null,
    cloud?: WebGLUniformLocation | null,
  ): void {
    const gl = this.gl;
    if (cloud) gl.uniform4fv(cloud, this.cloud);
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(sampler, unit);
    gl.uniform4fv(box, this.box);
    gl.uniform3fv(shear, this.shear);
    gl.activeTexture(gl.TEXTURE0);
  }

  /**
   * The shadows on the ground, over the ground already drawn: blending must be on
   * (premultiplied). `fine` is the ground's grid (cells to the art px), `size` the world's.
   */
  drawGround(
    v: StackView,
    relief: ReliefLayer,
    size: readonly [number, number],
    fine: number,
    strength: number,
  ): void {
    const gl = this.gl;
    if (!this.prog) {
      this.prog = compile(gl, GROUND_VS, sunGroundFs(!!relief.map));
      this.u = uniforms(gl, this.prog, [
        'u_view',
        'u_origin',
        'u_scale',
        'u_ys',
        'u_size',
        'u_fine',
        'u_alpha',
        'u_map',
        'u_sh',
        'u_shbox',
        'u_shear',
        'u_relief',
        'u_rgrid',
        'u_rface',
        'u_cloud',
        'u_march',
      ]);
      this.reliefMap = !!relief.map;
    } else if (this.reliefMap !== !!relief.map) {
      this.prog = null;
      this.drawGround(v, relief, size, fine, strength);
      return;
    }
    const u = this.u;
    gl.useProgram(this.prog);
    bindTurn(gl, this.prog);
    const rise = v.zk / v.scale / v.ys;
    gl.uniform2f(u.u_march!, turned() ? relief.top * rise : 0, rise);
    marchedOn(this.prog!, 5);
    gl.uniform2f(u.u_view!, v.w, v.h);
    gl.uniform2f(u.u_origin!, v.ox, v.oy);
    gl.uniform1f(u.u_scale!, v.scale);
    gl.uniform1f(u.u_ys!, v.ys);
    gl.uniform2f(u.u_size!, size[0], size[1]);
    gl.uniform1f(u.u_fine!, fine);
    gl.uniform1f(u.u_alpha!, DARK * strength);
    if (relief.map) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, relief.map);
      gl.uniform1i(u.u_map!, 1);
    }
    relief.bind(2, u.u_relief!, u.u_rgrid!, u.u_rface!);
    this.bind(3, u.u_sh!, u.u_shbox!, u.u_shear!, u.u_cloud);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);
  }

  private reliefMap = false;

  dispose(): void {
    const gl = this.gl;
    gl.deleteTexture(this.tex);
    gl.deleteFramebuffer(this.fbo);
    gl.deleteVertexArray(this.vao);
  }
}

/** The side of a square of the sheet the ground is drawn into the map as (art px). */
const STEP = 4;

const LAND_VS = `#version 300 es
uniform vec4 u_shbox;
uniform vec3 u_shear;
uniform vec4 u_grid;   // the sheet: x, y, the side of a square, squares to the row
${RELIEF_GLSL}
void main() {
  int id = gl_VertexID % 6;
  int q = gl_VertexID / 6;
  int nx = int(u_grid.w);
  vec2 corner = vec2(id == 1 || id == 2 || id == 4 ? 1.0 : 0.0, id == 2 || id == 4 || id == 5 ? 1.0 : 0.0);
  vec2 p = u_grid.xy + (vec2(float(q % nx), float(q / nx)) + corner) * u_grid.z;
  // The height grid is coarse, and an edge that runs aslant across it is stepped: thrown as it
  // is, a wall's shadow has teeth. So the edge that is thrown is the ground smoothed over a few
  // px, and never higher than the ground is (or the foot of a wall would shade itself).
  float here = groundAt(p);
  float round = (here * 2.0
    + groundAt(p + vec2(6.0, 0.0)) + groundAt(p - vec2(6.0, 0.0))
    + groundAt(p + vec2(0.0, 6.0)) + groundAt(p - vec2(0.0, 6.0))
    + groundAt(p + vec2(4.5, 4.5)) + groundAt(p - vec2(4.5, 4.5))
    + groundAt(p + vec2(4.5, -4.5)) + groundAt(p - vec2(4.5, -4.5))) / 10.0;
  float high = max(0.0, min(here, round));
  vec2 g = (p + high * u_shear.xy - u_shbox.xy) / u_shbox.zw;
  gl_Position = vec4(g * 2.0 - 1.0, 1.0 - 2.0 * min(1.0, high / u_shear.z), 1.0);
}`;

const LAND_FS = `#version 300 es
precision highp float;
void main() {}`;

/**
 * The ground's share of the sun's shadows, on the ground's own fine grid. Four texels of the map
 * round the cell say how much of it is covered; a part covered cell is dithered on the Bayer
 * grid, so a shadow's edge steps in fine cells and is never a blur.
 */
const sunGroundFs = (relief: boolean): string => `#version 300 es
${relief ? '#define RELIEF' : ''}
precision highp float;
in vec2 v_uv;
uniform vec2 u_size;
uniform float u_alpha;
uniform float u_fine;
#ifdef RELIEF
uniform sampler2D u_map;
#endif
${RELIEF_GLSL}${TURN_GLSL}${MARCHED_GLSL}
${SUN_GLSL}
out vec4 o;
float bayer(ivec2 p) {
  int i = (p.y & 3) * 4 + (p.x & 3);
  int t[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(t[i]) + 0.5) / 16.0;
}
void main() {
  vec2 cell = floor(v_uv * u_size * u_fine);
  vec2 at = (cell + 0.5) / u_fine;
  if (isTurned()) {
    at.y += marchShift(at);
    at = toWorld(at);
  } else {
#ifdef RELIEF
  // a shadow lies on the ground, so it is found where the ground under this cell is
  at.y += floor(texelFetch(u_map, ivec2(clamp(floor(at), vec2(0.0), u_size - 1.0)), 0).r * 255.0 + 0.5);
#endif
  }
  float g = groundAt(at);
  vec2 ts = vec2(textureSize(u_sh, 0));
  vec2 p = (at + g * u_shear.xy - u_shbox.xy) / u_shbox.zw * ts - 0.5;
  vec2 i = floor(p);
  vec2 f = p - i;
  if (i.x < 0.0 || i.y < 0.0 || i.x > ts.x - 2.0 || i.y > ts.y - 2.0) discard;
  float lim = g + ${SUN_BIAS.toFixed(1)};
  ivec2 t = ivec2(i);
  float a = step(lim, (1.0 - texelFetch(u_sh, t, 0).r) * u_shear.z);
  float b = step(lim, (1.0 - texelFetch(u_sh, t + ivec2(1, 0), 0).r) * u_shear.z);
  float c = step(lim, (1.0 - texelFetch(u_sh, t + ivec2(0, 1), 0).r) * u_shear.z);
  float d = step(lim, (1.0 - texelFetch(u_sh, t + ivec2(1, 1), 0).r) * u_shear.z);
  float cov = mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  // a passing cloud's shade, soft, over the cast shadows
  cov = max(cov, cloudShade(vec3(at, g)));
  if (cov < 0.04${SMOOTH_LIGHT ? '' : ' || cov < bayer(ivec2(cell))'}) discard;
  // shade is the sky's light without the sun's: a little blue
  o = vec4(vec3(0.0, 0.01, 0.05) * u_alpha, u_alpha)${SMOOTH_LIGHT ? ' * cov' : ''};
}`;

/** Every program this file draws with, to start building before any is needed (`prelink`). */
export const SUN_PROGRAMS: readonly Sources[] = [
  [LAND_VS, LAND_FS],
  [GROUND_VS, sunGroundFs(false)],
  [GROUND_VS, sunGroundFs(true)],
];
