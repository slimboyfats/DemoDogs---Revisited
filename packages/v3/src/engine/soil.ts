import { PAD, SQUARE } from './painter';
import { spreads, squeezed } from './squeeze';

/** So many columns has what is told of a square to a side: those round it are looked at as well. */
export const COLUMNS = SQUARE + PAD * 2;

/** How many things a thin one can be made of. */
const KINDS = 16;

/**
 * What the painter is told of a square of the ground and a rim of its neighbours' about it. In full
 * that is four bytes a column (`Still.soil`), and there are thousands of such squares in an arena. So
 * one on which nothing grows that is made of blocks, and that has few things on top, as every square of
 * an arena is, is told thinly: in one byte a column, and those squeezed to less than half of that
 * (engine/squeeze.ts). One tells the two apart by how long they are.
 */
export type Soil = Uint8Array;
const FULL = COLUMNS * COLUMNS * 4;
export const isThin = (soil: Soil): boolean => soil.length < FULL;

/** What a thin one begins with: what the stalks of what grows there would be made of; how high each
 * column is, or 0 if they are not all alike, as that is told at the end then; and how many things there
 * are on top, and which. */
const STEM = 0;
const HIGH = 1;
const MANY = 2;
const WHICH = 3;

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

const told = new Uint8Array(COLUMNS * COLUMNS);

/** Thinly, or null where that cannot be done. */
export function thin({ top, shade, tall, height, stem }: Columns): Soil | null {
  which.fill(-1);
  const kinds: number[] = [];
  for (let k = 0; k < told.length; k++) {
    const m = top[k]!;
    if (tall[k]) return null;
    if (which[m]! < 0) {
      if (kinds.length === KINDS) return null;
      which[m] = kinds.push(m) - 1;
    }
    // which of those it is, times 16, and how light
    told[k] = (which[m]! << 4) | shade[k]!;
  }
  const high = evened(height).length === 1 ? height[0]! : 0;
  return squeezed([stem, high, kinds.length, ...kinds], told, ...(high ? [] : [height]));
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

/** So many thin ones, those last asked for, are kept spread out: most are painted again and again, finer
 * each time, as somebody comes nearer. */
const LAST = 384;
interface Spread {
  readonly columns: Uint8Array;
  /** Where in it those end. */
  end: number;
}
const last = new Map<Soil, Spread>();

function spreadOut(soil: Soil): Spread {
  const was = last.get(soil);
  if (was) return was;
  let own: Spread = { columns: told, end: 0 };
  if (last.size < LAST) own = { columns: new Uint8Array(COLUMNS * COLUMNS), end: 0 };
  else
    for (const [oldest, its] of last) {
      // it has the room of the one that is longest there
      own = its;
      last.delete(oldest);
      break;
    }
  own.end = spreads(soil, WHICH + soil[MANY]!, own.columns);
  last.set(soil, own);
  return own;
}

/** How high all of a thin one is, its neighbours' rim and all, or 0 if that is not alike. */
export const evenAt = (soil: Soil): number => soil[HIGH]!;

/** What each byte of those is in full, all four of its bytes at once. */
const each = new Uint8Array(256 * 4);
const four = new Uint32Array(each.buffer);
const all = new Uint8Array(FULL);
const wide = new Uint32Array(all.buffer);
const heights = new Uint8Array(COLUMNS * COLUMNS);

/** Any of them in full. What comes of a thin one lies there until the next one is asked for. */
export function inFull(soil: Soil): Uint8Array {
  if (!isThin(soil)) return soil;
  const { columns, end } = spreadOut(soil);
  const high = soil[HIGH]!;
  for (let i = 0, o = 0; i < soil[MANY]!; i++)
    for (let s = 0; s < 16; s++, o += 4) {
      each[o] = soil[WHICH + i]!;
      each[o + 1] = s;
      each[o + 2] = high;
    }
  for (let k = 0; k < columns.length; k++) wide[k] = four[columns[k]!]!;
  if (!high) {
    spreads(soil, end, heights);
    for (let k = 0; k < heights.length; k++) all[k * 4 + 2] = heights[k]!;
  }
  all[7] = soil[STEM]!;
  return all;
}

/** What is on top of a column of the square itself, of a thin one, by its number there, row after
 * row. */
export function topOf(soil: Soil, i: number): number {
  const { columns } = spreadOut(soil);
  const k = (i % SQUARE) + PAD + (Math.floor(i / SQUARE) + PAD) * COLUMNS;
  return soil[WHICH + (columns[k]! >> 4)]!;
}
