import type { Shades } from './batch';
import { corners } from './gl';
import { linear, M, MATERIALS, materialOf } from './materials';

/** Numbers to one: its middle and side, turn, tip and length, and its colour in one. */
const SIZE = 8;
/** Higher up than this none throws a shadow, nor one that shines more than this, of 255. */
const HIGH = 150;
const BURNS = 51;

/** How light or dark a cube may be beside what it is made of: no two next to each other are alike. */
export const TONES = [0.74, 0.88, 1, 1.12] as const;
/** Where the sun does not get to, the light is blue, and in that orange is brown: a pile of it was a rock.
 * So cubes of a side's orange give off so much light of their own, of 255. */
const OWN: ReadonlyMap<number, number> = new Map([
  [M.sideOrange, 41],
  [M.sideOrangeDark, 41],
  [M.sideOrangeLight, 30],
]);
/** Each material's colour in one number, a byte each, red lowest: the root of it as light, and in the
 * highest what it shines by itself. One for each of its tones. */
const paints = ((): Uint32Array => {
  const t = new Uint32Array((MATERIALS + 1) * 4);
  for (let m = 1; m <= MATERIALS; m++)
    TONES.forEach((tone, k) => {
      const [r, g, b] = linear(materialOf(m).color).map((c) =>
        Math.round(Math.sqrt(Math.min(1, c * tone)) * 255),
      );
      t[m * 4 + k] = (r! | (g! << 8) | (b! << 16) | ((OWN.get(m) ?? 0) << 24)) >>> 0;
    });
  return t;
})();
/** Red, green and blue of such a colour times `k`, and `more` on top. */
const mixed = (p: number, k: number, more: number): number => {
  const by = (c: number): number => Math.min(255, (c & 255) * k + more) | 0;
  return (by(p) | (by(p >>> 8) << 8) | (by(p >>> 16) << 16) | (p & 0xff000000)) >>> 0;
};
const glows = Float32Array.from({ length: MATERIALS + 1 }, (_, m) =>
  m ? (materialOf(m).glow ?? 0) : 0,
);

/**
 * No more than three sides of a cube are ever seen, and seven of its corners: the nearest one, three
 * next to it, and three that only one of the sides has. Those are the last of both its triangles, as
 * the chip takes what is the same all over a triangle from there. So a cube is seven corners to work
 * out and not eighteen.
 */
export const SEEN = Uint8Array.of(0, 2, 4, 3, 0, 4, 0, 3, 5, 1, 0, 5, 0, 1, 6, 2, 0, 6);

/** Some of them, as the chip gets them. */
export class List {
  n = 0;
  floats = new Float32Array(SIZE * 512);
  bytes = new Uint32Array(this.floats.buffer);

  /** None at first, and room for so many. */
  empties(room: number): this {
    this.n = 0;
    while (this.floats.length < room * SIZE) this.grow();
    return this;
  }

  grow(): void {
    const more = new Float32Array(this.floats.length * 2);
    more.set(this.floats);
    this.floats = more;
    this.bytes = new Uint32Array(more.buffer);
  }

  /** Those of another list lie behind the ones of this, which does not count them. */
  follows(l: List): void {
    const from = this.n * SIZE;
    const long = l.n * SIZE;
    while (this.floats.length < from + long) this.grow();
    const { bytes: to } = this;
    const { bytes: of } = l;
    for (let i = 0; i < long; i++) to[from + i] = of[i]!;
  }
}

/**
 * Loose cubes by the thousand, all drawn in one go: a list that is filled anew each frame, every
 * one a few numbers and nothing to look up. Solid ones, see-through ones, and the glow in the air
 * about what burns are three lists of the same make.
 */
