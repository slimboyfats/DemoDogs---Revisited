import type { Signs, Stamp } from '../engine/signs';
import { CHAINS } from '../game/chains';
import { blocks, CROWN, HORNS, STAR } from './dom';
import { NAVY } from './map';

/** What the letters are written with: how high they are, how heavy, and how broad the dark line about
 * them is, if they have one. */
const PENS = {
  name: { high: 11, heavy: 800, line: 0 },
  load: { high: 15, heavy: 900, line: 0 },
  price: { high: 18, heavy: 900, line: 0 },
  word: { high: 13, heavy: 900, line: 4 },
  count: { high: 30, heavy: 900, line: 6 },
  chain: { high: 34, heavy: 900, line: 6 },
} as const;
export type Pen = keyof typeof PENS;
/** How high the letters of each of them are, in points of the page. */
export const highOf = (pen: Pen): number => PENS[pen].high;
/** How far down a line as high as its letters they stand, by that. */
export const STANDS = 0.8425;
/** What has a dark line throws a shade that far down. */
const SHADE = 2;
/** Of what is counted each figure takes as much room, by how high they are, or all would tremble. */
const EVEN = 0.7;
/** How wide the sheet is, and how much room there is on it for what comes later, in points of it. */
const SHEET = { wide: 1024, spare: 160 } as const;
/** So much is left free about each of them, or one would see something of the next. */
const FREE = 2;
/** So many milliseconds after the page is there it is painted. */
const AFTER = 400;

/** A colour as the chip has it, a byte each and red the lowest: `much` of it is there. */
export function tint(hex: string, much = 1): number {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
  return ((Math.round(much * 255) << 24) | (b << 16) | (g << 8) | r) >>> 0;
}
export const WHITE = '#ffffff';
export const YELLOW = '#ffd21f';
/** How wide the signs are that stand among the letters. */
export const MARKS = { crown: 18, horns: 20, star: 19 } as const;
const RED = '#ff3b30';
const PINK = '#ff2f7e';
/** The arrows: how big each is beside how it is drawn, its colour, and how far over the place it is for
 * its tip is. All but the last have a light edge as well as a dark one. */
const ARROWS = {
  over: { big: 34 / 30, color: YELLOW, up: 0.4 },
  way: { big: 41 / 28, color: YELLOW, up: 0.9 },
  loots: { big: 41 / 28, color: '#ff7fc0', up: 0.9 },
  beware: { big: 2, color: RED, up: 2 },
  // the same two on a mission
  goal: { big: 34 / 30, color: PINK, up: 0.4 },
  there: { big: 52 / 30, color: PINK, up: 0.7 },
  me: { big: 34 / 30, color: YELLOW, up: 2.5 },
} as const;
export type Arrow = keyof typeof ARROWS;
const ARROW = { is: 'M10 2h10v10h8L15 26 2 12h8z', box: [2, 2, 28, 26], tip: [15, 26] } as const;

type Paper = CanvasRenderingContext2D;

/** How much room something takes from the place that is put somewhere: to the left of it, up, to the
 * right and down, in points of the sheet; and how far on the pen goes after it, in those. */
interface Takes {
  readonly l: number;
  readonly u: number;
  readonly r: number;
  readonly d: number;
  readonly on: number;
}

/** Something that is on the sheet, and stays the same one where it is painted anew. */
export class Print implements Stamp {
  x = 0;
  y = 0;
  w = 0;
  h = 0;
  wide = 0;
  high = 0;
  ox = 0;
  oy = 0;
  /** How far on the pen goes after it, in points of the page. */
  on = 0;
  private l = 0;
  private u = 0;

  constructor(
    private readonly takes: (c: Paper, fine: number) => Takes,
    /** Puts it on the paper, the place it is put by at the corner that is counted from. */
    private readonly paints: (c: Paper, fine: number) => void,
  ) {}

