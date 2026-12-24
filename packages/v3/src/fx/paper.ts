import { materialOf } from '../engine/materials';
import { LAMPS } from '../engine/lamps';
import type { DogLook } from '../models/dog';
import { write } from '../models/letters';

/** What is put on the big screens round an arena, lamp by lamp: words, and the faces of dogs. */

/** A colour as a lamp has it: red, green and blue, 0 to 255, in one number. */
const lamp = (r: number, g: number, b: number): number =>
  ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
/** The same of one that is written down. */
export const ink = (s: string): number => {
  const n = parseInt(s.slice(1), 16);
  return lamp(n >> 16, (n >> 8) & 255, n & 255);
};
/** A darker one. */
const dim = (c: number): number =>
  lamp((c & 255) * 0.72, ((c >> 8) & 255) * 0.72, ((c >> 16) & 255) * 0.72);

export const INK = {
  black: ink('#070b16'),
  white: ink('#ffffff'),
  gold: ink('#ffd21f'),
} as const;
const [NOSE, TONGUE, AMBER] = [ink('#0b0b10'), ink('#ff8fa8'), ink('#d98a00')];

/** One picture on the sheet all of them are on: what is put on it is counted from its upper left. */
export class Paper {
  constructor(
    private readonly all: Uint32Array,
    private readonly from: number,
  ) {}

  dot(x: number, y: number, c: number): void {
    if (x < 0 || y < 0 || x >= LAMPS.wide || y >= LAMPS.high) return;
    this.all[(this.from + y) * LAMPS.wide + x] = c;
  }

  /** Every lamp by what a function says of it. */
  fill(f: (x: number, y: number) => number): void {
    for (let y = 0; y < LAMPS.high; y++)
      for (let x = 0; x < LAMPS.wide; x++) this.dot(x, y, f(x, y));
  }

  /** A word, its middle at `x`, `y`, and `big` lamps to a block of its letters; `under`: the colour of
   * the shade it throws. */
  word(
    says: string,
    x: number,
    y: number,
    big: number,
    c: number,
    under: number = INK.black,
  ): void {
    const x0 = Math.round(x - broad(says, big) / 2);
    const y0 = Math.round(y - (7 * big) / 2);
    for (const [off, of] of [
      [1, under],
      [0, c],
    ] as const)
      write(says, 1, (u, w) => {
        for (let b = 0; b < big; b++)
          for (let a = 0; a < big; a++)
            this.dot(x0 + u * big + a + off, y0 + (6 - w) * big + b + off, of);
      });
  }
}

/** How broad a word is. */
export const broad = (says: string, big: number): number => (says.length * 6 - 1) * big;

/** What a dog does just now. */
export type Mood = 'looks' | 'cheers' | 'gasps';
/** What it is painted in. */
export interface Colours {
  readonly fur: number;
  readonly mask: number;
  readonly ears: number;
  readonly helmet: number;
  /** Its ears stand up. */
  readonly up: boolean;
}

/** The same for one of them, with a helmet of that colour on. */
export function coloursOf({ fur, mask, ears, up = false }: DogLook, helmet: string): Colours {
  const of = (m: number): number => ink(materialOf(m).color);
  return { fur: of(fur), mask: of(mask), ears: of(ears), helmet: ink(helmet), up };
}

/** How broad and high the face of a dog is. */
export const FACE = 28;
/** Its eyes, a row a string: as it looks, blinks, is glad and gasps. */
const EYES = {
  looks: ['#oo#', '#o##', '####', '####'],
  blinks: ['....', '....', '####', '....'],
  cheers: ['.##.', '####', '#..#', '....'],
  gasps: ['oooo', 'oooo', 'o##o', 'o##o', 'oooo'],
} as const;
const CROWN = [
  '#.....##.....#',
  '##...####...##',
  '###.######.###',
  '##############',
  '##############',
];

/** The face of a dog from before, cut out with a white line round it, its upper left corner there;
 * `t`: what time it is; `crowned`: it is the first of all. */
