import { bind, shows, texture, type Program } from './gl';
import { COLUMNS, evenAt, inFull, inOne, isThin, LEVEL, type Soil } from './soil';

/** So many squares lie in one table, one below the other: more than a picture works on as a rule. */
export const ROOM = 16;
/** So many tables of a sort there are: more than the chip may still be busy with from the pictures before. */
export const TABLES = 5;

/** All that is told of squares of one sort. */
interface Sort {
  /** How many rows of a table a square takes, how many bytes a column, and which those are. */
  readonly rows: number;
  readonly bytes: number;
  readonly told: (soil: Soil) => Uint8Array;
  /** The tables, and which squares lie in each from the top down. */
  readonly tex: WebGLTexture[];
  readonly lie: Soil[][];
  /** Where each of them lies: so many tables after the first one, times `ROOM`, and so many below its top. */
  readonly at: Map<Soil, number>;
  /** Which of the tables was filled last, and what goes into one, put together here. */
  last: number;
  room: Uint8Array | null;
}
const sort = (rows: number, bytes: number, told: Sort['told']): Sort => ({
  rows,
  bytes,
  told,
  tex: [],
  lie: [],
  at: new Map(),
  last: -1,
  room: null,
});

const isLevel = (soil: Soil): boolean => isThin(soil) && evenAt(soil) > 0;

/**
 * What whoever paints is told of squares of the ground, as the chip has it. A phone that is handed something new for
 * what it still reads waits for that, or makes a copy. So all squares a picture works on go there at one go before any
 * of it is drawn, and into the table nobody has read for longest: there was a small one to each square once, sixteen in
 * all, and whoever drove flat out had nine of them written over in every picture that others were painted from yet.
 * Nearly all squares of an arena are as level as a table themselves, and take three eighths of the bytes then.
 */
export class Soils {
  private readonly level = sort(LEVEL, 1, inOne);
  private readonly rough = sort(COLUMNS, 4, inFull);
  /** What this picture works on, in that order. */
  private all: readonly Soil[] = [];

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly unit: number,
  ) {}

  /** Have all of its tables there before the first of them is needed: whoever digs the first hole of a round needs one
   * that is told of each column, and a phone makes room for it in the middle of a picture. */
  readies(): void {
    for (const s of [this.level, this.rough]) for (let k = 0; k < TABLES; k++) this.table(s, k);
  }

  /** Have all of these there, or as many as there is room for: the others come as it is their turn. */
  send(all: readonly Soil[]): void {
    this.all = all;
    this.fills(this.level, 0);
    this.fills(this.rough, 0);
  }

  /** Have a program that is at work look up a square from now on. It is told how high all of it is, or 0 where it is
   * told of each column by itself, and in which row of the table it begins. */
  tells(p: Program, soil: Soil): void {
    const s = isLevel(soil) ? this.level : this.rough;
    let at = s.at.get(soil);
    if (at === undefined) {
      let from = this.all.indexOf(soil);
      if (from < 0) {
        this.all = [soil];
        from = 0;
      }
      this.fills(s, from);
      at = s.at.get(soil)!;
    }
    shows(this.gl, this.unit, s.tex[Math.floor(at / ROOM)]!);
    p.two('u_high', isThin(soil) ? evenAt(soil) : 0, (at % ROOM) * s.rows);
  }

  /** One of the tables of a sort, at the unit they are looked up at. */
  private table(s: Sort, k: number): void {
    const { gl, unit } = this;
    const make = !s.tex[k];
    bind(gl, unit, (s.tex[k] ??= texture(gl, gl.NEAREST)));
    if (!make) return;
    gl.texStorage2D(gl.TEXTURE_2D, 1, s.bytes === 1 ? gl.R8UI : gl.RGBA8UI, COLUMNS, s.rows * ROOM);
  }

  /** Those of that sort that are there nowhere yet go into the next table, from one of them on. */
  private fills(s: Sort, from: number): void {
    const { all, gl } = this;
    const lacks = (soil: Soil): boolean =>
      (isLevel(soil) ? this.level : this.rough) === s && !s.at.has(soil);
    let i = from;
    while (i < all.length && !lacks(all[i]!)) i++;
    if (i === all.length) return;
    const k = (s.last = (s.last + 1) % TABLES);
    const lie = (s.lie[k] ??= []);
    for (const soil of lie) s.at.delete(soil);
    lie.length = 0;
    const each = COLUMNS * s.rows * s.bytes;
    const room = (s.room ??= new Uint8Array(each * ROOM));
    // (whoever lay in there and is still wanted is one of those now)
    for (i = from; i < all.length && lie.length < ROOM; i++) {
      const soil = all[i]!;
      if (!lacks(soil)) continue;
      s.at.set(soil, k * ROOM + lie.length);
      room.set(s.told(soil), each * lie.length);
      lie.push(soil);
    }
    this.table(s, k);
    const as = s.bytes === 1 ? gl.RED_INTEGER : gl.RGBA_INTEGER;
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      COLUMNS,
      s.rows * lie.length,
      as,
      gl.UNSIGNED_BYTE,
      room,
    );
  }
}
