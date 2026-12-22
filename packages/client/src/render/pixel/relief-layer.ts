import { Relief } from '@demodogs/sim';
import { ReliefBake, reliefChange } from '../relief-map';
import { texture } from './gl';
import { walks } from '../turn';

/** A tile of the coarse look at the ground `span` answers from (art px). */
export const LAND_TILE = 16;

/**
 * A venue's raised ground on the GPU: its heights as a small filtered texture (one value to the
 * relief's grid cell, read by whatever stands on the ground to lift itself), and the picture-to-
 * ground map (see relief-map.ts) the ground's own shader reads. A flat venue has a single zero.
 */
export class ReliefLayer {
  /**
   * Heights, filtered floats, as `Relief` keeps them: the hills (art px), how many terraces up,
   * and the raised road's four values (two in the grid's upper half, two in a second grid under it).
   */
  readonly heights: WebGLTexture;
  /** The picture-to-ground map, or null on flat ground. */
  readonly map: WebGLTexture | null = null;
  /** The height grid's size, as the shaders need it to find a point's texel. */
  readonly gw: number = 1;
  readonly gh: number = 1;
  /** The highest the ground stands. */
  top: number = 0;
  /** Goes up each time the ground changes. */
  version = 0;
  /** The map as baked, kept so that a change to the ground bakes only what it changed again. */
  private readonly baked: ReliefBake | null = null;
  /** Whether the map looks at jump pieces, which are a world's own and not in the relief. */
  readonly pieces: boolean;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private relief: Relief | null,
    w = 1,
    h = 1,
    private readonly rise = 1,
    faces: ((x: number, y: number) => number) | null = null,
    blocks: ((x: number, y: number) => number) | null = null,
    /** Keep the bake (a few bytes to every px of the map) so `update` can change it in part. */
    keep = false,
  ) {
    this.pieces = !!(faces || blocks);
    this.heights = texture(gl, gl.LINEAR);
    if (!relief) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 1, 2, 0, gl.RGBA, gl.FLOAT, new Float32Array(8));
      return;
    }
    this.gw = relief.gw;
    this.gh = relief.gh;
    this.top = relief.max;
    this.loadHeights(relief);
    this.map = texture(gl, gl.NEAREST);
    const baked = new ReliefBake(w, h, rise, faces, blocks);
    baked.bake(relief);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, baked.out);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    if (keep) this.baked = baked;
  }

  /** The heights as the shaders read them: two grids, one above the other. */
  private loadHeights(relief: Relief): void {
    const gl = this.gl;
    // hills, terraces and the raised road's side and height; then the on-ramps' height and width
    const n = this.gw * this.gh;
    const all = new Float32Array(n * 8);
    const P = relief.plat;
    for (let i = 0; i < n; i++) {
      all[i * 4] = relief.hills[i]!;
      all[i * 4 + 1] = relief.bank[i]!;
      if (!P) continue;
      all[i * 4 + 2] = P[i * 4]!;
      all[i * 4 + 3] = P[i * 4 + 1]!;
      all[(n + i) * 4] = P[i * 4 + 2]!;
      all[(n + i) * 4 + 1] = P[i * 4 + 3]!;
    }
    gl.bindTexture(gl.TEXTURE_2D, this.heights);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, this.gw, this.gh * 2, 0, gl.RGBA, gl.FLOAT, all);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }

  /**
   * The same map with its ground changed (the track creator, as a stretch of road is lifted, or
   * the same track built again): the heights go up anew, and only the part of the picture the
   * change can be seen in is baked again. False when this layer cannot become that relief (a
   * map of another size or pitch, flat ground either side, jump pieces unless `pieces` says they
   * are the ones it was made with): a new one must be made.
   */
  update(relief: Relief | null, w: number, h: number, rise: number, pieces = false): boolean {
    const B = this.baked;
    const old = this.relief;
    if (!B || !old || !relief || !this.map) return false;
    if (B.w !== w || B.h !== h || rise !== this.rise || relief.gw !== this.gw) return false;
    if (relief.gh !== this.gh || (this.pieces && !pieces)) return false;
    const changed = reliefChange(old, relief);
    this.relief = relief;
    this.top = relief.max;
    if (!changed) return true;
    this.low = null;
    this.version++;
    const gl = this.gl;
    this.loadHeights(relief);
    const box = B.bake(relief, changed);
    const bw = box.x1 - box.x0;
    const bh = box.y1 - box.y0;
    if (bw <= 0 || bh <= 0) return true;
    gl.bindTexture(gl.TEXTURE_2D, this.map);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, w);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, box.x0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, box.y0);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, box.x0, box.y0, bw, bh, gl.RGBA, gl.UNSIGNED_BYTE, B.out);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    return true;
  }

  /** The lowest and highest ground in each tile, two values a tile, worked out when asked for. */
  private low: Float32Array | null = null;

  /**
   * The lowest and highest the ground could stand anywhere in tiles x0..x1 by y0..y1 (in tiles,
   * the ends not whole ones), a little to spare; and the most it changes there from one point of
   * the grid to the next. Flat ground is all 0.
   */
  span(x0: number, y0: number, x1: number, y1: number, out: [number, number, number]): void {
    const R = this.relief;
    out[0] = out[1] = out[2] = 0;
    if (!R) return;
    const C = Relief.CELL;
    const per = LAND_TILE / C;
    const tw = Math.ceil(R.gw / per);
    const th = Math.ceil(R.gh / per);
    if (!this.low) {
      const T = (this.low = new Float32Array(tw * th * 3));
      for (let y = 0; y < th; y++)
        for (let x = 0; x < tw; x++) {
          let lo = Infinity;
          let hi = 0;
          let step = 0;
          // (and the row and column either side: a sheer edge stands between two points)
          for (let j = -1; j <= per + 1; j++)
            for (let i = -1; i <= per + 1; i++) {
              const v = R.at((x * per + i) * C, (y * per + j) * C);
              if (v < lo) lo = v;
              if (v > hi) hi = v;
              step = Math.max(
                step,
                Math.abs(R.at((x * per + i + 1) * C, (y * per + j) * C) - v),
                Math.abs(R.at((x * per + i) * C, (y * per + j + 1) * C) - v),
              );
            }
          T[(y * tw + x) * 3] = lo;
          T[(y * tw + x) * 3 + 1] = hi;
          T[(y * tw + x) * 3 + 2] = step;
        }
    }
    const T = this.low;
    const at = (v: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor(v)));
    let lo = Infinity;
    let hi = 0;
    let step = 0;
    for (let y = at(y0, th); y <= at(y1 - 1e-6, th); y++)
      for (let x = at(x0, tw); x <= at(x1 - 1e-6, tw); x++) {
        lo = Math.min(lo, T[(y * tw + x) * 3]!);
        hi = Math.max(hi, T[(y * tw + x) * 3 + 1]!);
        step = Math.max(step, T[(y * tw + x) * 3 + 2]!);
      }
    if (hi <= 0) return;
    out[0] = Math.max(0, lo - 0.5);
    out[1] = hi + 0.5;
    out[2] = step;
  }

  /** How high the ground stands at (x, y). */
  at(x: number, y: number): number {
    return this.relief ? this.relief.at(x, y) : 0;
  }

  /** Bind the heights to texture unit `unit` and tell a shader where they are. */
  bind(
    unit: number,
    sampler: WebGLUniformLocation | null,
    grid: WebGLUniformLocation | null,
    face: WebGLUniformLocation | null,
  ): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, this.heights);
    gl.uniform1i(sampler, unit);
    const R = this.relief;
    gl.uniform4f(grid, this.gw * Relief.CELL, this.gh * Relief.CELL, R?.step ?? 0, R?.steps ?? 0);
    gl.uniform1f(face, R?.face ?? 1);
    gl.activeTexture(gl.TEXTURE0);
  }

  dispose(): void {
    this.gl.deleteTexture(this.heights);
    if (this.map) this.gl.deleteTexture(this.map);
  }
}