  /** So many points of the sheet to one of the page: how much room it takes then. */
  sizes(c: Paper, fine: number): void {
    const { l, u, r, d, on } = this.takes(c, fine);
    [this.l, this.u] = [Math.ceil(l) + FREE, Math.ceil(u) + FREE];
    [this.w, this.h] = [this.l + Math.ceil(r) + FREE, this.u + Math.ceil(d) + FREE];
    [this.wide, this.high] = [this.w / fine, this.h / fine];
    [this.ox, this.oy] = [this.l / fine, this.u / fine];
    this.on = on / fine;
  }

  /** On the paper, its upper left corner there. */
  puts(c: Paper, fine: number, x = this.x, y = this.y): void {
    c.save();
    c.translate(x + this.l, y + this.u);
    this.paints(c, fine);
    c.restore();
  }
}

/** Where the next one goes: they stand in rows, each as high as its first one, so the highest come
 * first. */
export class Rows {
  private x = 0;
  private y = 0;
  /** How far down it goes by now. */
  high = 0;

  constructor(private readonly wide: number) {}

  /** Gives it a place, if there is one down to `tall`. */
  takes(
    it: { x: number; y: number; readonly w: number; readonly h: number },
    tall: number,
  ): boolean {
    const fits = this.x + it.w <= this.wide && this.y + it.h <= this.high;
    const [x, y] = fits ? [this.x, this.y] : [0, this.high];
    if (it.w > this.wide || y + it.h > tall) return false;
    [it.x, it.y] = [x, y];
    [this.x, this.y] = [x + it.w, y];
    this.high = Math.max(this.high, y + it.h);
    return true;
  }
}

const font = (pen: Pen, fine: number): string =>
  `italic ${PENS[pen].heavy} ${PENS[pen].high * fine}px Rubik, system-ui, sans-serif`;

/** Letters: `whole` with the line about them, or that alone (`under`), or without it. */
function letters(text: string, pen: Pen, color: string, how: 'whole' | 'under' | 'over'): Print {
  const { line } = PENS[pen];
  const dark = how !== 'over' && line > 0;
  return new Print(
    (c, fine) => {
      c.font = font(pen, fine);
      const m = c.measureText(text);
      const edge = dark ? (line / 2) * fine : 0;
      return {
        l: m.actualBoundingBoxLeft + edge,
        u: m.actualBoundingBoxAscent + edge,
        r: m.actualBoundingBoxRight + edge,
        d: m.actualBoundingBoxDescent + edge + (dark ? SHADE * fine : 0),
        on: m.width,
      };
    },
    (c, fine) => {
      c.font = font(pen, fine);
      if (dark) {
        c.fillStyle = c.strokeStyle = NAVY;
        c.lineWidth = line * fine;
        c.miterLimit = 4;
        for (const down of [SHADE * fine, 0]) {
          c.strokeText(text, 0, down);
          c.fillText(text, 0, down);
        }
      }
      if (how === 'under') return;
      c.fillStyle = color;
      c.fillText(text, 0, 0);
    },
  );
}

/** Something drawn: its shape, the box round that, and the place in it that is put somewhere; `big`: how
 * many points of the page one of those it is drawn in is. `edge`: how far it goes over its box. */
function drawn(
  shape: string,
  [x0, y0, x1, y1]: readonly [number, number, number, number],
  [x, y]: readonly [number, number],
  big: number,
  edge: number,
  paints: (c: Paper, p: Path2D) => void,
): Print {
  return new Print(
    (_, fine) => {
      const k = big * fine;
      const [l, u, r, d] = [x - x0, y - y0, x1 - x, y1 - y].map((v) => (v + edge) * k);
      return { l: l!, u: u!, r: r!, d: d!, on: 0 };
    },
    (c, fine) => {
      c.scale(big * fine, big * fine);
      c.translate(-x, -y);
      c.lineJoin = 'round';
      paints(c, new Path2D(shape));
    },
  );
}

/** A sign made of blocks, by its middle, in white; so wide on the page. */
function sign(rows: readonly string[], wide: number): Print {
  const [w, h] = [rows[0]!.length, rows.length];
  return drawn(blocks(rows), [0, 0, w, h], [w / 2, h / 2], wide / w, 0, (c, p) => {
    c.fillStyle = WHITE;
    c.fill(p);
  });
}

