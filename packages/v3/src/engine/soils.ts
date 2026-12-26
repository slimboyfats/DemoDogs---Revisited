import { bind, shows, texture } from './gl';
import { COLUMNS, evenAt, inFull, inOne, isThin, LEVEL, type Soil } from './soil';

/** So many squares of a sort are there at a time: more than a picture works on, and than the chip may
 * still be busy with from the ones before. */
export const TABLES = 16;

/** The tables of one sort, and which of them was filled last. */
interface Ring {
  readonly tex: WebGLTexture[];
  readonly of: (Soil | null)[];
  last: number;
}
const ring = (): Ring => ({ tex: [], of: [], last: -1 });

/**
 * What whoever paints is told of squares of the ground, as the chip has it: a small table to each. A
 * phone that is handed something new for what it still reads waits for that, or makes a copy. So what a
 * picture works on goes there before any of it is drawn, and into the tables nobody has read for longest.
 * Nearly all squares of an arena are as level as a table themselves, and take three eighths of that then.
 */
export class Soils {
  private readonly level = ring();
  private readonly rough = ring();

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly unit: number,
  ) {}

  /** Have a square there, if it is not yet: whose table it lies in. */
  send(soil: Soil): WebGLTexture {
    const flat = isThin(soil) && evenAt(soil) > 0;
    const l = flat ? this.level : this.rough;
    const there = l.of.indexOf(soil);
    if (there >= 0) return l.tex[there]!;
    const { gl, unit } = this;
    const [w, h] = [COLUMNS, flat ? LEVEL : COLUMNS];
    const i = (l.last = (l.last + 1) % TABLES);
    const make = !l.tex[i];
    const tex = (l.tex[i] ??= texture(gl, gl.NEAREST));
    bind(gl, unit, tex);
    if (make) gl.texStorage2D(gl.TEXTURE_2D, 1, flat ? gl.R8UI : gl.RGBA8UI, w, h);
    const [as, bytes] = flat ? [gl.RED_INTEGER, inOne(soil)] : [gl.RGBA_INTEGER, inFull(soil)];
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, as, gl.UNSIGNED_BYTE, bytes);
    l.of[i] = soil;
    return tex;
  }

  /** Have a square looked up from now on. Gives back how high all of it is, or 0 where it is told of
   * each column by itself. */
  shows(soil: Soil): number {
    shows(this.gl, this.unit, this.send(soil));
    return isThin(soil) ? evenAt(soil) : 0;
  }
}
