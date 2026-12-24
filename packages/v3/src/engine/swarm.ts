import type { Shades } from './batch';
import { linear, MATERIALS, materialOf } from './materials';

/** Numbers to one: its middle and side, turn, tip and length, and its colour in one. */
const SIZE = 8;

/** How light or dark a cube may be beside what it is made of: no two next to each other are alike. */
export const TONES = [0.74, 0.88, 1, 1.12] as const;
/** Each material's colour in one number, a byte each, red lowest: the root of it as light. One for
 * each of its tones. */
const paints = ((): Uint32Array => {
  const t = new Uint32Array((MATERIALS + 1) * 4);
  for (let m = 1; m <= MATERIALS; m++)
    TONES.forEach((tone, k) => {
      const [r, g, b] = linear(materialOf(m).color).map((c) =>
        Math.round(Math.sqrt(Math.min(1, c * tone)) * 255),
      );
      t[m * 4 + k] = (r! | (g! << 8) | (b! << 16)) >>> 0;
    });
  return t;
})();
const glows = Float32Array.from({ length: MATERIALS + 1 }, (_, m) =>
  m ? (materialOf(m).glow ?? 0) : 0,
);

/**
 * No more than three sides of a cube are ever seen, and seven of its corners: the nearest one, three
 * next to it, and three that only one of the sides has. Those are the last of both its triangles, as
 * the chip takes what is the same all over a triangle from there. So a cube is seven corners to work
 * out and not eighteen.
 */
const SEEN = Uint8Array.of(0, 2, 4, 3, 0, 4, 0, 3, 5, 1, 0, 5, 0, 1, 6, 2, 0, 6);

/**
 * Loose cubes by the thousand, all drawn in one go: a list that is filled anew each frame, every
 * one a few numbers and nothing to look up. Solid ones, see-through ones, and the glow in the air
 * about what burns are three lists of the same make.
 */
export class Swarm {
  n = 0;
  private floats = new Float32Array(SIZE * 512);
  private bytes = new Uint32Array(this.floats.buffer);
  private order = new Uint32Array(0);
  private sorted = new Float32Array(0);
  private readonly heads = new Uint32Array(257);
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
      gl.bindVertexArray(vao);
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
    gl.bindVertexArray(null);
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
    const o = this.n++ * SIZE;
    if (o === this.floats.length) {
      const more = new Float32Array(o * 2);
      more.set(this.floats);
      this.floats = more;
      this.bytes = new Uint32Array(more.buffer);
    }
    const f = this.floats;
    f[o] = x;
    f[o + 1] = y;
    f[o + 2] = z;
    f[o + 3] = size;
    f[o + 4] = turn;
    f[o + 5] = tip;
    f[o + 6] = more;
    this.bytes[o + 7] =
      (paints[m * 4 + tone]! | (Math.max(0, Math.min(255, much * 255)) << 24)) >>> 0;
  }

  /** How much light a material gives off by itself. */
  static glow(m: number): number {
    return glows[m]!;
  }

  /** Put them in order, the furthest from a place first: into heaps by how far, as near is enough. */
  sort(x: number, y: number, z: number, near: number, far: number): void {
    const { n, floats: f, heads } = this;
    if (n < 2) return;
    if (this.order.length < n) this.order = new Uint32Array(n * 2);
    // the two lists change places each time, so either may be the smaller
    if (this.sorted.length < n * SIZE) this.sorted = new Float32Array(n * 2 * SIZE);
    heads.fill(0);
    const k = 255 / (far - near);
    for (let i = 0, o = 0; i < n; i++, o += SIZE) {
      const d = Math.hypot(f[o]! - x, f[o + 1]! - y, f[o + 2]! - z);
      const heap = 255 - Math.max(0, Math.min(255, Math.floor((d - near) * k)));
      this.order[i] = heap;
      heads[heap + 1]!++;
    }
    for (let i = 0; i < 256; i++) heads[i + 1]! += heads[i]!;
    for (let i = 0; i < n; i++) {
      const at = heads[this.order[i]!]!++ * SIZE;
      for (let j = 0, o = i * SIZE; j < SIZE; j++) this.sorted[at + j] = f[o + j]!;
    }
    const was = this.floats;
    this.floats = this.sorted;
    this.sorted = was;
    this.bytes = new Uint32Array(this.floats.buffer);
  }

  /** Tell of all their shadows. */
  shade(g: Shades): void {
    const f = this.floats;
    for (let i = 0, o = 0; i < this.n; i++, o += SIZE) {
      const half = f[o + 3]! * 0.7 + f[o + 6]! * 0.5;
      g.put(f[o]!, f[o + 1]!, f[o + 2]!, half, half, half);
    }
  }

  /** Hand the list to the graphics chip: `draw` may then be called for each pass. */
  send(): void {
    if (!this.n) return;
    const { gl } = this;
    this.turn = (this.turn + 1) % 3;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vaos[this.turn]!.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.floats, gl.DYNAMIC_DRAW, 0, this.n * SIZE);
  }

  /** Draw them all. */
  draw(): void {
    if (!this.n) return;
    const { gl } = this;
    gl.bindVertexArray(this.vaos[this.turn]!.vao);
    if (this.flat) gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.n);
    else gl.drawElementsInstanced(gl.TRIANGLES, SEEN.length, gl.UNSIGNED_BYTE, 0, this.n);
    gl.bindVertexArray(null);
  }
}
