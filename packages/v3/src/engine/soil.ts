import { PAD, SQUARE } from './painter';

/** So many columns has what is told of a square to a side: those round it are looked at as well. */
export const COLUMNS = SQUARE + PAD * 2;

/** How many things a thin one can be made of. */
const KINDS = 16;

/**
 * What the painter is told of a square of the ground and a rim of its neighbours' about it. In full
 * that is four bytes a column (`Still.soil`), and there are more than a thousand such squares about
 * whoever drives. So one on which nothing grows that is made of blocks, and that has few things on top,
 * as every square of an arena is, is kept in one byte a column.
 */
export type Soil = Uint8Array | Thin;
export interface Thin {
  /** What there is on top, and of each column which of those, times 16, and how light it is. */
  readonly kinds: Uint8Array;
  readonly columns: Uint8Array;
  /** How high each column is; where all are alike, only that. */
  readonly heights: Uint8Array;
  /** What the stalks of what grows there would be made of. */
  readonly stem: number;
}

/** The columns of a patch, as it lists them (world/ground.ts). */
interface Columns {
  readonly top: Uint8Array;
  readonly shade: Uint8Array;
  readonly tall: Uint8Array;
  readonly height: Uint8Array;
  readonly stem: number;
}

/** Only one number, if a list has nothing else in it. */
export const evened = (l: Uint8Array): Uint8Array => {
  const [first] = l;
  for (let k = 1; k < l.length; k++) if (l[k] !== first) return l.slice();
  return l.slice(0, 1);
};

/** Which of its kinds a material is, by its number. */
const which = new Int8Array(256);

/** In one byte a column, or null where that is not enough. */
export function thin({ top, shade, tall, height, stem }: Columns): Thin | null {
  which.fill(-1);
  const kinds: number[] = [];
  const columns = new Uint8Array(top.length);
  for (let k = 0; k < columns.length; k++) {
    const m = top[k]!;
    if (tall[k]) return null;
    if (which[m]! < 0) {
      if (kinds.length === KINDS) return null;
      which[m] = kinds.push(m) - 1;
    }
    columns[k] = (which[m]! << 4) | shade[k]!;
  }
  return { kinds: Uint8Array.from(kinds), columns, heights: evened(height), stem };
}

/** In full. */
export function full({ top, shade, tall, height, stem }: Columns): Uint8Array {
  const soil = new Uint8Array(top.length * 4);
  let most = 0;
  for (let k = 0, o = 0; k < top.length; k++, o += 4) {
    const high = Math.min(15, tall[k]!);
    if (high > most) most = high;
    soil[o] = top[k]!;
    soil[o + 1] = shade[k]! | (high << 4);
    soil[o + 2] = height[k]!;
  }
  soil[3] = most;
  soil[7] = stem;
  return soil;
}

/** What each byte of a thin one is in full, all four of its bytes at once. */
const each = new Uint8Array(256 * 4);
const four = new Uint32Array(each.buffer);
const spread = new Uint8Array(COLUMNS * COLUMNS * 4);
const wide = new Uint32Array(spread.buffer);

/** Any of them in full. What comes of a thin one lies there until the next one is asked for. */
export function inFull(soil: Soil): Uint8Array {
  if (soil instanceof Uint8Array) return soil;
  const { kinds, columns, heights, stem } = soil;
  const even = heights.length === 1;
  for (let i = 0, o = 0; i < kinds.length; i++)
    for (let s = 0; s < 16; s++, o += 4) {
      each[o] = kinds[i]!;
      each[o + 1] = s;
      each[o + 2] = even ? heights[0]! : 0;
    }
  for (let k = 0; k < columns.length; k++) wide[k] = four[columns[k]!]!;
  if (!even) for (let k = 0; k < columns.length; k++) spread[k * 4 + 2] = heights[k]!;
  spread[7] = stem;
  return spread;
}

/** What is on top of a column of the square itself, by its number there, row after row. */
export const topOf = ({ kinds, columns }: Thin, i: number): number =>
  kinds[columns[(i % SQUARE) + PAD + (Math.floor(i / SQUARE) + PAD) * COLUMNS]! >> 4]!;
