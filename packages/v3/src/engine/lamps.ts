/** The lamps of a big screen: so many across and up, and so many blocks to one. */
export const LAMPS = { wide: 132, high: 28, big: 3 } as const;
/** So many pictures there are at once. They share a sheet, with some dark between them, or one would
 * see something of the next from afar. */
export const SHOWS = 3;
const GAP = 4;
export const TALL = SHOWS * (LAMPS.high + GAP);

/** A big screen: the middle of its lower edge, which way its lamps go from left to right, and which
 * picture is on it. */
export interface Screen {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly a: number;
  readonly shows: number;
}

/** The big screens round an arena, as far as the game has to do with them: where they are, and what
 * is on them (fx/screens.ts). The renderer draws them (screens.ts). */
export class Lamps {
  /** Where there are any. */
  all: readonly Screen[] = [];
  /** All that is on them, a number to a lamp, the upper left one first. */
  readonly sheet = new Uint32Array(LAMPS.wide * TALL);
  /** Whether that is something new. */
  fresh = true;

  /** Which row of the sheet a picture begins at. */
  static row(k: number): number {
    return k * (LAMPS.high + GAP);
  }
}
