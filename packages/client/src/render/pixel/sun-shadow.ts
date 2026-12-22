import { compile, type Sources, texture, uniforms } from './gl';
import { RELIEF_GLSL, type ReliefLayer } from './relief-layer';
import { worldBox } from '../turn';
import type { StackView } from './voxel-batch';
import { SUN_BIAS, SUN_GLSL, SUN_TOP } from './sun-glsl';

export { SUN_BIAS, SUN_GLSL, SUN_TOP };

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
   * The ground's own heights into the map, looked for along the sun's ray of each texel: a hill, a terrace or a raised road throws its shadow on
   * the level beside it and on whatever stands or drives there. Between `begin` and `end`.
   */
  castGround(relief: ReliefLayer): void {
    if (relief.top <= 0) return;
    const gl = this.gl;
    if (!this.land) {
      const prog = compile(gl, LAND_VS, LAND_FS);
      this.land = {
        prog,
        u: uniforms(gl, prog, ['u_shbox', 'u_shear', 'u_land', 'u_relief', 'u_rgrid', 'u_rface']),
      };
    }
    const { prog, u } = this.land;
    gl.useProgram(prog);
    gl.uniform4fv(u.u_shbox!, this.box);
    gl.uniform3fv(u.u_shear!, this.shear);
    gl.uniform2f(u.u_land!, relief.top, this.w / this.box[2]!);
    relief.bind(2, u.u_relief!, u.u_rgrid!, u.u_rface!);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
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

  private reliefMap = false;

  dispose(): void {
    const gl = this.gl;
    gl.deleteTexture(this.tex);
    gl.deleteFramebuffer(this.fbo);
    gl.deleteVertexArray(this.vao);
  }
}

/** Steps a sun ray is walked down in before it closes in on the ground it meets. */
const LAND_STEPS = 16;

const LAND_VS = `#version 300 es
void main() {
  gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0);
}`;

/**
 * How high the ground stands that a sun's ray meets first, for each texel of the map: walked down
 * from the highest there is, as the picture's own rays are (march-map.ts), so the edge of a raised
 * road is thrown as clean as it is seen.
 */
const LAND_FS = `#version 300 es
precision highp float;
uniform vec4 u_shbox;
uniform vec3 u_shear;
uniform vec2 u_land;   // the highest the ground is; texels of the map to the art px
${RELIEF_GLSL}
void main() {
  vec2 g = u_shbox.xy + gl_FragCoord.xy / u_land.y;
  float miss = u_land.x;
  float hit = 0.0;
  for (int i = 0; i <= ${LAND_STEPS}; i++) {
    float h = u_land.x * (1.0 - float(i) / ${LAND_STEPS.toFixed(1)});
    if (groundAt(g - h * u_shear.xy) >= h) {
      hit = h;
      break;
    }
    miss = h;
  }
  for (int k = 0; k < 4; k++) {
    float m = 0.5 * (hit + miss);
    if (groundAt(g - m * u_shear.xy) >= m) hit = m;
    else miss = m;
  }
  gl_FragDepth = 1.0 - min(1.0, hit / u_shear.z);
}`;

/** Every program this file draws with, to start building before any is needed (`prelink`). */
export const SUN_PROGRAMS: readonly Sources[] = [[LAND_VS, LAND_FS]];
