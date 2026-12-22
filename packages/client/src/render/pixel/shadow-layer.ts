import { fineGrid } from '../strips';
import type { ShadowMap } from '../cast';
import { compile, texture, uniforms, type Sources } from './gl';
import { GROUND_VS, shadowFs } from './stack-shaders';
import { marchOn, type ReliefLayer } from './relief-layer';
import { marchedOn } from './march-map';
import { bindTurn, SPOT, turned } from '../turn';
import type { StackView } from './voxel-batch';

/** How dark a cast shadow is. */
const DARK = 0.3;

/**
 * Tall scenery's cast shadows (see cast.ts) as a one-channel texture over the ground, drawn as
 * one quad blended over it. Changes go up as one box, as the ground's marks do.
 */
export class ShadowLayer {
  private readonly tex: WebGLTexture;
  private readonly deep: WebGLTexture;
  private readonly prog: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly u;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly map: ShadowMap,
    private readonly relief: ReliefLayer | null = null,
  ) {
    // filtered: the edge of the mask blends over one art px, and the shader dithers that
    this.tex = texture(gl, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, map.w, map.h, 0, gl.RED, gl.UNSIGNED_BYTE, map.mask);
    this.deep = texture(gl, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, map.w, map.h, 0, gl.RED, gl.UNSIGNED_BYTE, map.deep);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    map.dirty = null;
    this.prog = compile(gl, GROUND_VS, shadowFs(!!relief?.map));
    this.u = uniforms(gl, this.prog, [
      'u_view',
      'u_origin',
      'u_scale',
      'u_ys',
      'u_size',
      'u_tex',
      'u_alpha',
      'u_fine',
      'u_map',
      'u_deep',
      'u_only',
      'u_relief',
      'u_rgrid',
      'u_rface',
      'u_march',
    ]);
    this.vao = gl.createVertexArray();
  }

  /** Copy up the box of the mask that changed. */
  sync(): void {
    const M = this.map;
    const d = M.dirty;
    if (!d) return;
    M.dirty = null;
    const x0 = Math.max(0, d[0]);
    const y0 = Math.max(0, d[1]);
    const x1 = Math.min(M.w, d[2]);
    const y1 = Math.min(M.h, d[3]);
    if (x1 <= x0 || y1 <= y0) return;
    const bw = x1 - x0;
    const box = new Uint8Array(bw * (y1 - y0));
    const gl = this.gl;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    for (const [from, tex] of [
      [M.mask, this.tex],
      [M.deep, this.deep],
    ] as const) {
      for (let y = y0; y < y1; y++)
        box.set(from.subarray(y * M.w + x0, y * M.w + x1), (y - y0) * bw);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, bw, y1 - y0, gl.RED, gl.UNSIGNED_BYTE, box);
    }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }

  /**
   * Draw over the ground; blending must be on (premultiplied). `deepOnly`: the cast shadows are
   * someone else's (the sun's map); draw just the deeper shade beyond a deck's far edge.
   */
  draw(v: StackView, strength = 1, deepOnly = false): void {
    const gl = this.gl;
    const u = this.u;
    // (decks are few: nothing is drawn where none is in view, and no more of the screen than theirs)
    const box = deepOnly ? this.decks(v) : null;
    if (deepOnly && !box) return;
    gl.useProgram(this.prog);
    bindTurn(gl, this.prog);
    gl.uniform2f(u.u_view, v.w, v.h);
    gl.uniform2f(u.u_origin, v.ox, v.oy);
    gl.uniform1f(u.u_scale, v.scale);
    gl.uniform1f(u.u_ys, v.ys);
    gl.uniform1f(u.u_fine, fineGrid(v.scale));
    gl.uniform2f(u.u_size, this.map.w, this.map.h);
    gl.uniform1f(u.u_alpha, DARK * strength);
    gl.uniform1f(u.u_only, deepOnly ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(u.u_tex, 0);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.deep);
    gl.uniform1i(u.u_deep, 2);
    gl.activeTexture(gl.TEXTURE0);
    if (this.relief?.map) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.relief.map);
      gl.uniform1i(u.u_map, 1);
      gl.activeTexture(gl.TEXTURE0);
      marchOn(gl, this.relief, v, u.u_relief, u.u_rgrid, u.u_rface, u.u_march);
      marchedOn(gl, this.prog, 4);
    }
    if (box) {
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(box[0], v.h - box[3], box[2] - box[0], box[3] - box[1]);
    }
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);
    if (box) gl.disable(gl.SCISSOR_TEST);
  }

  /** The part of the screen the shade beyond decks can lie in, device px from the top left. */
  private decks(v: StackView): [number, number, number, number] | null {
    const M = this.map;
    if (turned()) return M.decksIn(0, 0, M.w, M.h) && [0, 0, v.w, v.h];
    const sy = v.scale * v.ys;
    // (raised ground shows further up the picture than it lies, and to a side under the 3D camera)
    const up = (v.top ?? 0) * v.zk;
    const side = SPOT.on ? up : 0;
    const d = M.decksIn(
      (-v.ox - side) / v.scale,
      (-v.oy - side) / sy,
      (v.w - v.ox + side) / v.scale,
      (v.h - v.oy + up) / sy,
    );
    if (!d) return null;
    const x0 = Math.max(0, Math.floor(v.ox + d[0] * v.scale - side) - 2);
    const y0 = Math.max(0, Math.floor(v.oy + d[1] * sy - up - side) - 2);
    const x1 = Math.min(v.w, Math.ceil(v.ox + d[2] * v.scale + side) + 2);
    const y1 = Math.min(v.h, Math.ceil(v.oy + d[3] * sy) + 2);
    return x0 < x1 && y0 < y1 ? [x0, y0, x1, y1] : null;
  }

  dispose(): void {
    this.gl.deleteTexture(this.tex);
    this.gl.deleteTexture(this.deep);
    this.gl.deleteVertexArray(this.vao);
  }
}

/** Every program this file draws with, to start building before any is needed (`prelink`). */
export const SHADOW_PROGRAMS: readonly Sources[] = [
  [GROUND_VS, shadowFs(false)],
  [GROUND_VS, shadowFs(true)],
];