export class Swarm {
  /** Those that throw a shadow, and those that throw none: nobody else has to look at the second
   * list when the shadows are drawn. */
  private readonly casts = new List();
  private readonly bare = new List();
  private readonly vaos: { vao: WebGLVertexArrayObject; buffer: WebGLBuffer }[] = [];
  private turn = 0;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    /** They are no cubes but flat, and always look this way. */
    private readonly flat = false,
  ) {
    const seen = flat ? null : gl.createBuffer();
    // three buffers, so that none is written to while the chip still draws from it
    for (let i = 0; i < 3; i++) {
      const vao = gl.createVertexArray();
      const buffer = gl.createBuffer();
      corners(gl, vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      for (let k = 0; k < 3; k++) {
        gl.enableVertexAttribArray(k);
        gl.vertexAttribDivisor(k, 1);
      }
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, SIZE * 4, 0);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, SIZE * 4, 16);
      gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, SIZE * 4, 28);
      if (seen) {
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, seen);
        if (!i) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, SEEN, gl.STATIC_DRAW);
      }
      this.vaos.push({ vao, buffer });
    }
  }

  /** One more: `m` its material, `much` its glow (0 to 2, over the material's own) or how thick
   * it is (0 to 1), halved here or not by who draws it; `tone` which of `TONES` it has; `more`: how
   * many blocks longer it is along the way it is turned and tipped. */
  add(
    x: number,
    y: number,
    z: number,
    size: number,
    turn: number,
    tip: number,
    m: number,
    much: number,
    tone = 2,
    more = 0,
  ): void {
    const shines = much >= 1 ? 255 : much > 0 ? (much * 255) | 0 : 0;
    const p = paints[m * 4 + tone]!;
    // one that is flat has no light of its own: that is how thick it is
    this.put(x, y, z, size, turn, tip, more, Swarm.lit(this.flat ? p & 0xffffff : p, shines));
  }

  /** The same for one whose colour is known already: as `paint` gives it, and how much it shines in
   * the highest byte. */
  put(
    x: number,
    y: number,
    z: number,
    size: number,
    turn: number,
    tip: number,
    more: number,
    paint: number,
  ): void {
    // what burns throws no shadow, nor does what is high up (CUBE_SUN_VS)
    const l = z > HIGH || paint >>> 24 > BURNS ? this.bare : this.casts;
    const o = l.n++ * SIZE;
    if (o === l.floats.length) l.grow();
    const f = l.floats;
    f[o] = x;
    f[o + 1] = y;
    f[o + 2] = z;
    f[o + 3] = size;
    f[o + 4] = turn;
    f[o + 5] = tip;
    f[o + 6] = more;
    l.bytes[o + 7] = paint;
  }

  /** All of a list of them but what has no size, each as `put` lays it down: eight numbers one after
   * another. That is for whoever has hundreds. A number with a fraction that is handed over by itself is
   * a thing of its own to a browser, and has to be cleared up: two planets made seven megabytes of those
   * a second. */
  takes(list: List): void {
    const { floats: from, bytes: raw } = list;
    const end = list.n * SIZE;
    for (let i = 0; i < end; i += SIZE) {
      if (!from[i + 3]) continue;
      const l = from[i + 2]! > HIGH || raw[i + 7]! >>> 24 > BURNS ? this.bare : this.casts;
      const o = l.n++ * SIZE;
      if (o === l.floats.length) l.grow();
      const to = l.bytes;
      to[o] = raw[i]!;
      to[o + 1] = raw[i + 1]!;
      to[o + 2] = raw[i + 2]!;
      to[o + 3] = raw[i + 3]!;
      to[o + 4] = raw[i + 4]!;
      to[o + 5] = raw[i + 5]!;
      to[o + 6] = raw[i + 6]!;
      to[o + 7] = raw[i + 7]!;
    }
  }

  /** How many there are. */
  get n(): number {
    return this.casts.n + this.bare.n;
  }

  /** Forget them all. */
  clear(): void {
    this.casts.n = this.bare.n = 0;
  }

  /** The root of a material's colour as light, a byte each, red lowest, as light or dark as that; in the
   * highest what a cube of it shines by itself. */
  static paint(m: number, tone: number): number {
    return paints[m * 4 + tone]!;
  }

  /** Such a colour that shines so much, of 255, or what it does by itself if that is more. */
  static lit(paint: number, shines: number): number {
    return shines > paint >>> 24 ? (paint & 0xffffff) | (shines << 24) : paint;
  }

  /** All of them, at `m * 4 + tone`, with so much of that light left (over 1: brighter). */
  static shades(left: number): Uint32Array {
    const k = Math.sqrt(left);
    return paints.map((p) => mixed(p, k, 0));
  }

  /** Such a colour gone over into white by so much, 0 to 1. */
  static whiter(paint: number, k: number): number {
    return mixed(paint, 1 - k, 255 * k);
  }

  /** How much light a material gives off by itself. */
  static glow(m: number): number {
    return glows[m]!;
  }

  /** Tell of all their shadows. */
  shade(g: Shades): void {
    const { n, floats: f } = this.casts;
    for (let o = 0; o < n * SIZE; o += SIZE)
      g.speck(f[o]!, f[o + 1]!, f[o + 2]!, f[o + 3]! * 0.7 + f[o + 6]! * 0.5);
  }

  /** Hand the list to the graphics chip: `draw` may then be called for each pass. All of it goes there in
   * one: where one asks for room first, a browser fills that with nothing and sends that as well. */
  send(): void {
    const { gl, casts, bare, n } = this;
    if (!n) return;
    const all = casts.n ? casts : bare;
    if (all === casts) casts.follows(bare);
    this.turn = (this.turn + 1) % 3;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vaos[this.turn]!.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, all.bytes, gl.DYNAMIC_DRAW, 0, n * SIZE);
  }

  /** Draw them all, or only those that throw a shadow. */
  draw(casts = false): void {
    const n = casts ? this.casts.n : this.n;
    if (!n) return;
    const { gl } = this;
    corners(gl, this.vaos[this.turn]!.vao);
    if (this.flat) gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
    else gl.drawElementsInstanced(gl.TRIANGLES, SEEN.length, gl.UNSIGNED_BYTE, 0, n);
  }
}