/**
 * GLSL: the ground's height at a point, from the heights texture (`u_relief`: the hills and how
 * many terraces up, as Relief keeps them), worked out as `Relief.at` does.
 */
export const RELIEF_GLSL = `
uniform highp sampler2D u_relief;
uniform vec4 u_rgrid;   // the height grid's reach in art px; a terrace's height, how many
uniform float u_rface;  // how much of a terrace is its face
float groundAt(vec2 p) {
  vec2 uv = (p + ${(Relief.CELL / 2).toFixed(1)}) / u_rgrid.xy;
  float edge = ${(Relief.CELL / 2).toFixed(1)} / u_rgrid.y;
  uv.y = clamp(uv.y, edge, 1.0 - edge) * 0.5;
  vec4 t = textureLod(u_relief, uv, 0.0);
  float h = t.r;
  if (t.a > 0.0) {
    // raised road: a wall shaped after its smooth values are read (see Relief.plat)
    vec2 l = textureLod(u_relief, uv + vec2(0.0, 0.5), 0.0).rg;
    h += l.r * clamp(t.b + l.g, 0.0, 1.0) + (t.a - l.r) * clamp(t.b, 0.0, 1.0);
  }
  float q = t.g + 0.5;
  float fl = floor(q);
  return h + min(u_rgrid.w, fl + max(0.0, (q - fl - (1.0 - u_rface)) / u_rface)) * u_rgrid.z;
}`;

