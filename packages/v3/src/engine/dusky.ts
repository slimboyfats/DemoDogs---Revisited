import type { Area } from './area';
import type { Shades } from './batch';

/** Blocks a side of one of its squares. */
const CELL = 16;
const BITS = 4;

/**
 * Where on level ground the shadows of what moves fall, roughly: most of what there is in a picture
 * lies in none of them, and need not be asked.
 */
export class Dusky implements Shades {
  private cells = new Uint8Array(0);
  private cols = 0;
  private rows = 0;
  private x0 = 0;
  private y0 = 0;
  private sx = 0;
  private sy = 0;

  /** Begin with none, over a stretch, a shadow falling `slope` to both sides for each block of
   * height. */
  begin(area: Area, slope: Float32Array): void {
    this.x0 = area.x0;
    this.y0 = area.y0;
    this.cols = Math.ceil((area.x1 - area.x0) / CELL) || 1;
    this.rows = Math.ceil((area.y1 - area.y0) / CELL) || 1;
    const n = this.cols * this.rows;
    if (this.cells.length < n) this.cells = new Uint8Array(n);
    else this.cells.fill(0, 0, n);
    [this.sx, this.sy] = [slope[0]!, slope[1]!];
  }

  put(x: number, y: number, z: number, w: number, d: number, h: number): void {
    this.over(x, y, z, w, d, h, true);
  }

  speck(x: number, y: number, z: number, half: number): boolean {
    const { cells, cols, rows, sx, sy } = this;
    const wide = half * (1 + Math.abs(sx)) + 1;
    const deep = half * (1 + Math.abs(sy)) + 1;
    const u = x - z * sx - this.x0;
    const v = y - z * sy - this.y0;
    if (u < -wide || v < -deep || u > cols * CELL + wide || v > rows * CELL + deep) return false;
    const i0 = Math.max(0, u - wide) >> BITS;
    const i1 = Math.min(cols - 1, (u + wide) >> BITS);
    const j0 = Math.max(0, v - deep) >> BITS;
    const j1 = Math.min(rows - 1, (v + deep) >> BITS);
    for (let j = j0; j <= j1; j++)
      for (let k = i0 + j * cols, to = i1 + j * cols; k <= to; k++) cells[k] = 1;
    return true;
  }

  any(x: number, y: number, z: number, w: number, d: number, h: number): boolean {
    return this.over(x, y, z, w, d, h, false);
  }

  /** The same for a great many at once, that know by themselves where the shadow of one may be. */
  flecks(of: { dusky(x: number, y: number): boolean }): void {
    const { cells, cols, rows, x0, y0 } = this;
    const [i0, j0] = [Math.floor(x0 / CELL), Math.floor(y0 / CELL)];
    // their squares and these need not lie over each other: each goes into all it may touch
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        if (!of.dusky((i0 + i + 0.5) * CELL, (j0 + j + 0.5) * CELL)) continue;
        for (let b = Math.max(0, j - 1); b <= j && b < rows; b++)
          for (let a = Math.max(0, i - 1); a <= i && a < cols; a++) cells[a + b * cols] = 1;
      }
  }

  /** Mark the squares that the shadow of something falls on, or ask whether one of them is marked. */
  private over(
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    h: number,
    mark: boolean,
  ): boolean {
    const { cells, cols, rows, sx, sy } = this;
    const u = x - z * sx - this.x0;
    const v = y - z * sy - this.y0;
    const wide = w + h * Math.abs(sx) + 1;
    const deep = d + h * Math.abs(sy) + 1;
    const i0 = Math.max(0, Math.floor((u - wide) / CELL));
    const i1 = Math.min(cols - 1, Math.floor((u + wide) / CELL));
    const j0 = Math.max(0, Math.floor((v - deep) / CELL));
    const j1 = Math.min(rows - 1, Math.floor((v + deep) / CELL));
    for (let j = j0; j <= j1; j++)
      for (let k = i0 + j * cols; k <= i1 + j * cols; k++) {
        if (mark) cells[k] = 1;
        else if (cells[k]) return true;
      }
    return false;
  }
}