export function face(
  p: Paper,
  x0: number,
  y0: number,
  c: Colours,
  mood: Mood,
  t: number,
  crowned = false,
): void {
  const line = (x: number, y: number): void => {
    for (const [a, b] of BESIDE) p.dot(x + a, y + b, INK.white);
  };
  paint(line, x0, y0, c, mood, t, crowned);
  paint(p.dot.bind(p), x0, y0, c, mood, t, crowned);
}
const BESIDE = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

function paint(
  dot: (x: number, y: number, c: number) => void,
  x0: number,
  y0: number,
  c: Colours,
  mood: Mood,
  t: number,
  crowned: boolean,
): void {
  const beat = Math.floor(t * 7) & 1;
  const up = (crowned ? 3 : 0) - (mood === 'cheers' ? beat * 2 : 0);
  const aside = mood === 'gasps' ? (Math.floor(t * 16) & 1) * 2 - 1 : 0;
  const put = (x: number, y: number, of: number): void => {
    dot(x0 + x + aside, y0 + y + up, of);
  };
  const both = (x: number, y: number, of: number): void => {
    put(x, y, of);
    put(FACE - 1 - x, y, of);
  };
  const oval = (x: number, y: number, rx: number, ry: number, of: number): void => {
    for (let b = Math.floor(y - ry); b <= y + ry; b++)
      for (let a = Math.floor(x - rx); a <= x + rx; a++) {
        const u = (a + 0.5 - x) / rx;
        const v = (b + 0.5 - y) / ry;
        if (u * u + v * v <= 1) put(a, b, of);
      }
  };
  const mid = FACE / 2;
  // the ears hang down beside the head and fly up as it cheers, or stand up
  const fly = mood === 'cheers' && beat ? -4 : 0;
  for (let i = 0; i < 13; i++) {
    if (c.up) {
      const from = Math.round(i * 0.3);
      for (let x = from; x < 3 + i * 0.7; x++) both(x, i - 1, x < from + 2 ? c.ears : TONGUE);
      continue;
    }
    const [from, to] = i < 2 ? [3, 6] : [1, i < 10 ? 6 : 5];
    for (let x = from; x < to; x++) both(x, 7 + i + fly, x === from ? dim(c.ears) : c.ears);
  }
  oval(mid, 13, 10, 10.5, c.fur);
  // the helmet, with a stripe
  for (let y = 0; y < 9; y++)
    for (let x = 4; x < 24; x++) {
      const u = (x + 0.5 - mid) / 10.4;
      const v = (y + 0.5 - 10) / 10;
      if (u * u + v * v > 1) continue;
      put(x, y, y === 8 ? dim(c.helmet) : Math.abs(x + 0.5 - mid) < 2 ? INK.white : c.helmet);
    }
  if (crowned)
    for (const [i, row] of CROWN.entries())
      for (let x = 0; x < row.length; x++)
        if (row[x] === '#') put(7 + x, i - 2, i > 3 ? AMBER : INK.gold);
  // the blaze and the muzzle
  for (let y = 9; y < 15; y++) both(13, y, c.mask);
  oval(mid, 19, 7, 5.5, c.mask);
  // the mouth: shut, wide open and panting, or a round one
  if (mood === 'gasps') oval(mid, 22, 3, 3, NOSE);
  else {
    both(13, 20, NOSE);
    for (let x = 9; x < 14; x++) both(x, x < 11 ? 20 : 21, NOSE);
    const long = mood === 'cheers' ? 6 : t % 6 > 3.4 ? 4 + (Math.floor(t * 4) & 1) : 0;
    for (let y = 0; y < long; y++)
      for (let x = y < long - 1 ? 12 : 13; x < mid; x++) both(x, 22 + y, TONGUE);
  }
  // the nose, and light on it
  for (let y = 15; y < 18; y++) for (let x = y < 17 ? 11 : 12; x < mid; x++) both(x, y, NOSE);
  put(12, 15, INK.white);
  // the eyes
  const eyes = EYES[mood === 'looks' && t % 2.9 < 0.14 ? 'blinks' : mood];
  for (const x of [7, 17])
    for (const [i, row] of eyes.entries())
      for (let k = 0; k < 4; k++)
        if (row[k] !== '.')
          put(x + k, (mood === 'looks' ? 11 : 10) + i, row[k] === 'o' ? INK.white : NOSE);
}
