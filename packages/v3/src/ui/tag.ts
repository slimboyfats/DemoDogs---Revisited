import { sq } from '../engine/exact';
import {
  EDGES,
  highOf,
  MARKS,
  PINK,
  STANDS,
  tint,
  WHITE,
  YELLOW,
  type Ink,
  type Print,
} from './ink';
import { NAVY } from './map';

/** What is as light as that, 0 to 1, has dark letters on it. */
const LIGHT = 0.3;
/** What stands over one of the same side is round: half as wide as that, with a light edge so broad. */
const ROUND = { r: 7.5, edge: 2.6 } as const;
/** What stands over all others comes to a point, and has a dark edge: if there is something to be told
 * of them, that is in a box over the point, so far over the place it is put at. */
const POINTED = { box: 8, round: 3.5 } as const;
/** Whoever has the golden bone has a mark so much bigger than others. */
const GOLDEN = 1.35;
/** How much room there is in a box between two things, at the sides, over and under them. */
const CHIP = { gap: 5, side: 6, over: 2, under: 3 } as const;
/** How high a sign is that stands among the letters. */
const SIGNS = { horns: 14, mask: 11, shield: 16, bone: 12 } as const;
/** The crown stands on the box as on a head, its foot in the edge of that: so many times as big as it is
 * made, and so high then. */
const CROWNS = { big: 1.7, high: 20.4 } as const;
const [white, navy, yellow, pink] = [WHITE, NAVY, YELLOW, PINK].map((c) => tint(c)) as [
  number,
  number,
  number,
  number,
];

/** What one of the others is there for: it comes for whoever is here, or for what they have at home, or stays about its
 * own. */
export type Badge = 'horns' | 'mask' | 'shield';
/** What somebody has just now that is to be told before all else: the golden bone, or what was on the
 * vehicle of whoever is here. */
export type Has = 'bone' | 'mine' | null;

/** Whether white letters could not be read on it. */
export function light(color: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => sq(parseInt(color.slice(i, i + 2), 16) / 255));
  return 0.21 * r! + 0.72 * g! + 0.07 * b! > LIGHT;
}

/**
 * The one mark over somebody. Whether they are with one is to be seen and not to be read, and not by the
 * colour alone: round with a light edge is a friend, and what comes to a point and has a dark edge is
 * none. What more there is to be told is in it: who it is if that is a person, what one of the others is there
 * for (horns: it has it in for whoever plays here), and of one who is no friend what there is to be had. Whoever has the
 * most has a crown on top of it. Whoever has the golden bone has that in it, a golden edge and nothing
 * else; and it is pink over somebody who has just had what was one's own.
 */
export class Tag {
  private readonly color: number;
  private readonly letters: number;
  private readonly name: Print | null;
  /** Whether it is there in this picture, or was in the last one; and whether what they have was told. */
  seen = true;
  tells = false;
  /** How much room it takes on the page, to both sides and up. */
  wide = 0;
  high = 0;
  /** What it is to tell by now (`knows`): so big, so many cubes, what they have, a crown. */
  private big = 1;
  private n = 0;
  private has: Has = null;
  private leads = false;
  /** How wide its box is and how high all that is in it; 0: it is a disc or a point and no more. */
  private box = 0;
  private tall = 0;

  constructor(
    private readonly ink: Ink,
    name: string,
    color: string,
    readonly friend: boolean,
    private readonly badge: Badge | null,
  ) {
    this.color = tint(color);
    const dark = light(color);
    this.letters = dark ? navy : white;
    this.name = name ? ink.word(name.toUpperCase(), 'name', dark ? NAVY : WHITE) : null;
  }

  hide(): void {
    this.seen = this.tells = false;
  }

  private get sign(): 'bone' | Badge | null {
    return this.has === 'bone' ? 'bone' : this.badge;
  }