/** Steps a turned view walks down a picture row's ray before it closes in on the ground. */
const MARCH_STEPS = 14;

/**
 * GLSL (after RELIEF_GLSL and TURN_GLSL): raised ground in a turned view. The picture-to-ground
 * map is baked for a camera looking from the south, so when the view turns the ground under a
 * point of the picture is found here instead: the ray through it is walked down from as high as
 * the ground stands to the ground, and the first ground it meets is what is seen. `u_march`: the
 * most a picture row is shifted (the highest ground, in rows), and rows per px of height.
 */
export const MARCH_GLSL = `
uniform vec2 u_march;
float rowsUp(vec2 q, float s) {
  return groundAt(toWorld(under(q, s))) * u_march.y - s;
}
// how far south (in view space) of picture point q the ground seen there lies
// (looked for from \`top\` down to \`low\`, in \`steps\` steps and then halvings)
float marchFrom(vec2 q, float top, float low, int steps) {
  float miss = top;
  float hit = low;
  for (int i = 0; i <= steps; i++) {
    float s = mix(top, low, float(i) / float(steps));
    if (rowsUp(q, s) >= 0.0) {
      hit = s;
      break;
    }
    miss = s;
  }
  if (hit >= top) return top;
  for (int k = 0; k < 5; k++) {
    float m = 0.5 * (hit + miss);
    if (rowsUp(q, m) >= 0.0) hit = m;
    else miss = m;
  }
  return hit;
}
float marchShift(vec2 q) {
  return u_march.x <= 0.0 ? 0.0 : marchFrom(q, u_march.x, 0.0, ${MARCH_STEPS});
}
// How the ground at world point p (height v) looks, as relief-map.ts bakes it for the fixed
// view: g its shade (x 128/255), b 1 on a face, a the face's look (the raised road's wall or none).
vec4 reliefLook(vec2 p, float v) {
  float lit = (groundAt(p + vec2(3.0, 0.0)) - groundAt(p - vec2(3.0, 0.0)) + groundAt(p + vec2(0.0, 3.0)) - groundAt(p - vec2(0.0, 3.0))) / 6.0;
  vec2 sl = vec2(groundAt(p + vec2(1.0, 0.0)) - groundAt(p - vec2(1.0, 0.0)), groundAt(p + vec2(0.0, 1.0)) - groundAt(p - vec2(0.0, 1.0))) * 0.5;
  float slope = length(sl);
  vec2 uv = (p + ${(Relief.CELL / 2).toFixed(1)}) / u_rgrid.xy;
  uv.y = clamp(uv.y, 0.0, 1.0) * 0.5;
  bool plat = textureLod(u_relief, uv, 0.0).a > 0.0;
  bool steep = slope > (plat ? 0.7 : 1.0);
  float shade = steep ? 1.0 + clamp(lit * 0.5, -0.5, 0.22) : 1.0 + clamp(lit * 1.7, -0.46, 0.4);
  if (groundAt(p - 5.0) - v > 4.0 || groundAt(p - 12.0) - v > 10.0 || groundAt(p - 20.0) - v > 17.0) shade *= 0.64;
  else {
    float lo = min(min(groundAt(p + vec2(2.0, 0.0)), groundAt(p + vec2(0.0, 2.0))), min(groundAt(p - vec2(2.0, 0.0)), groundAt(p - vec2(0.0, 2.0))));
    float hi = max(max(groundAt(p + vec2(2.0, 0.0)), groundAt(p + vec2(0.0, 2.0))), max(groundAt(p - vec2(2.0, 0.0)), groundAt(p - vec2(0.0, 2.0))));
    if (v - lo > 4.0) shade *= plat ? 1.3 : 1.16;
    else if (hi - v > 4.0) shade *= 0.8;
  }
  return vec4(0.0, clamp(shade * 128.0, 0.0, 255.0) / 255.0, steep ? 1.0 : 0.0, steep && plat ? 224.0 / 255.0 : 0.0);
}`;

