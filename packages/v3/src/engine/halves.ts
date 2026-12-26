import {
  bind,
  bindArray,
  colorTarget,
  corners,
  drop,
  onto,
  type Program,
  sets,
  shows,
  type Target,
  texture,
} from './gl';
import { HEAD } from './shaders';

/** More copies than there ever are of one. */
const COPIES = 8;

/** A part of a picture as it is, where it is to be: `u_part` its corner and size. */
export const HALF_FS = `${HEAD}
uniform sampler2D u_from;
uniform vec4 u_part;
in vec2 v_uv;
out vec4 o_color;
void main() {
  o_color = textureLod(u_from, u_part.xy + v_uv * u_part.zw, 0.0);
}`;

/** Its coarser copies, side by side from the first one on: `u_size` is how many points of it `u_part`
 * is, and `u_corner` where they begin. Each point of them is what all those it stands for come to, out of the
 * picture itself: one go does for all, where one after another each would have to wait for the one before. (Of
 * four points that touch the chip tells the middle by itself.) */
export const ROW_FS = `${HEAD}
uniform sampler2D u_from;
uniform vec4 u_part;
uniform vec2 u_size;
uniform vec2 u_corner;
out vec4 o_color;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy - u_corner);
  ivec2 n = ivec2(u_size) >> 1;
  int reads = 1;
  for (int k = 0; k < ${String(COPIES)} && at.x >= n.x; k++) {
    at.x -= n.x;
    n >>= 1;
    reads *= 2;
  }
  o_color = vec4(0.0);
  if (at.x >= n.x || at.y >= n.y) return;
  vec2 far = u_part.zw / vec2(n * reads);
  vec2 from = u_part.xy + (vec2(at * reads) + 0.5) * far;
  for (int y = 0; y < reads; y++)
    for (int x = 0; x < reads; x++) o_color += textureLod(u_from, from + vec2(x, y) * far, 0.0);
  o_color /= float(reads * reads);
}`;

/** What one reads out of each copy of a picture, side by side: of a flat one, or a page of a book. */
export const tryFS = (book: boolean): string => `${HEAD}
uniform ${book ? 'sampler2DArray u_paint' : 'sampler2D u_from'};
out vec4 o_color;
void main() {
  float lod = floor(gl_FragCoord.x);
  o_color = ${book ? 'textureLod(u_paint, vec3(0.4, 0.6, 1.0), lod)' : 'textureLod(u_from, vec2(0.4, 0.6), lod)'};
}`;

/** How a copy gets from where it was worked out to where it belongs: taken over by the chip as it
 * is, or drawn; or not at all. */
export type Way = 'taken' | 'drawn' | 'none';

/** A flat picture, or a book of them, that parts of a sheet belong in, and the unit it is on. */
export interface Into {
  readonly tex: WebGLTexture;
  readonly unit: number;
  readonly book: boolean;
}

/** A part of a sheet: its corner there, how big it is, and where it belongs, the corner of that and the page of a book. */
export interface Part {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly to: Readonly<{ x: number; y: number; page: number }>;
}

/** What it is tried out with: as big as a square of the ground is painted, and in this colour. */
const TRIED = { size: 132, halves: 5, color: [200, 120, 60, 255] } as const;

/**
 * Copies of a picture, every one half as fine as the one before: what is seen from afar or at a
 * slant is read out of those. Chips differ in what they let one do here: on one phone whatever went
 * straight from one copy of a picture into the next came out black. So they are worked out on a sheet
 * of their own, all of them in one go, and how they get from there to their places is tried out on
 * the chip at hand, once.
 */
