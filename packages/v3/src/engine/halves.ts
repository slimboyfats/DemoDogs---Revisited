import {
  bind,
  bindArray,
  colorTarget,
  drop,
  type Program,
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
 * is. Each point of them is what all those it stands for come to, out of the picture itself: one go
 * does for all, where one after another each would have to wait for the one before. (Of four points
 * that touch the chip tells the middle by itself.) */
export const ROW_FS = `${HEAD}
uniform sampler2D u_from;
uniform vec4 u_part;
uniform vec2 u_size;
out vec4 o_color;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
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

/** Where copies belong: about a corner of a flat picture, or on a page of a book of them. */
export interface Into {
  readonly tex: WebGLTexture;
  /** The unit it is on. */
  readonly unit: number;
  readonly x: number;
  readonly y: number;
  readonly page: number | null;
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
      way = (['taken', 'drawn'] as const).find((w) => this.works(w, book)) ?? 'none';
      this.found.set(book, way);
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

  /** What is on the sheet of that size goes to its page, and the first `halves` copies of it with it,
   * the first of them as it is. */
  page(into: Into, size: number, halves: number, way = this.way(true)): void {
    const from = this.sheet(size, size);
    this.lay(way, from, 0, into, 0, size, size);
    if (halves > 1) this.coarser(way, from, into, size, size, halves);
  }

  /** What is on a sheet, `w` by `h` of it, goes to its place in a flat picture with all its copies. As
   * it is it is always drawn there: every chip draws into a picture, and some do not copy into one. */
  flat(from: Target, into: Into, w: number, h: number, halves: number): void {
    this.lay('drawn', from, 0, into, 0, w, h);
    const way = this.way(false);
    if (way !== 'none') this.coarser(way, from, into, w, h, halves);
  }

  /** The coarser copies of what is on a sheet, `w` by `h` of it, each to its place. */
  private coarser(way: Way, from: Target, into: Into, w: number, h: number, halves: number): void {
    const { gl, unit } = this;
    // side by side they are no wider than the picture itself
    const row = this.sheet(from.w, h >> 1);
    let wide = 0;
    for (let k = 1; k < halves; k++) wide += w >> k;
    gl.bindFramebuffer(gl.FRAMEBUFFER, row.fbo);
    gl.viewport(0, 0, wide, h >> 1);
    const p = this.programs.row.use();
    shows(gl, unit.from, from.tex);
    gl.uniform4f(p.u('u_part'), 0, 0, w / from.w, h / from.h);
    gl.uniform2f(p.u('u_size'), w, h);
    this.whole();
    let x = 0;
    for (let k = 1; k < halves; k++) {
      this.lay(way, row, x, into, k, w >> k, h >> k);
      x += w >> k;
    }
  }

  /** What is on a sheet so far to the right goes to its place, as the copy `k` of what is there. (The
   * sheet is the one that was drawn on last.) */
  private lay(
    way: Way,
    from: Target,
    left: number,
    into: Into,
    k: number,
    w: number,
    h: number,
  ): void {
    const { gl, unit: units, programs } = this;
    const { tex, unit, page } = into;
    const x = into.x >> k;
    const y = into.y >> k;
    if (way === 'taken') {
      if (page === null) {
        bind(gl, unit, tex);
        gl.copyTexSubImage2D(gl.TEXTURE_2D, k, x, y, left, 0, w, h);
      } else {
        bindArray(gl, unit, tex);
        gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, k, x, y, page, left, 0, w, h);
      }
      return;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    const at = gl.COLOR_ATTACHMENT0;
    if (page === null) gl.framebufferTexture2D(gl.FRAMEBUFFER, at, gl.TEXTURE_2D, tex, k);
    else gl.framebufferTextureLayer(gl.FRAMEBUFFER, at, tex, k, page);
    gl.viewport(x, y, w, h);
    const p = programs.half.use();
    shows(gl, units.from, from.tex);
    gl.uniform4f(p.u('u_part'), left / from.w, 0, w / from.w, h / from.h);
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
    for (const what of [gl.SCISSOR_TEST, gl.DEPTH_TEST, gl.BLEND]) gl.disable(what);
    gl.bindVertexArray(this.empty);
    const from = this.sheet(size, size);
    gl.bindFramebuffer(gl.FRAMEBUFFER, from.fbo);
    const [r, g, b] = color;
    gl.clearColor(r / 255, g / 255, b / 255, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const seen = book ? unit.book : unit.from;
    const tex = book
      ? pages(gl, seen, size, 3, halves)
      : texture(gl, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
    if (!book) gl.texStorage2D(gl.TEXTURE_2D, halves, gl.RGBA8, size, size);
    this.page({ tex, unit: seen, x: 0, y: 0, page: book ? 1 : null }, size, halves, way);
    const out = colorTarget(gl, halves, 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out.fbo);
    gl.viewport(0, 0, halves, 1);
    (book ? programs.tryBook : programs.tryFlat).use();
    if (book) bindArray(gl, seen, tex);
    else bind(gl, seen, tex);
    this.whole();
    const read = new Uint8Array(halves * 4);
    gl.readPixels(0, 0, halves, 1, gl.RGBA, gl.UNSIGNED_BYTE, read);
    gl.bindVertexArray(null);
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