  /** What there is to tell of them now, and with that how much room it takes: how big it is, `n`: how many
   * they carry, if that is to be told; `leads`: whether they have the most of all. */
  knows(size: number, n: number, has: Has = null, leads = false): this {
    const { ink, name, friend } = this;
    this.big = size * ink.big * (has === 'bone' ? GOLDEN : 1);
    [this.n, this.has, this.leads] = [n, has, leads];
    const { sign } = this;
    if (!sign && !name && !n) {
      this.box = 0;
      return this.takes(ROUND.r + ROUND.edge, (ROUND.r + ROUND.edge) * 2);
    }
    const { gap, side, over, under } = CHIP;
    let wide = side * 2 - gap;
    if (sign) wide += MARKS[sign] + gap;
    if (name) wide += name.on + gap;
    if (n) wide += ink.broad(n, 'load') + gap;
    this.box = wide;
    const letters = n ? highOf('load') : name ? highOf('name') : 0;
    this.tall = Math.max(letters, sign ? SIGNS[sign] : 0);
    const foot = friend ? ROUND.edge : POINTED.box;
    const crown = leads ? CROWNS.high : 0;
    return this.takes(wide / 2 + EDGES.all, foot + under + this.tall + over + EDGES.all + crown);
  }

  private takes(wide: number, high: number): this {
    this.wide = wide * this.big;
    this.high = high * this.big;
    return this;
  }

  /** Its lower end there on the page. */
  put(x: number, y: number): void {
    const { ink, name, friend, sign, n, box: wide, tall: high } = this;
    const { signs } = ink;
    const bone = sign === 'bone';
    const color = this.has === 'mine' ? pink : this.color;
    signs.at(x, y, this.big);
    if (!wide) {
      if (friend) {
        const { r, edge } = ROUND;
        signs.box(-r, -r * 2 - edge, r * 2, r * 2, r, color, edge, white);
      } else this.fang(color);
      return;
    }
    const { gap, side, over, under } = CHIP;
    const tall = n ? highOf('load') : name ? highOf('name') : 0;
    const top = (friend ? -ROUND.edge : -POINTED.box) - under - high;
    const base = top + (high - tall) / 2 + STANDS * tall;
    const all = high + over + under;
    if (friend) {
      const [l, t] = [-wide / 2, top - over];
      if (bone) signs.box(l, t, wide, all, all / 2, color, EDGES.line, navy);
      const edge = bone ? EDGES.broad : ROUND.edge;
      signs.box(l, t, wide, all, all / 2, color, edge, bone ? yellow : white);
    } else this.fang(color, bone, wide, top - over, all);
    let at = -wide / 2 + side;
    if (sign) {
      const room = MARKS[sign];
      const [u, v] = [at + room / 2, top + high / 2];
      if (bone) signs.stamp(ink.about.bone, u, v, navy);
      signs.stamp(ink[sign], u, v, bone ? yellow : this.letters);
      at += room + gap;
    }
    if (this.leads) {
      const v = top - over - CROWNS.high / 2;
      signs.stamp(ink.about.crown, 0, v, navy, CROWNS.big);
      signs.stamp(ink.crown, 0, v, yellow, CROWNS.big);
    }
    if (name) {
      signs.stamp(name, at, base);
      at += name.on + gap;
    }
    if (n) ink.number(n, 'load', at, base, this.letters);
  }

  /** What comes to a point down there, and the box over it if it is to be `wide`: its edges go round
   * both, each of them over all of the one before. */
  private fang(color: number, golden = false, wide = 0, top = 0, high = 0): void {
    const { signs, fang, about } = this.ink;
    const { round } = POINTED;
    const edge = (e: number, tip: Print, m: number): void => {
      if (wide) signs.box(-wide / 2 - e, top - e, wide + e * 2, high + e * 2, round + e, m);
      signs.stamp(tip, 0, 0, m);
    };
    if (golden) {
      edge(EDGES.line, about.line, navy);
      edge(EDGES.broad, about.broad, yellow);
    } else edge(EDGES.all, about.fang, navy);
    if (wide) signs.box(-wide / 2, top, wide, high, round, color);
    signs.stamp(fang, 0, 0, color);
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
  const { round } = POINTED;
  signs.box(-wide / 2, top - over, wide, high + over + under, round, yellow, EDGES.all, navy);
  ink.number(n, 'price', side - wide / 2, top + STANDS * high, navy, '+');
}