export class Halves {
  private readonly sheets = new Map<string, Target>();
  private readonly fbo: WebGLFramebuffer;
  private readonly found = new Map<boolean, Way>();

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly programs: Readonly<Record<'half' | 'row' | 'tryFlat' | 'tryBook', Program>>,
    private readonly unit: { readonly from: number; readonly book: number },
    /** What is drawn with, as nothing has corners here. Whoever has copies made has it bound. */
    private readonly empty: WebGLVertexArrayObject,
  ) {
    this.fbo = gl.createFramebuffer();
  }

  /** The way that works here, for the pages of a book or for flat pictures. */
  way(book: boolean): Way {
    let way = this.found.get(book);
    if (!way) {
      // (whoever asks goes on where they were)
      const { gl } = this;
      const on = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
      way = (['taken', 'drawn'] as const).find((w) => this.works(w, book)) ?? 'none';
      this.found.set(book, way);
      gl.bindFramebuffer(gl.FRAMEBUFFER, on);
    }
    return way;
  }

  /** A sheet to work on, so many points each way. */
  sheet(w: number, h: number): Target {
    const key = `${w} ${h}`;
    let t = this.sheets.get(key);
    if (!t) this.sheets.set(key, (t = colorTarget(this.gl, w, h)));
    return t;
  }

  /**
   * Parts of a sheet that was drawn on last go each to its place, and so many copies of each of them, itself being the
   * first, every one half as fine as the one before. A sheet is done with before the next: to go from one to another is
   * what a phone has least time for.
   */
  lays(
    from: Target,
    l: readonly Part[],
    into: Into,
    halves: number,
    way = this.way(into.book),
  ): void {
    const { gl, unit } = this;
    const own = way === 'none' ? 'drawn' : way;
    for (const q of l) this.lay(own, from, q.x, q.y, q, into, 0);
    if (halves < 2 || way === 'none') return;
    // side by side the coarser ones are no wider than what they are of: so they lie where that did, on a sheet half as
    // high
    const row = this.sheet(from.w, from.h >> 1);
    onto(gl, row);
    const p = this.programs.row.use();
    shows(gl, unit.from, from.tex);
    for (const { x, y, w, h } of l) {
      let wide = 0;
      for (let k = 1; k < halves; k++) wide += w >> k;
      gl.viewport(x, y >> 1, wide, h >> 1);
      p.four('u_part', x / from.w, y / from.h, w / from.w, h / from.h);
      p.two('u_size', w, h);
      p.two('u_corner', x, y >> 1);
      this.whole();
    }
    for (const q of l)
      for (let k = 1, x = q.x; k < halves; x += q.w >> k++)
        this.lay(way, row, x, q.y >> 1, q, into, k);
  }

  /** What is there on a sheet goes to its place, as the copy `k` of a part. */
  private lay(way: Way, from: Target, x: number, y: number, q: Part, into: Into, k: number): void {
    const { gl, unit: units, programs } = this;
    const { tex, unit, book } = into;
    const [w, h] = [q.w >> k, q.h >> k];
    const { page } = q.to;
    const left = q.to.x >> k;
    const up = q.to.y >> k;
    if (way === 'taken') {
      if (book) {
        bindArray(gl, unit, tex);
        gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, k, left, up, page, x, y, w, h);
      } else {
        bind(gl, unit, tex);
        gl.copyTexSubImage2D(gl.TEXTURE_2D, k, left, up, x, y, w, h);
      }
      return;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    const at = gl.COLOR_ATTACHMENT0;
    if (book) gl.framebufferTextureLayer(gl.FRAMEBUFFER, at, tex, k, page);
    else gl.framebufferTexture2D(gl.FRAMEBUFFER, at, gl.TEXTURE_2D, tex, k);
    gl.viewport(left, up, w, h);
    const p = programs.half.use();
    shows(gl, units.from, from.tex);
    p.four('u_part', x / from.w, y / from.h, w / from.w, h / from.h);
    this.whole();
  }

  private whole(): void {
    const { gl } = this;
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---- what works

  /** Whether a picture and all its copies are there if they are laid that way. */
  private works(way: Way, book: boolean): boolean {
    const { gl, unit, programs } = this;
    const { size, halves, color } = TRIED;
    for (const what of [gl.SCISSOR_TEST, gl.DEPTH_TEST, gl.BLEND]) sets(gl, what, false);
    corners(gl, this.empty);
    const from = this.sheet(size, size);
    gl.bindFramebuffer(gl.FRAMEBUFFER, from.fbo);
    gl.clearBufferfv(
      gl.COLOR,
      0,
      color.map((v) => v / 255),
    );
    const seen = book ? unit.book : unit.from;
    const tex = book
      ? pages(gl, seen, size, 3, halves)
      : texture(gl, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
    if (!book) gl.texStorage2D(gl.TEXTURE_2D, halves, gl.RGBA8, size, size);
    const to = { x: 0, y: 0, page: 1 };
    this.lays(from, [{ x: 0, y: 0, w: size, h: size, to }], { tex, unit: seen, book }, halves, way);
    const out = colorTarget(gl, halves, 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out.fbo);
    gl.viewport(0, 0, halves, 1);
    (book ? programs.tryBook : programs.tryFlat).use();
    if (book) bindArray(gl, seen, tex);
    else bind(gl, seen, tex);
    this.whole();
    const read = new Uint8Array(halves * 4);
    gl.readPixels(0, 0, halves, 1, gl.RGBA, gl.UNSIGNED_BYTE, read);
    drop(gl, out);
    gl.deleteTexture(tex);
    return read.every((v, i) => Math.abs(v - color[i & 3]!) < 6);
  }
}

/** How often what is seen at a slant is read, at the most. */
const SLANT = 4;

/** A book of square pictures, each with its copies, that are read smoothly. */
export function pages(
  gl: WebGL2RenderingContext,
  unit: number,
  size: number,
  layers: number,
  halves: number,
): WebGLTexture {
  const tex = gl.createTexture();
  bindArray(gl, unit, tex);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, halves, gl.RGBA8, size, size, layers);
  const set = (what: number, to: number): void => {
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, what, to);
  };
  set(gl.TEXTURE_MIN_FILTER, halves > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  set(gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  set(gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  set(gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const slant = halves > 1 ? gl.getExtension('EXT_texture_filter_anisotropic') : null;
  if (slant) set(slant.TEXTURE_MAX_ANISOTROPY_EXT, SLANT);
  return tex;
}
