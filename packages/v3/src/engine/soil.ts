import { PAD, SQUARE } from './painter';

/** So many columns has what is told of a square to a side: those round it are looked at as well. */
export const COLUMNS = SQUARE + PAD * 2;

/**
 * What the painter is told of a square of the ground and a rim of its neighbours' about it. In full
 * that is four bytes a column (`Still.soil`), and there are thousands of such squares in an arena. So
 * one on which nothing grows that is made of blocks, as every square of an arena is, is told thinly,
 * in about a seventh of that: how light each column is, in half a byte, and what is on top and how
 * high that is row by row, in runs of columns that are alike. Several squares are painted in every
 * picture, so to have one in full again takes a few millionths of a second, and none is kept that way.
 * One tells the two apart by how long they are.
 */
export type Soil = Uint8Array;
const FULL = COLUMNS * COLUMNS * 4;
export const isThin = (soil: Soil): boolean => soil.length < FULL;

/** What a thin one begins with: what the stalks of what grows there would be made of; how high each
 * column is, or 0 if they are not all alike, as that is told at the end then; and where, in two bytes.
 * After that comes the light, two columns to a byte, and then what is on top. */
const STEM = 0;
const HIGH = 1;
const HILLS = 2;
const LIGHT = 4;
const TOPS = LIGHT + (COLUMNS * COLUMNS) / 2;

/** The columns of a patch, as it lists them (world/ground.ts). */
interface Columns {
  readonly top: Uint8Array;
  readonly shade: Uint8Array;
  readonly tall: Uint8Array;
  readonly height: Uint8Array;
  readonly stem: number;
}

/** Whether a list has only one number in it. */
function alike(l: Uint8Array): boolean {
  const [first] = l;
  for (let k = 1; k < l.length; k++) if (l[k] !== first) return false;
  return true;
}

/** Only one number, if a list has nothing else in it. */
export const evened = (l: Uint8Array): Uint8Array => l.slice(0, alike(l) ? 1 : undefined);

/** Where a thin one is put together: more than it may ever take. */
const room = new Uint8Array(TOPS + (COLUMNS + COLUMNS * COLUMNS) * 2 * 2);

/**
 * Tell one number a column there from a place on, and say where that ends. First where each row
 * begins, counted from that place, in two bytes, and then the rows: for each run of columns that are
 * alike what they are and which column comes after the last of them. A row that is as the one before
 * is not told again.
 */
function tells(list: Uint8Array, from: number): number {
  let at = from + COLUMNS * 2;
  let before = at;
  for (let j = 0, k = 0; j < COLUMNS; j++) {
    const row = at;
    for (let i = 1; i <= COLUMNS; i++, k++) {
      if (i > 1 && list[k] === list[k - 1]) room[at - 1] = i;
      else {
        room[at++] = list[k]!;
        room[at++] = i;
      }
    }
    let same = j > 0;
    for (let i = row; same && i < at; i++) same = room[i] === room[before + i - row];
    if (same) at = row;
    else before = row;
    room[from + j * 2] = before - from;
    room[from + j * 2 + 1] = (before - from) >> 8;
  }
  return at;
}

/** Where a row begins of what was told there. */
const rowAt = (soil: Soil, from: number, j: number): number =>
  from + soil[from + j * 2]! + (soil[from + j * 2 + 1]! << 8);

