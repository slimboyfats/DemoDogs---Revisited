import { bind, texture } from './gl';

/** The map of it: so many points to a side, and so many blocks to a point. Then it begins again:
 * what is told of a place holds for every other one that is so far from it. */
const SIDE = 256;
const FINE = 4;
export const TRODDEN = SIDE * FINE;
/** Seconds until grass that was pressed flat stands again. */
const LASTS = 5.5;
/** A frame sees to one of so many bands of it. */
const BANDS = 4;
/** It gets up by so many of 255 at a time: nobody sees less than that, and it is a lot to go over. */
const STEP = 6;
const ROWS = SIDE / BANDS;

/**
 * Where grass is pressed down just now, about where one looks: by wheels, feet and blasts. It gets up
 * again by itself, a band of the map at a time, and only such a band goes to the chip in a frame.
 */
export class Trodden {
  private readonly flat = new Uint8Array(SIDE * SIDE);
  /** The same four at a time, to find what is pressed among all that is not. */
  private readonly quick = new Uint32Array(this.flat.buffer);
  /** When each band was last seen to, whether anything in it is pressed, and whether the chip knows
   * of that. */
  private readonly seen = new Float64Array(BANDS);
  private readonly any = new Uint8Array(BANDS);
  private readonly told = new Uint8Array(BANDS).fill(1);
  private band = 0;
  private tex: WebGLTexture | null = null;

  /** How flat it is at a place, 0 to 1. */
  at(x: number, y: number): number {
    return this.flat[this.index(Math.round(x / FINE - 0.5), Math.round(y / FINE - 0.5))]! / 255;
  }

  /** Press it down `r` blocks about a place, so much of the way, and less for `soft` blocks more. */
  press(x: number, y: number, r: number, soft: number, much = 1): void {
    const { flat } = this;
    const u = x / FINE - 0.5;
    const v = y / FINE - 0.5;
    const far = (r + soft) / FINE;
    const flattest = Math.round(much * 255);
    for (let b = Math.ceil(v - far); b <= v + far; b++) {
      const up = (b - v) * (b - v);
      for (let a = Math.ceil(u - far); a <= u + far; a++) {
        const i = this.index(a, b);
        // most of it lies as flat as that already: wheels go over a place many times
        if (flat[i]! >= flattest) continue;
        const off = (a - u) * (a - u) + up;
        if (off >= far * far) continue;
        const out = Math.sqrt(off) * FINE - r;
        const k = out <= 0 ? flattest : Math.round(much * (1 - out / soft) * 255);
        if (k <= flat[i]!) continue;
        flat[i] = k;
        this.any[(i / (SIDE * ROWS)) | 0] = 1;
      }
    }
  }

  private index(a: number, b: number): number {
    return (b & (SIDE - 1)) * SIDE + (a & (SIDE - 1));
  }

  clear(): void {
    this.flat.fill(0);
    this.told.fill(this.tex ? 0 : 1);
    this.any.fill(0);
  }

  /** Have the grass get up for as long as has passed since, and the chip know of it, on `unit`. What
   * is not seen to in this frame is in one of the next; `all`: everything is. */
  send(gl: WebGL2RenderingContext, unit: number, now: number, all: boolean): void {
    if (!this.tex) {
      this.tex = texture(gl, gl.LINEAR, gl.LINEAR, gl.REPEAT);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, SIDE, SIDE);
      this.told.fill(0);
    }
    bind(gl, unit, this.tex);
    for (let n = 0; n < (all ? BANDS : 1); n++) {
      const band = (this.band = (this.band + 1) % BANDS);
      const up = Math.floor(((now - this.seen[band]!) * 255) / LASTS);
      const rises = all ? up > 0 : up >= STEP;
      if (this.any[band] && rises) this.rise(band, up);
      // what is less than a step is left for the next time
      if (up < 0 || !this.any[band]) this.seen[band] = now;
      else if (rises) this.seen[band]! += (up * LASTS) / 255;
      if (this.told[band] && !this.any[band]) continue;
      this.told[band] = this.any[band] ? 0 : 1;
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      const at = band * ROWS;
      const { flat } = this;
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        ...([0, 0, at, SIDE, ROWS] as const),
        ...([gl.RED, gl.UNSIGNED_BYTE, flat, at * SIDE] as const),
      );
    }
  }

  private rise(band: number, up: number): void {
    const { flat, quick } = this;
    const each = (ROWS * SIDE) / 4;
    let any = 0;
    for (let q = band * each; q < (band + 1) * each; q++) {
      if (!quick[q]) continue;
      for (let i = q * 4; i < q * 4 + 4; i++) {
        const left = flat[i]! - up;
        flat[i] = left > 0 ? left : 0;
        if (left > 0) any = 1;
      }
    }
    this.any[band] = any;
  }
}
