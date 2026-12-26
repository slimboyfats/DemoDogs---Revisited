import { sq } from './exact';
import { corners, type Program, sets } from './gl';

/** What it is that lies on the ground: rubber off a tyre, the tread of a track, bare earth, ground that is
 * torn up; and with `grass` added to it, grass that was pressed down by that, or with `ice` ice that it
 * scratched. */
export const MARK = { rubber: 0, tread: 1, earth: 2, torn: 3, grass: 4, ice: 8 } as const;

/** Bytes to one stretch: its two ends in quarters of a block, then half its breadth in
 * sixteenths, how dark it is and what it is. */
const SIZE = 12;

/**
 * What tyres leave on the ground, for as long as the race lasts: short straight stretches one after
 * another, all of them drawn in one go right after the ground, cut to its blocks in their shader.
 * A place where two lie over each other is no darker than the darker of them. On ice they are white,
 * and there it is the lighter of them that is seen. When there is no more room the oldest go, and are
 * fainter by then.
 */
export class Marks {
  /** How many there are. */
  n = 0;
  private next = 0;
  private readonly data: ArrayBuffer;
  private readonly ends: Int16Array;
  private readonly looks: Uint8Array;
  /** Whether there is ice under any of them, and whether anything else is. */
  private icy = false;
  private plain = false;
  /** Which of them the chip has not been told of yet. */
  private from = Infinity;
  private to = -1;
  private on: { vao: WebGLVertexArrayObject; buffer: WebGLBuffer } | null = null;

  /** How many of them stay: as many as there is room for, or fewer. To be set while there are none. */
  lasts: number;

  constructor(readonly most = 8192) {
    this.lasts = most;
    this.data = new ArrayBuffer(most * SIZE);
    this.ends = new Int16Array(this.data);
    this.looks = new Uint8Array(this.data);
  }

  /** One more stretch, `wide` blocks either side and `dark` from 0 to 1. Gives back which it is. */
  lay(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    wide: number,
    dark: number,
    what: number = MARK.rubber,
  ): number {
    const i = this.next;
    this.next = (i + 1) % this.lasts;
    this.n = Math.max(this.n, i + 1);
    const e = i * (SIZE / 2);
    this.ends[e] = Math.round(x0 * 4);
    this.ends[e + 1] = Math.round(y0 * 4);
    const l = i * SIZE + 8;
    this.looks[l] = Math.min(255, Math.round(wide * 16));
    this.looks[l + 1] = Math.round(Math.max(0, Math.min(1, dark)) * 255);
    this.looks[l + 2] = what;
    if (what < MARK.ice) this.plain = true;
    else this.icy = true;
    this.drag(i, x1, y1);
    return i;
  }

  /** Have a stretch end somewhere else: it goes on under the wheel that leaves it. */
  drag(i: number, x: number, y: number): void {
    const e = i * (SIZE / 2) + 2;
    this.ends[e] = Math.round(x * 4);
    this.ends[e + 1] = Math.round(y * 4);
    this.changed(i);
  }

  /** The ground is gone there: so is what lay on it. */
  rub(x: number, y: number, r: number): void {
    const { ends, looks } = this;
    for (let i = 0; i < this.n; i++) {
      const l = i * SIZE + 8;
      if (!looks[l]) continue;
      const e = i * (SIZE / 2);
      const ax = ends[e]! / 4 - x;
      const ay = ends[e + 1]! / 4 - y;
      const bx = ends[e + 2]! / 4 - x - ax;
      const by = ends[e + 3]! / 4 - y - ay;
      const long = Math.hypot(bx, by) || 0.01;
      // how far along it the hole's middle is, how far beside it, and so where it runs into it
      const mid = -(ax * bx + ay * by) / long;
      const beside2 = ax * ax + ay * ay - mid * mid;
      if (beside2 > sq(r + looks[l]! / 16)) continue;
      const half = Math.sqrt(Math.max(0, r * r - beside2));
      if (mid + half < 0 || mid - half > long) continue;
      // what sticks out of it stays, the longer end of it if there are two
      const [head, tail] = [mid - half, long - mid - half];
      const k = (head > tail ? head : long - tail) / long;
      if (Math.max(head, tail) < 3) looks[l] = 0;
      else this.cut(head > tail ? e + 2 : e, ax + x + bx * k, ay + y + by * k);
      this.changed(i);
    }
  }

  private cut(e: number, x: number, y: number): void {
    this.ends[e] = Math.round(x * 4);
    this.ends[e + 1] = Math.round(y * 4);
  }

  /** Where a stretch begins and ends, and half its breadth: 0 once it is gone. */
  at(i: number): readonly [number, number, number, number, number] {
    const e = this.ends.subarray(i * (SIZE / 2), i * (SIZE / 2) + 4);
    return [e[0]! / 4, e[1]! / 4, e[2]! / 4, e[3]! / 4, this.looks[i * SIZE + 8]! / 16];
  }

  /** Which of them is laid next, and how many stay: how old each is comes from that. */
  get age(): readonly [number, number] {
    return [this.next, this.lasts];
  }

  clear(): void {
    this.n = this.next = 0;
    this.icy = this.plain = false;
    this.from = Infinity;
    this.to = -1;
  }

  private changed(i: number): void {
    this.from = Math.min(this.from, i);
    this.to = Math.max(this.to, i);
  }

  /** Their place on the graphics chip. */
  private put(gl: WebGL2RenderingContext): { vao: WebGLVertexArrayObject; buffer: WebGLBuffer } {
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    corners(gl, vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.most * SIZE, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 2; k++) {
      gl.enableVertexAttribArray(k);
      gl.vertexAttribDivisor(k, 1);
    }
    gl.vertexAttribPointer(0, 4, gl.SHORT, false, SIZE, 0);
    gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, false, SIZE, 8);
    return { vao, buffer };
  }

  /** Hand those that changed to the chip. */
  send(gl: WebGL2RenderingContext): void {
    if (!this.n) return;
    const { buffer } = (this.on ??= this.put(gl));
    if (this.to < 0) return;
    const at = this.from * SIZE;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, at, this.looks, at, (this.to + 1) * SIZE - at);
    this.from = Infinity;
    this.to = -1;
  }

  /** Lay them over what has been drawn, with their own program at work, that is told which of them are
   * meant; no depth is written meanwhile, and what they are laid over with stays on. */
  draw(gl: WebGL2RenderingContext, p: Program): void {
    const { on } = this;
    if (!this.n || !on) return;
    sets(gl, gl.BLEND, true);
    gl.colorMask(true, true, true, false);
    corners(gl, on.vao);
    for (const icy of [false, true]) {
      if (!(icy ? this.icy : this.plain)) continue;
      // the darker of what lies there and what is laid over it, or on ice the lighter
      gl.blendEquation(icy ? gl.MAX : gl.MIN);
      p.one('u_icy', Number(icy));
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.n);
    }
    gl.colorMask(true, true, true, true);
    gl.blendEquation(gl.FUNC_ADD);
  }
}