/** Thinly, or null where that cannot be done. */
export function thin({ top, shade, tall, height, stem }: Columns): Soil | null {
  for (let k = 0, o = LIGHT; o < TOPS; k += 2) {
    if (tall[k] || tall[k + 1]) return null;
    room[o++] = shade[k]! | (shade[k + 1]! << 4);
  }
  const high = alike(height) ? height[0]! : 0;
  const hills = tells(top, TOPS);
  const end = high ? hills : tells(height, hills);
  room[STEM] = stem;
  room[HIGH] = high;
  room[HILLS] = hills;
  room[HILLS + 1] = hills >> 8;
  return end < FULL ? room.slice(0, end) : null;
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

/** How high all of a thin one is, its neighbours' rim and all, or 0 if that is not alike. */
export const evenAt = (soil: Soil): number => soil[HIGH]!;

const all = new Uint8Array(FULL);
/** All four bytes of a column at once, the first of them being the least. */
const wide = new Uint32Array(all.buffer);

/** How many bytes go to the chip of one that is level: a row for each row of its columns, and after those half
 * as many for how light they are. */
export const LEVEL = COLUMNS * 1.5;
const flat = new Uint8Array(COLUMNS * LEVEL);
/** So few columns that are alike are written one by one. */
const FEW = 12;

/** All there is to know of one that is level, a byte to a column: what is on top of each of them. How light they
 * are comes after that as it is told here, two of them to a byte: the painter (`SOIL`) knows of that. It lies
 * there until the next one is asked for. */
export function inOne(soil: Soil): Uint8Array {
  let before = -1;
  for (let j = 0, k = 0; j < COLUMNS; j++, k += COLUMNS) {
    let at = rowAt(soil, TOPS, j);
    // most rows are as the one before
    if (at === before) {
      flat.copyWithin(k, k - COLUMNS, k);
      continue;
    }
    before = at;
    for (let i = 0; i < COLUMNS; at += 2) {
      const own = soil[at]!;
      const end = soil[at + 1]!;
      if (end - i > FEW) {
        flat.fill(own, k + i, k + end);
        i = end;
      } else while (i < end) flat[k + i++] = own;
    }
  }
  flat.set(soil.subarray(LIGHT, TOPS), COLUMNS * COLUMNS);
  return flat;
}

/** What the stalks of what grows there are made of. */
export const stemOf = (soil: Soil): number => soil[isThin(soil) ? STEM : 7]!;

/** How high the highest of that is. */
export const grownTo = (soil: Soil): number => (isThin(soil) ? 0 : soil[3]!);

/** Any of them in full. What comes of a thin one lies there until the next one is asked for. */
export function inFull(soil: Soil): Uint8Array {
  if (!isThin(soil)) return soil;
  const high = soil[HIGH]! << 16;
  let light = LIGHT;
  for (let j = 0, k = 0; j < COLUMNS; j++) {
    const row = k;
    for (let at = rowAt(soil, TOPS, j); k < row + COLUMNS; at += 2) {
      const own = soil[at]! | high;
      const end = row + soil[at + 1]!;
      // the second of two that share a byte
      if (k & 1) wide[k++] = own | ((soil[light++]! & 0xf0) << 4);
      for (; k + 1 < end; k += 2) {
        const two = soil[light++]!;
        wide[k] = own | ((two & 0x0f) << 8);
        wide[k + 1] = own | ((two & 0xf0) << 4);
      }
      // and the first
      if (k < end) wide[k++] = own | ((soil[light]! & 0x0f) << 8);
    }
  }
  if (!high) rises(soil, soil[HILLS]! | (soil[HILLS + 1]! << 8));
  all[7] = soil[STEM]!;
  return all;
}

/** How high each column of that is, where they are not all alike. */
function rises(soil: Soil, hills: number): void {
  for (let j = 0, k = 0; j < COLUMNS; j++) {
    const row = k;
    for (let at = rowAt(soil, hills, j); k < row + COLUMNS; at += 2) {
      const own = soil[at]! << 16;
      for (const end = row + soil[at + 1]!; k < end; k++) wide[k]! |= own;
    }
  }
}

/** So near to a quarter of a square what there is still counts as in it: its picture is a little blurred. */
const NEAR = 3;

/** In which quarters of a square a column has any of those materials on top, a bit each: the one with the
 * least of both numbers first, then the next that way along a row. All of them, if it is not a thin one. */
export function quarters(soil: Soil, among: Uint8Array): number {
  if (!isThin(soil)) return 15;
  const half = PAD + SQUARE / 2;
  let any = 0;
  let row = 0;
  let last = -1;
  for (let j = PAD - NEAR; j < PAD + SQUARE + NEAR && any !== 15; j++) {
    let at = rowAt(soil, TOPS, j);
    // (one that is as the one before is told of once)
    if (at !== last) {
      last = at;
      row = 0;
      for (let from = 0; from < PAD + SQUARE + NEAR; from = soil[at + 1]!, at += 2) {
        if (!among[soil[at]!]) continue;
        const to = soil[at + 1]!;
        if (from < half + NEAR && to > PAD - NEAR) row |= 1;
        if (to > half - NEAR) row |= 2;
      }
    }
    if (j < half + NEAR) any |= row;
    if (j >= half - NEAR) any |= row << 2;
  }
  return any;
}

/** What is on top of a column of the square itself, of a thin one, by its number there, row after
 * row. */
export function topOf(soil: Soil, i: number): number {
  const x = (i % SQUARE) + PAD;
  let at = rowAt(soil, TOPS, Math.floor(i / SQUARE) + PAD);
  while (soil[at + 1]! <= x) at += 2;
  return soil[at]!;
}