/**
 * GLSL for a pass that draws raised ground in a turned view: the walk of MARCH_GLSL as it was
 * done once this frame for every cell of the picture (march-map.ts), read back with one fetch.
 * `u_mbox`: the map's first cell and how many cells there are to the art pixel.
 */
export const MARCHED_GLSL = `
uniform vec2 u_march;
uniform sampler2D u_mmap;
uniform vec3 u_mbox;
vec4 marched(vec2 q) {
  ivec2 c = ivec2(floor(q * u_mbox.z)) - ivec2(u_mbox.xy);
  return texelFetch(u_mmap, clamp(c, ivec2(0), textureSize(u_mmap, 0) - 1), 0);
}
// how far south (in view space) of picture point q the ground seen there lies
float marchShift(vec2 q) {
  if (u_march.x <= 0.0) return 0.0;
  vec4 t = marched(q);
  return (t.r * 65280.0 + t.a * 255.0) / 65535.0 * u_march.x;
}
// how the ground seen at picture point q looks (as reliefLook has it)
vec4 marchLook(vec2 q) {
  if (u_march.x <= 0.0) return vec4(0.0, 128.0 / 255.0, 0.0, 0.0);
  vec4 t = marched(q);
  return vec4(0.0, t.g, t.b > 0.25 ? 1.0 : 0.0, t.b > 0.75 ? 224.0 / 255.0 : 0.0);
}`;

/** Bind what MARCHED_GLSL reads (the heights on texture unit 3) for view `v`. */
export function marchOn(
  gl: WebGL2RenderingContext,
  R: ReliefLayer,
  v: { zk: number; scale: number; ys: number },
  relief: WebGLUniformLocation | null,
  grid: WebGLUniformLocation | null,
  face: WebGLUniformLocation | null,
  march: WebGLUniformLocation | null,
): void {
  R.bind(3, relief, grid, face);
  marchedFor(gl, R, v, march);
}

/** Tell a pass how far the ground's heights shift the picture (`u_march`, for MARCHED_GLSL). */
export function marchedFor(
  gl: WebGL2RenderingContext,
  R: ReliefLayer,
  v: { zk: number; scale: number; ys: number },
  march: WebGLUniformLocation | null,
): void {
  const rise = v.zk / v.scale / v.ys;
  gl.uniform2f(march, walks() ? R.top * rise : 0, rise);
}
