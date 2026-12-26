import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { within } from './kit';
import { write } from './letters';
import { RIM, TIER, TIERS } from './stadium';
import { STAND } from './trackside';

/**
 * What the fans of a home pull over their heads: a cloth as long as three of the lower tiers, in the
 * colour of their team, with a picture on it that one can tell from the other end of the stadium. It
 * hangs down over the wall before the first row and lies over all the others. Whoever is under it is
 * not seen, so those tiers are `bare`: a stand is cheaper with a cloth on it than without, and calmer.
 */

/** Over how many tiers one of them lies, and how big its blocks are. */
export const TIFO = { spans: 3, size: 4 } as const;
/** How far it hangs before the wall, how far down it comes there, and how high it lies over the edges
 * of the steps, in usual blocks. */
const HANGS = { before: 6, down: 80, over: 12 } as const;
/** How broad its hem is, how high up the middle of the picture, how far to both sides of that the words
 * are and how big their letters, in its own blocks. */
const PICTURE = { hem: 2, middle: 45, words: 48, letter: 3 } as const;

const { rows, deep, high, foot, at } = TIERS.low;
/** Where the first step begins behind the front of the wall, and the last one ends. */
const STEPS = { from: RIM.front * TIER, to: (RIM.front + rows * deep) * TIER } as const;
const LONG = (STAND.long * TIFO.spans) / TIFO.size;
const DEEP = Math.ceil((STEPS.to + HANGS.before) / TIFO.size);
/** How far behind the front of the stands its middle is. */
export const TIFO_AT = at + (DEEP * TIFO.size) / 2 - HANGS.before;

/** How high it lies so far behind the front of the wall. */
export const lies = (y: number): number =>
  foot * TIER + HANGS.over + (Math.max(0, y - STEPS.from) / deep) * high;

const oval = (x: number, y: number, a: number, b: number): boolean =>
  (x / a) * (x / a) + (y / b) * (y / b) < 1;

/** A paw, and a bone as long as that is broad. `x`, `y`: from the middle of it. */
type Emblem = (x: number, y: number) => boolean;
const paw: Emblem = (x, y) =>
  oval(x, y + 7.5, 12, 9.5) ||
  oval(Math.abs(x) - 5.6, y - 11.5, 4.5, 7) ||
  oval(Math.abs(x) - 14.8, y - 4, 4.2, 6.4);
const bone: Emblem = (x, y) =>
  (Math.abs(x) < 14 && Math.abs(y) < 5.4) || oval(Math.abs(x) - 13.6, Math.abs(y) - 6.4, 6.6, 6.9);

/** One of them: a word of three letters, the picture, and another word. */
function cloth(main: number, other: number, emblem: Emblem, left: string, right: string): Volume {
  const { size } = TIFO;
  const { hem, middle, words, letter } = PICTURE;
  const level = (y: number): number => Math.floor(lies(y * size - HANGS.before) / size);
  const [low, top] = [HANGS.down / size, level(DEEP - 1)];
  const v = new Volume(LONG, DEEP, top + 1);
  const ink = new Set<number>();
  for (const [word, x0] of [
    [left, LONG / 2 - words],
    [right, LONG / 2 + words],
  ] as const) {
    const corner = x0 - Math.floor((word.length * 6 - 1) * letter * 0.5);
    write(word, letter, (x, z) => {
      const row = middle - Math.floor(3.5 * letter) + z * letter;
      for (let k = 0; k < letter; k++) ink.add(corner + x + (row + k) * LONG);
    });
  }
  for (let y = 0; y < DEEP; y++) {
    const z1 = level(y);
    for (let z = y ? Math.min(level(y - 1) + 1, z1) : low; z <= z1; z++)
      for (let x = 0; x < LONG; x++) {
        const plain = within(x, hem, LONG - hem) && within(z, low + hem, top - hem + 1);
        const white =
          !plain || ink.has(x + z * LONG) || emblem(x + 0.5 - LONG / 2, z + 0.5 - middle);
        v.set(x, y, z, white ? other : main);
      }
  }
  return v;
}

/** All of them, by name: one for each home. */
export const TIFOS: Readonly<Record<string, () => Volume>> = {
  'tifo-blue': () => cloth(M.blue, M.white, paw, 'TOP', 'DOG'),
  'tifo-orange': () => cloth(M.orange, M.white, bone, 'BIG', 'DOG'),
  'tifo-plain-blue': () => cloth(M.bench, M.white, paw, 'TOP', 'DOG'),
  'tifo-plain-orange': () => cloth(M.bench, M.white, bone, 'BIG', 'DOG'),
};
