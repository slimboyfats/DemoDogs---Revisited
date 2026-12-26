import { sq } from '../engine/exact';
import { highOf, MARKS, STANDS, tint, WHITE, YELLOW, type Ink, type Print } from './ink';
import { NAVY } from './map';

/** What is as light as that, 0 to 1, has dark letters on it. */
const LIGHT = 0.3;
/** What stands over one of the same side is round: half as wide as that, with a light edge so broad. */
const ROUND = { r: 7.5, edge: 2.6 } as const;
/** What stands over all others comes to a point, and has a dark edge: if there is something to be told
 * of them, that is in a box over the point, so far over the place it is put at. */
const POINTED = { box: 8, edge: 2.2, round: 3.5 } as const;
/** How much room there is in a box between two things, at the sides, over and under them. */
const CHIP = { gap: 5, side: 6, over: 2, under: 3 } as const;
/** How high a sign is that stands among the letters. */
const SIGNS = { horns: 14, bone: 12 } as const;
const [white, navy, yellow] = [WHITE, NAVY, YELLOW].map((c) => tint(c)) as [number, number, number];

/** Whether white letters could not be read on it. */
export function light(color: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => sq(parseInt(color.slice(i, i + 2), 16) / 255));
  return 0.21 * r! + 0.72 * g! + 0.07 * b! > LIGHT;
}

/**
 * The one mark over somebody. Whether they are with one is to be seen and not to be read, and not by the
 * colour alone: round with a light edge is a friend, and what comes to a point and has a dark edge is
 * none. What more there is to be told is in it: who it is if that is a person, the horns of the one that
 * has it in for whoever plays here, a golden bone, and of one who is no friend what there is to be had.
 */
export class Tag {
  private readonly color: number;
  private readonly letters: number;
  private readonly name: Print | null;
  /** Whether it is there in this picture, or was in the last one; and whether what they have was told. */
  seen = true;
  tells = false;

  constructor(
    private readonly ink: Ink,
    name: string,
    color: string,
    readonly friend: boolean,
    private readonly foe: boolean,
  ) {
    this.color = tint(color);
    const dark = light(color);
    this.letters = dark ? navy : white;
    this.name = name ? ink.word(name.toUpperCase(), 'name', dark ? NAVY : WHITE) : null;
  }

  hide(): void {
    this.seen = this.tells = false;
  }

  /** Its lower end there on the page, so big; `n`: how many they carry, if that is to be told; `bone`:
   * they have the golden one. */
  put(x: number, y: number, size: number, n: number, bone = false): void {
    const { ink, name, friend, color } = this;
    const { signs } = ink;
    signs.at(x, y, size * ink.big);
    const mark = bone ? ink.bone : this.foe ? ink.horns : null;
    if (!mark && !name && !n) {
      if (friend) {
        const { r, edge } = ROUND;
        signs.box(-r, -r * 2 - edge, r * 2, r * 2, r, color, edge, white);
      } else this.fang();
      return;
    }
    const { gap, side, over, under } = CHIP;
    const room = bone ? MARKS.bone : MARKS.horns;
    const broad = n ? ink.broad(n, 'load') : 0;
    const wide = [mark ? room : 0, name?.on ?? 0, broad].reduce(
      (all, w) => (w ? all + w + gap : all),
      side * 2 - gap,
    );
    const tall = n ? highOf('load') : name ? highOf('name') : 0;
    const high = Math.max(tall, mark ? SIGNS[bone ? 'bone' : 'horns'] : 0);
    const foot = friend ? -ROUND.edge : -POINTED.box;
    const top = foot - under - high;
    const base = top + (high - tall) / 2 + STANDS * tall;
    const all = high + over + under;
    if (friend) signs.box(-wide / 2, top - over, wide, all, all / 2, color, ROUND.edge, white);
    else this.fang(wide, top - over, all);
    let at = -wide / 2 + side;
    if (mark) {
      signs.stamp(mark, at + room / 2, top + high / 2, bone ? yellow : this.letters);
      at += room + gap;
    }
    if (name) {
      signs.stamp(name, at, base);
      at += name.on + gap;
    }
    if (n) ink.number(n, 'load', at, base, this.letters);
  }

  /** What comes to a point down there, and the box over it if it is to be `wide`: the edge goes round
   * both. */
  private fang(wide = 0, top = 0, high = 0): void {
    const { signs, fang, about } = this.ink;
    const { edge: e, round } = POINTED;
    if (wide) signs.box(-wide / 2 - e, top - e, wide + e * 2, high + e * 2, round + e, navy);
    signs.stamp(about.fang, 0, 0, navy);
    if (wide) signs.box(-wide / 2, top, wide, high, round, this.color);
    signs.stamp(fang, 0, 0, this.color);
  }
}

/** What there is to be had of something great, over that: nothing else is told where it is. */
export function worth(ink: Ink, x: number, y: number, size: number, n: number): void {
  const { signs } = ink;
  const { side, over, under } = CHIP;
  const wide = ink.broad(n, 'price', '+') + side * 2;
  const high = highOf('price');
  const top = -high - under;
  signs.at(x, y, size * ink.big);
  const { edge, round } = POINTED;
  signs.box(-wide / 2, top - over, wide, high + over + under, round, yellow, edge, navy);
  ink.number(n, 'price', side - wide / 2, top + STANDS * high, navy, '+');
}
