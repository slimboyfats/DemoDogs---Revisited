/**
 * Lists of small numbers in as few bits as they need: a number that is there often is told by a short
 * code, a rare one by a long one (Huffman's). It is for the ground (engine/soil.ts): a builder squeezes
 * a square of it once, and the page spreads it out again as it is painted, so that has to take next to
 * nothing: one look into a table for two or three numbers.
 */

/** The longest that a code may be, in bits. That table has a place for whatever so many of them may be:
 * longer ones take a little less room, and longer to get ready. */
const LONGEST = 10;
/** Whoever reads takes so many bytes at a time, and may look so far past the end. */
const AHEAD = 2;

const often = new Uint32Array(256);
const codes = new Uint16Array(256);
const longs = new Uint8Array(256);

/** How long the code of each number is, going by how often it is there, the rarest first: the two
 * rarest are joined into one that is there as often as both, until only one is left, and each time a
 * number is in one of those it takes one bit more to tell it. */
function lengthsOf(counts: readonly number[]): readonly number[] {
  const all = [...counts];
  const into: number[] = [];
  const { length: many } = counts;
  let [one, joined] = [0, many];
  const rarest = (): number =>
    one < many && (joined >= all.length || all[one]! <= all[joined]!) ? one++ : joined++;
  while (all.length < many * 2 - 1) {
    const [p, q] = [rarest(), rarest()];
    into[p] = into[q] = all.length;
    all.push(all[p]! + all[q]!);
  }
  const lengths = all.map(() => 0);
  for (let i = all.length - 2; i >= 0; i--) lengths[i] = lengths[into[i]!]! + 1;
  return lengths.slice(0, many);
}

/** Tell a list from a place on: which numbers there are and how long the code of each is, and then one
 * code after another. Where that ends. */
function tells(list: Uint8Array, out: Uint8Array, at: number): number {
  often.fill(0);
  for (let k = 0; k < list.length; k++) often[list[k]!]!++;
  const there: number[] = [];
  for (let v = 0; v < often.length; v++) if (often[v]) there.push(v);
  there.sort((p, q) => often[p]! - often[q]! || p - q);
  let counts = there.map((v) => often[v]!);
  let lengths = lengthsOf(counts);
  // the less far apart they are in how often they are there, the more alike are their codes
  while (lengths[0]! > LONGEST) {
    counts = counts.map((n) => (n + 1) >> 1);
    lengths = lengthsOf(counts);
  }
  out[at++] = there.length - 1;
  // the shortest first, and each code is the next number after the one before
  let code = 0;
  let long = lengths.at(-1)!;
  for (let i = there.length - 1; i >= 0; i--) {
    const v = there[i]!;
    code <<= lengths[i]! - long;
    long = lengths[i]!;
    codes[v] = code++;
    longs[v] = long;
    out[at++] = v;
    out[at++] = long;
  }
  let bits = 0;
  let have = 0;
  for (let k = 0; k < list.length; k++) {
    const v = list[k]!;
    bits = (bits << longs[v]!) | codes[v]!;
    have += longs[v]!;
    while (have > 7) {
      have -= 8;
      out[at++] = bits >> have;
    }
  }
  if (have) out[at++] = bits << (8 - have);
  return at;
}

let room = new Uint8Array(1 << 14);

/** Some numbers as they are, and then these lists, one after another. */
export function squeezed(head: readonly number[], ...lists: readonly Uint8Array[]): Uint8Array {
  const most = lists.reduce((n, l) => n + Math.ceil((l.length * LONGEST) / 8) + 513, head.length);
  if (room.length < most) room = new Uint8Array(most);
  room.set(head);
  let at = head.length;
  for (const l of lists) at = tells(l, room, at);
  return room.fill(0, at, at + AHEAD).slice(0, at + AHEAD);
}

/** Which number the next bits begin with, and, times 256, how long its code is. */
const first = new Int32Array(1 << LONGEST);
/** Which ones all of them are, up to three, a byte each, how many bits those take, and how many of them
 * there are. */
const table = new Int32Array(1 << LONGEST);
const THREE = 3;
const BITS = 24;
const MANY = 28;

/** Get that table ready for a list that begins at a place, `most` being its longest code. */
function learns(from: Uint8Array, at: number, many: number, most: number): void {
  for (let i = 0, to = 0; i < many; i++, at += 2) {
    const long = from[at + 1]!;
    first.fill(from[at]! | (long << 8), to, (to += 1 << (most - long)));
  }
  const last = (1 << most) - 1;
  for (let i = 0; i <= last; i++) {
    let all = 0;
    let bits = 0;
    let n = 0;
    for (; n < THREE; n++) {
      const it = first[(i << bits) & last]!;
      if (bits + (it >> 8) > most) break;
      all |= (it & 255) << (n * 8);
      bits += it >> 8;
    }
    table[i] = all | (bits << BITS) | (n << MANY);
  }
}

/** Spread out the list that begins at a place, as many numbers as there is room for. Where the next one
 * begins. */
export function spreads(from: Uint8Array, at: number, into: Uint8Array): number {
  const many = from[at]! + 1;
  const most = from[at + many * 2]!;
  learns(from, at + 1, many, most);
  at += 1 + many * 2;
  const last = (1 << most) - 1;
  let bits = 0;
  let have = 0;
  let k = 0;
  while (k <= into.length - THREE) {
    if (have < most) {
      bits = (bits << 16) | (from[at]! << 8) | from[at + 1]!;
      at += AHEAD;
      have += 16;
    }
    const it = table[(bits >> (have - most)) & last]!;
    into[k] = it;
    into[k + 1] = it >> 8;
    into[k + 2] = it >> 16;
    k += it >> MANY;
    have -= (it >> BITS) & 15;
  }
  // the last ones one by one, as what comes after them is something else
  while (k < into.length) {
    if (have < most) {
      bits = (bits << 8) | from[at++]!;
      have += 8;
      continue;
    }
    const it = first[(bits >> (have - most)) & last]!;
    into[k++] = it;
    have -= it >> 8;
  }
  return at - (have >> 3);
}