function arrow({ big, color }: (typeof ARROWS)[Arrow], light: boolean): Print {
  const { is, box, tip } = ARROW;
  return drawn(is, box, tip, big, 4, (c, p) => {
    c.fillStyle = color;
    for (const [edge, thick] of light
      ? ([
          [NAVY, 7],
          [WHITE, 2.4],
        ] as const)
      : ([[NAVY, 3]] as const)) {
      c.fill(p);
      c.strokeStyle = edge;
      c.lineWidth = thick;
      c.stroke(p);
    }
  });
}

/** The figures of one pen, and what else it writes; what lies under each of them, if they have a dark
 * line. */
interface Figures {
  readonly over: ReadonlyMap<string, Print>;
  readonly under: ReadonlyMap<string, Print>;
  readonly tens: readonly Print[];
  readonly low: readonly Print[];
}
function figures(pen: Pen, all: string): Figures {
  const make = (how: 'under' | 'over'): Map<string, Print> =>
    new Map([...all].map((s) => [s, letters(s, pen, WHITE, how)]));
  const over = make('over');
  const under = PENS[pen].line ? make('under') : new Map<string, Print>();
  const tens = (of: ReadonlyMap<string, Print>): Print[] =>
    Array.from({ length: 10 }, (_, i) => of.get(String(i))!);
  return { over, under, tens: tens(over), low: tens(under) };
}

/** The figures of a number, the last one first. */
const parts: number[] = [];
function partsOf(n: number): readonly number[] {
  parts.length = 0;
  for (
    let left = Math.max(0, Math.round(n));
    left > 0 || !parts.length;
    left = Math.floor(left / 10)
  )
    parts.push(left % 10);
  return parts;
}

/**
 * What all that goes about over the picture is written and drawn with (engine/signs.ts). The letters,
 * the figures and the signs are painted once on a sheet, as finely as the screen has it: nothing is
 * painted while they fight but what somebody is called who has just come.
 */
export class Ink {
  /** White, to be had in any colour. */
  readonly crown = sign(CROWN, MARKS.crown);
  readonly horns = sign(HORNS, MARKS.horns);
  readonly star = sign(STAR, MARKS.star);
  /** What stands over somebody of whom there is nothing to be told. */
  readonly point = drawn('M0 0h15L7.5 10z', [0, 0, 15, 10], [7.5, 10], 1, 0, (c, p) => {
    c.fillStyle = WHITE;
    c.fill(p);
  });
  private readonly arrows = Object.fromEntries(
    Object.entries(ARROWS).map(([is, a]) => [is, arrow(a, is !== 'me')]),
  ) as Record<Arrow, Print>;
  private readonly pens = {
    load: figures('load', '0123456789'),
    price: figures('price', '+0123456789'),
    count: figures('count', '+\u22120123456789'),
    chain: figures(
      'chain',
      `\u00d7${Array.from({ length: CHAINS.most }, (_, i) => i + 1).join('')}`,
    ),
  } as const;
  /** What is written on it, by the pen, the colour and the words. */
  private readonly words = new Map<string, Print>();
  private rows = new Rows(SHEET.wide);
  private tall = 0;
  /** How many points of the sheet there are to one of the page, 0 while nothing is on it. */
  private fine = 0;
  /** How much bigger all there is to read is drawn in a big window (big.css). */
  big = 1;
  /** What time it is in the game, for what beats. */
  time = 0;

  constructor(readonly signs: Signs) {
    const looks = (): void => {
      const root = getComputedStyle(document.documentElement);
      this.big = Number(root.getPropertyValue('--big')) || 1;
    };
    looks();
    addEventListener('resize', looks);
    // that takes some milliseconds, so it is done while somebody picks what to drive; and whatever was
    // written before the letters were there is written anew
    void document.fonts.load(font('name', 1)).then(() => {
      this.fine = 0;
      setTimeout(() => this.fits(innerWidth), AFTER);
    });
  }

