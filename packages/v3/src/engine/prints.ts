import { BENCHES, HOLDS, SHIRTS } from './cheers';
import { M, materialTable } from './materials';
import { DIRS, FINER, wayOf, type Mesh } from './mesher';

/**
 * What is only ever seen from afar is printed. A point of the picture takes in four blocks of a grandstand,
 * and ten of the crowd on it, and each of them had to be looked up by itself, two or three times: what it is
 * made of, what colour that has, whether it glows. That was most of what all that is far off cost a phone. So
 * all of it is worked out by whoever makes the mesh, once: a face is a point of a picture, in its own colour
 * and with how much light gets to it beside that, and a chip has two of them at one look, as much of each as
 * is wanted, as the pictures of a page of those run over into each other from left to right.
 *
 * What there is more than one way to see is printed once for each, one below the other: a crowd in the
 * colours of whoever it holds with (`WEARS`), and what glows a second time as nothing but its glow.
 */

/** So many faces lie in a line. No row of a rectangle goes on from one line to the next, as a chip would not
 * find the two that lie side by side there; and a page's rows are so many whole lines. */
export const LINE = 512;

/** What somebody has on, and what they sit on: along the sides, one after another, and behind the one home
 * and the other. */
export const WEARS: readonly (readonly [shirt: number, bench: number])[] = [
  ...[...new Set<number>(SHIRTS)].map((s) => [s, BENCHES[0]] as const),
  ...HOLDS.map((s, i) => [s, BENCHES[i + 1]!] as const),
];
/** The first of those behind a home. */
export const HOMES = WEARS.length - HOLDS.length;
/** Which of them the first few numbers of a crowd have on along the sides, and then the next. */
const FIRST = SHIRTS.map((s) => WEARS.findIndex(([shirt]) => shirt === s));

/** What the fourth number of a rectangle says of its print, over whose it is in a crowd (engine/joined.ts):
 * how far one row of its faces is from the next, whether it is there again as its glow, whether it is there
 * for each of `WEARS`, and which of those it is along the sides; and on which of its four sides what it is a part
 * of goes on (`goesOn`), as there is no edge there to be smoothed (engine/edges.ts). */
export const PRINT = {
  whose: 255,
  row: 8,
  glows: 1 << 18,
  worn: 1 << 19,
  wears: 20,
  on: 24,
} as const;

/** How much light gets to a face, 0 to 1: how much of the sky it sees, 0 to 15, and what stands close about it, two
 * bits for each of its corners. */
const light = (sky: number, corners: number): number => {
  const dark = [0, 2, 4, 6].reduce((n, by) => n + ((corners >> by) & 3), 0);
  return (sky / 15) * (1 - (0.55 / 12) * dark);
};
/** Something stands close about all four corners of a block: what a crowd sits on lies in its shade. By how much
 * light gets there a shader knows it (`SHADED`), and lets it keep its colour however far off it is. */
export const SHADY = 0b01010101;
export const SHADED = light(15, SHADY);

/** Each colour as a point of a picture, for a material and how light or dark a block of it is; and that light, by
 * the sky and the corners. */
let inks: Uint32Array | null = null;
let lights: Uint32Array | null = null;
/** How much each material glows, as `materialTable` has it. */
let glows: Uint8Array | null = null;
/** Three rows of that table come before the colours by how light they are. */
const TONES = 3;

function readies(): void {
  const t = materialTable();
  inks = new Uint32Array(256 * 16);
  lights = new Uint32Array(1 << 12);
  glows = new Uint8Array(256);
  for (let m = 0; m < 256; m++) {
    glows[m] = t[m * 4 + 3]!;
    for (let tone = 0; tone < 16; tone++) {
      const o = ((TONES + tone) * 256 + m) * 4;
      inks[(m << 4) | tone] = t[o]! | (t[o + 1]! << 8) | (t[o + 2]! << 16);
    }
  }
  for (let i = 0; i < lights.length; i++)
    lights[i] = Math.round(light(i >> 8, i & 255) * 255) << 24;
}

/** A rectangle's faces: where they begin, how many go each way and how far one row is from the next; how far it is
 * in the print, how often they are printed, on which sides they go on, and where they are printed. */
interface Lies {
  readonly from: number;
  readonly w: number;
  readonly h: number;
  readonly was: number;
  readonly row: number;
  readonly often: number;
  readonly on: number;
  at: number;
}

/** The same mesh with its faces printed. Those of a few of its rectangles may be the same ones. */
export function printed(mesh: Mesh): Mesh {
  if (mesh.printed) return mesh;
  if (!inks) readies();
  const { faces } = mesh;
  const quads = cut(mesh.quads);
  const lies = new Map<number, Lies>();
  for (let i = 0; i < quads.length; i += 4) {
    const shape = quads[i + 1]!;
    const from = quads[i + 2]!;
    const own = quads[i + 3]! & PRINT.whose;
    let l = lies.get(from);
    if (!l) {
      const by = shape & FINER ? 2 : 1;
      const w = (shape & 1023) * by;
      const h = ((shape >> 10) & 1023) * by;
      const was = (quads[i + 3]! >>> 8) * by || w;
      const often = oftenOf(faces, from, w, h, was);
      const row = w * h * often > LINE ? wide(w) : w;
      lies.set(
        from,
        (l = { from, w, h, was, row, often, on: goesOn(faces, from, w, h, was), at: 0 }),
      );
    }
    const { row, often, on } = l;
    const wears = PRINT.worn | (FIRST[(Math.max(own, 1) - 1) % FIRST.length]! << PRINT.wears);
    const again = often > 2 ? wears : often > 1 ? PRINT.glows : 0;
    quads[i + 3] = own | (row << PRINT.row) | again | (on << PRINT.on);
  }
  const all = laid([...lies.values()]);
  for (let i = 2; i < quads.length; i += 4) quads[i] = lies.get(quads[i]!)!.at;
  const out = new Uint8Array(all * 4);
  const points = new Uint32Array(out.buffer);
  for (const l of lies.values()) for (let k = 0; k < l.often; k++) print(faces, l, k, points);
  return { ...mesh, quads, quadCount: quads.length / 4, faces: out, faceCount: all, printed: true };
}

