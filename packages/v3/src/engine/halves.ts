import { bind, bindArray, colorTarget, drop, type Program, type Target, texture } from './gl';
import { HEAD } from './shaders';

/** A part of a picture as it is, or as fine as what it is drawn into: `u_part` its corner and size. */
export const HALF_FS = `${HEAD}
uniform sampler2D u_from;
uniform vec4 u_part;
in vec2 v_uv;
out vec4 o_color;
void main() {
  o_color = textureLod(u_from, u_part.xy + v_uv * u_part.zw, 0.0);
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
 * straight from one copy of a picture into the next came out black. So each is worked out on a sheet
 * of its own, and how it gets from there to its place is tried out on the chip at hand, once.
 */
export class Halves {
  private readonly sheets = new Map<string, Target>();
  private readonly fbo: WebGLFramebuffer;
  private readonly empty: WebGLVertexArrayObject;
  private readonly found = new Map<boolean, Way>();

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly programs: Readonly<Record<'half' | 'tryFlat' | 'tryBook', Program>>,
    private readonly unit: { readonly from: number; readonly book: number },
  ) {
    this.fbo = gl.createFramebuffer();
    this.empty = gl.createVertexArray();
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

  /** The first `halves` copies of what is on a sheet of that size, the first of them as it is. */
  page(into: Into, size: number, halves: number, way = this.way(true)): void {
    let from = this.sheet(size, size);
    for (let h = 0; h < halves; h++) {
      const n = size >> h;
      if (h) from = this.halved(from.tex, [0, 0, 1, 1], n, n, this.sheet(n, n));
      this.lay(way, from, into, h, n, n);
    }
  }

  /** What is on a sheet, `w` by `h` of it, goes to its place in a flat picture as it is. That is always
   * drawn: every chip draws into a picture, and some do not copy into one. */
  first(from: Target, into: Into, w: number, h: number): void {
    this.lay('drawn', from, into, 0, w, h);
  }

  /** The coarser copies of a stretch of a flat picture, `w` by `h` of `all` points of it. */
  flat(into: Into, w: number, h: number, all: readonly [number, number], halves: number): void {
    const way = this.way(false);
    if (way === 'none') return;
    let tex = into.tex;
    let part: Part = [into.x / all[0], into.y / all[1], w / all[0], h / all[1]];
    for (let k = 1; k < halves; k++) {
      const [n, m] = [w >> k, h >> k];
      const to = this.halved(tex, part, n, m, this.sheet(all[0] >> k, m));
      this.lay(way, to, into, k, n, m);
      [tex, part] = [to.tex, [0, 0, n / to.w, 1]];
    }
  }

  private halved(tex: WebGLTexture, part: Part, w: number, h: number, to: Target): Target {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo);
    gl.viewport(0, 0, w, h);
    this.draw(tex, part);
    return to;
  }

  private draw(tex: WebGLTexture, part: Part): void {
    const { gl } = this;
    const p = this.programs.half.use();
    bind(gl, this.unit.from, tex);
    gl.uniform4fv(p.u('u_part'), part);
    this.whole();
  }

  /** What is on a sheet goes to its place, as the copy `k` of what is there. */
  private lay(way: Way, from: Target, into: Into, k: number, w: number, h: number): void {
    const { gl } = this;
    const { tex, unit, page } = into;
    const [x, y] = [into.x >> k, into.y >> k];
    if (way === 'taken') {
      gl.bindFramebuffer(gl.FRAMEBUFFER, from.fbo);
      if (page === null) {
        bind(gl, unit, tex);
        gl.copyTexSubImage2D(gl.TEXTURE_2D, k, x, y, 0, 0, w, h);
      } else {
        bindArray(gl, unit, tex);
        gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, k, x, y, page, 0, 0, w, h);
      }
      return;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    const at = gl.COLOR_ATTACHMENT0;
    if (page === null) gl.framebufferTexture2D(gl.FRAMEBUFFER, at, gl.TEXTURE_2D, tex, k);
    else gl.framebufferTextureLayer(gl.FRAMEBUFFER, at, tex, k, page);
    gl.viewport(x, y, w, h);
    this.draw(from.tex, [0, 0, w / from.w, h / from.h]);
  }

  private whole(): void {
    const { gl } = this;
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  // ---- what works

  /** Whether a picture and all its copies are there if they are laid that way. */
  private works(way: Way, book: boolean): boolean {
    const { gl, unit, programs } = this;
    const { size, halves, color } = TRIED;
    for (const what of [gl.SCISSOR_TEST, gl.DEPTH_TEST, gl.BLEND]) gl.disable(what);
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
    drop(gl, out);
    gl.deleteTexture(tex);
    return read.every((v, i) => Math.abs(v - color[i & 3]!) < 6);
  }
}

type Part = readonly [number, number, number, number];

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
