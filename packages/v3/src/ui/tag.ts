import { sq } from '../engine/exact';
import { highOf, MARKS, STANDS, tint, WHITE, YELLOW, type Ink, type Pen, type Print } from './ink';
import { NAVY } from './map';

/** From how many cubes on they are worth a trip home, and it says so. */
const PLENTY = 400;
/** What is as light as that, 0 to 1, has dark letters on it. */
const LIGHT = 0.43;
/** The box it all stands in: how much room there is between two things, at the sides, over and under
 * them; how round it is, how broad its edge if it has one, and how much of its colour there is. */
const CHIP = { gap: 5, side: 6, over: 2, under: 3, round: 5, edge: 2, much: 0.86 } as const;
/** How far the star is from what it is worth, how high a sign is that stands among the letters, how much
 * bigger the star gets as it beats, and how often a second. */
const SIGNS = { gap: 3, crown: 12, horns: 14, beats: 0.3, every: 1.25 } as const;
const RED = '#e0251b';
const [white, navy, yellow, red] = [WHITE, NAVY, YELLOW, RED].map((c) => tint(c)) as [
  ...[number, number, number, number],
];

/** Whether white letters could not be read on it. */
export function light(color: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => sq(parseInt(color.slice(i, i + 2), 16) / 255));
  return 0.21 * r! + 0.72 * g! + 0.07 * b! > LIGHT;
}

/** Over somebody: whose side they are on, what they carry, who it is if that is a person or the one
 * that has it in for whoever plays here, and a crown if they are ahead of all the others in a cup. */
export class Tag {
  private readonly color: number;
  /** The same as one sees through it. */
  private readonly glass: number;
  private readonly dark: boolean;
  /** What it is called, in white and in dark letters. */
  private readonly name: readonly [white: Print, navy: Print] | null;
  private price = 0;
  /** Whether it is there in this picture, or was in the last one. */
  seen = true;

  constructor(
    private readonly ink: Ink,
    name: string,
    color: string,
    private readonly friend: boolean,
    readonly leads: boolean,
    readonly foe: boolean,
  ) {
    this.color = tint(color);
    this.glass = tint(color, CHIP.much);
    this.dark = light(color) && !friend && !leads && !foe;
    const says = (c: string): Print => ink.word(name.toUpperCase(), 'name', c);
    this.name = name ? [says(WHITE), says(NAVY)] : null;
  }

  /** What there is on their head. */
  wanted(n: number): void {
    this.price = n;
  }

  hide(): void {
    this.seen = false;
  }

  /** The middle of its lower edge there on the page, so big; `n`: how many they carry, if that is worth
   * telling. */
  put(x: number, y: number, size: number, n: number): void {
    const { ink, price } = this;
    const { signs } = ink;
    signs.at(x, y, size * ink.big);
    if (!n && !price && !this.name && !this.leads) {
      signs.stamp(ink.point, 0, 0, this.color);
      return;
    }
    const wanted = price > 0;
    const dark = wanted || this.dark;
    const letters = dark ? navy : white;
    const name = this.name?.[dark ? 1 : 0] ?? null;
    // the sign before it all: who leads, or who has it in for the one here
    const mark = this.leads ? ink.crown : this.foe ? ink.horns : null;
    const room = this.leads ? MARKS.crown : MARKS.horns;
    const { gap, side, over, under, round, edge } = CHIP;
    const has = n ? ink.broad(n, 'load') : 0;
    const worth = price ? MARKS.star + SIGNS.gap + ink.broad(price, 'price', '+') : 0;
    let wide = side * 2 - gap;
    if (mark) wide += room + gap;
    if (name) wide += name.on + gap;
    if (n) wide += has + gap;
    if (price) wide += worth + gap;
    const pen: Pen | null = price ? 'price' : n ? 'load' : name ? 'name' : null;
    const tall = pen ? highOf(pen) : 0;
    const high = Math.max(tall, !mark ? 0 : this.leads ? SIGNS.crown : SIGNS.horns);
    const top = -high - under;
    const base = top + STANDS * tall;
    const fill = this.fill(n);
    const rim = this.rim(n);
    signs.box(-wide / 2, top - over, wide, high + over + under, round, fill, rim ? edge : 0, rim);
    let at = -wide / 2 + side;
    if (mark) {
      const tone = this.leads ? (wanted ? navy : yellow) : wanted ? red : white;
      signs.stamp(mark, at + room / 2, top + high / 2, tone);
      at += room + gap;
    }
    if (name) {
      signs.stamp(name, at, base);
      at += name.on + gap;
    }
    if (n) {
      ink.number(n, 'load', at, base, letters);
      at += has + gap;
    }
    if (!price) return;
    // a price on their head beats
    const beats = 1 + (SIGNS.beats / 2) * (1 - Math.cos(ink.time * SIGNS.every * Math.PI * 2));
    signs.stamp(ink.star, at + MARKS.star / 2, top + high / 2, red, beats);
    ink.number(price, 'price', at + MARKS.star + SIGNS.gap, base, letters, '+');
  }

  /** What it is painted in: gold on navy for whoever is ahead of everyone in the cup, whatever they
   * drive, and all of its colour for one that is worth a trip home. */
  private fill(n: number): number {
    if (this.price) return yellow;
    if (this.foe) return red;
    if (this.rich(n)) return this.color;
    return this.leads ? navy : this.glass;
  }

  /** And its edge, 0 if it has none. */
  private rim(n: number): number {
    if (this.price) return navy;
    if (this.foe) return white;
    return this.rich(n) || this.leads ? yellow : 0;
  }

  private rich(n: number): boolean {
    return n >= PLENTY && !this.friend;
  }
}