  /** Those of another picture come now, on a page so wide and high. */
  begins(w: number, h: number, time: number): void {
    this.time = time;
    this.signs.begins(w, h);
    this.fits(w);
  }

  /** What is on the sheet is as fine as the screen. */
  private fits(w: number): void {
    const fine = (this.signs.screen.width / w) * this.big;
    if (fine !== this.fine) this.paints(fine);
  }

  /** Something that is written there, ready to be put anywhere: as it is asked for the first time it is
   * painted, so ask for it before it is needed. */
  word(text: string, pen: Pen, color: string): Print {
    const is = `${pen}${color}${text}`;
    const there = this.words.get(is);
    if (there) return there;
    const p = letters(text, pen, color, 'whole');
    this.words.set(is, p);
    if (this.fine) this.adds(p);
    return p;
  }

  /** One more on the sheet, where there is room; else all of it is made anew. */
  private adds(p: Print): void {
    const { fine } = this;
    const canvas = document.createElement('canvas');
    const c = canvas.getContext('2d', { willReadFrequently: true })!;
    p.sizes(c, fine);
    if (!this.rows.takes(p, this.tall)) return void this.paints(fine);
    [canvas.width, canvas.height] = [p.w, p.h];
    p.puts(c, fine, 0, 0);
    this.signs.adds(canvas, p.x, p.y);
  }

  private paints(fine: number): void {
    this.fine = fine;
    const canvas = document.createElement('canvas');
    const c = canvas.getContext('2d', { willReadFrequently: true })!;
    const all = [
      ...[this.crown, this.horns, this.star, this.point],
      ...Object.values(this.arrows),
      ...Object.values(this.pens).flatMap((p) => [...p.over.values(), ...p.under.values()]),
      ...this.words.values(),
    ];
    for (const p of all) p.sizes(c, fine);
    this.rows = new Rows(SHEET.wide);
    for (const p of all.sort((a, b) => b.h - a.h)) this.rows.takes(p, Infinity);
    this.tall = this.rows.high + SHEET.spare;
    [canvas.width, canvas.height] = [SHEET.wide, this.tall];
    for (const p of all) p.puts(c, fine);
    this.signs.paper(canvas, SHEET.wide, this.tall);
  }

  /** An arrow with its tip there on the page, turned so far from pointing down. */
  arrow(is: Arrow, x: number, y: number, turned = 0, size = 1): void {
    this.signs.at(x, y - ARROWS[is].up, size, turned);
    this.signs.stamp(this.arrows[is], 0, 0);
  }

  /** How broad a number is that is written with that pen, `first` before it. */
  broad(n: number, pen: 'load' | 'price' | 'count' | 'chain', first = ''): number {
    const { over, tens } = this.pens[pen];
    let wide = first ? over.get(first)!.on : 0;
    for (const i of partsOf(n)) wide += pen === 'count' ? EVEN * highOf(pen) : tens[i]!.on;
    return wide;
  }

  /** Write a number, from there on and standing on that line: the dark lines of all of it lie under all
   * the figures. */
  number(
    n: number,
    pen: 'load' | 'price' | 'count' | 'chain',
    x: number,
    y: number,
    color: number,
    first = '',
  ): void {
    const of = this.pens[pen];
    const cell = EVEN * highOf(pen);
    for (const [marks, tens, tone] of [
      [of.under, of.low, 0xffffffff],
      [of.over, of.tens, color],
    ] as const) {
      if (!marks.size) continue;
      let at = x;
      if (first) {
        this.signs.stamp(marks.get(first)!, at, y, tone);
        at += marks.get(first)!.on;
      }
      const all = partsOf(n);
      for (let i = all.length - 1; i >= 0; i--) {
        const p = tens[all[i]!]!;
        const wide = pen === 'count' ? cell : p.on;
        this.signs.stamp(p, at + (wide - p.on) / 2, y, tone);
        at += wide;
      }
    }
  }
}