/** The same rectangles, those cut in two or more that are longer than a line of faces. Such a part says in its
 * fourth number, over whose it is, how many blocks long the whole of it was. */
function cut(quads: Uint32Array): Uint32Array {
  const longest = (shape: number): number => (shape & FINER ? LINE / 2 : LINE);
  let more = 0;
  for (let i = 1; i < quads.length; i += 4)
    more += Math.ceil((quads[i]! & 1023) / longest(quads[i]!)) - 1;
  if (!more) return quads.slice();
  const out = new Uint32Array(quads.length + more * 4);
  let o = 0;
  for (let i = 0; i < quads.length; i += 4) {
    const [place, shape, from, own] = quads.subarray(i, i + 4) as unknown as number[];
    const w = shape! & 1023;
    const long = longest(shape!);
    const { u } = DIRS[wayOf(shape!)]!;
    for (let x = 0; x < w; x += long) {
      out[o] = place! + x * (1 << (u * 10));
      out[o + 1] = shape! - w + Math.min(long, w - x);
      out[o + 2] = from! + x * (shape! & FINER ? 2 : 1);
      out[o + 3] = own! + (w > long ? w << 8 : 0);
      o += 4;
    }
  }
  return out;
}

/** How often so many faces have to be printed: once, for those that glow once more, or for each of `WEARS` (nothing
 * in a crowd glows). */
function oftenOf(faces: Uint8Array, from: number, w: number, h: number, was: number): number {
  let often = 1;
  for (let b = 0; b < h; b++)
    for (let k = (from + b * was) * 4, end = k + w * 4; k < end; k += 4) {
      const m = faces[k]!;
      if (m === M.jersey || m === M.bench) return WEARS.length;
      if (glows![m]! > 0) often = 2;
    }
  return often;
}

/** On which of its sides more than half of a rectangle does not end, but goes on in the next one: 1 where its rows
 * begin, 2 before its first row, 4 where they end, 8 after the last. */
function goesOn(faces: Uint8Array, from: number, w: number, h: number, was: number): number {
  const ends = (a: number, b: number, side: number): number =>
    (faces[(from + b * was + a) * 4 + 3]! >> (side * 2)) & 3 ? 1 : -1;
  let [left, right, below, above] = [0, 0, 0, 0];
  for (let b = 0; b < h; b++) {
    left += ends(0, b, 0);
    right += ends(w - 1, b, 1);
  }
  for (let a = 0; a < w; a++) {
    below += ends(a, 0, 2);
    above += ends(a, h - 1, 3);
  }
  return (left < 0 ? 1 : 0) | (below < 0 ? 2 : 0) | (right < 0 ? 4 : 0) | (above < 0 ? 8 : 0);
}

/** How long a row of so many is where a rectangle takes more than a line: so that whole rows make up one. */
function wide(w: number): number {
  let n = 1;
  while (n < w) n *= 2;
  if (n > LINE) throw new Error(`${w} faces in a row are too many to print`);
  return n;
}

/** Give each of them a place, and say how many faces it takes in all, whole lines: first those that take more
 * than one, the widest first, then the others, big ones before small ones, each in the first line that has room. */
function laid(l: Lies[]): number {
  const size = (a: Lies): number => a.row * a.h * a.often;
  const more = l.filter((a) => size(a) > LINE).sort((a, b) => b.row - a.row);
  let end = 0;
  for (const a of more) {
    a.at = end;
    end += size(a);
  }
  // what is left of the last of those is a line that has some room
  const open: { at: number; left: number }[] = [];
  const full = Math.ceil(end / LINE) * LINE;
  if (full > end) open.push({ at: end, left: full - end });
  end = full;
  // by how many there are of each: a chain of all that are of one size
  const heads = new Int32Array(LINE + 1).fill(-1);
  const next = new Int32Array(l.length);
  for (let i = l.length - 1; i >= 0; i--) {
    const n = size(l[i]!);
    if (n > LINE) continue;
    next[i] = heads[n]!;
    heads[n] = i;
  }
  for (let n = LINE; n > 0; n--)
    for (let i = heads[n]!; i >= 0; i = next[i]!) {
      let k = 0;
      while (k < open.length && open[k]!.left < n) k++;
      if (k === open.length) {
        open.push({ at: end, left: LINE });
        end += LINE;
      }
      const o = open[k]!;
      l[i]!.at = o.at;
      o.at += n;
      o.left -= n;
      if (!o.left) open.splice(k, 1);
    }
  return end;
}

/** Print a rectangle for the `k`th time. */
function print(faces: Uint8Array, l: Lies, k: number, to: Uint32Array): void {
  const { from, w, h, was, row, often, at } = l;
  const [shirt, bench] = WEARS[k]!;
  const worn = often > 2;
  for (let b = 0; b < h; b++) {
    let f = (from + b * was) * 4;
    let o = at + (k * h + b) * row;
    for (let a = 0; a < w; a++, f += 4, o++) {
      let m = faces[f]!;
      if (worn) m = m === M.jersey ? shirt : m === M.bench ? bench : m;
      const seen = faces[f + 2]!;
      to[o] =
        often === 2 && k
          ? glows![m]! << 24
          : inks![(m << 4) | (seen & 15)]! | lights![((seen >> 4) << 8) | faces[f + 1]!]!;
    }
  }
}
