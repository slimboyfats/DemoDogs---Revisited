import type { Signs, Stamp } from '../engine/signs';
import { TEAMS } from '../game/bout';
import { blocks, BONE, CROWN, CUBE, HORNS, MASK, SHIELD } from './dom';
import { NAVY } from './map';

/** What letters are written with. */
interface Look {
  /** How high they are, in points of the page, and on a low screen, if they are lower there. */
  readonly high: number;
  readonly low?: number;
  readonly heavy: 800 | 900;
  /** How broad the dark line about them is, if they have one, and whether that throws a shade. */
  readonly line?: number;
  readonly flat?: boolean;
  /** Each figure takes as much room, or all of it would tremble as it counts. */
  readonly even?: boolean;
  /** They are painted so much bigger than that, as they are drawn bigger at times. */
  readonly more?: number;
}
const PENS = {
  // what goes about over the picture
  name: { high: 11, heavy: 800 },
  load: { high: 15, heavy: 900 },
  price: { high: 18, heavy: 900 },
  word: { high: 13, heavy: 900, line: 4 },
  count: { high: 30, heavy: 900, line: 6, even: true },
  chain: { high: 34, heavy: 900, line: 6 },
  // what stands at its edges all the while: what a side has, how long there is, that all counts double
  // then, what goes on just now, what one carries, what is at stake, and how full the tank is
  side: { high: 21, low: 18, heavy: 900, even: true, more: 1.15 },
  clock: { high: 19, low: 16, heavy: 900, even: true },
  twice: { high: 13.7, low: 11.5, heavy: 900 },
  twist: { high: 13, heavy: 900 },
  pile: { high: 28, low: 24, heavy: 900, line: 5, flat: true },
  chip: { high: 12, heavy: 900 },
  tank: { high: 33, low: 29, heavy: 900, even: true },
} as const satisfies Readonly<Record<string, Look>>;
export type Pen = keyof typeof PENS;
/** Those that have figures of their own on the sheet. */
type Figured = Exclude<Pen, 'word' | 'twice' | 'twist'>;
/** How high the letters of each of them are, in points of the page. */
export function highOf(pen: Pen, low = false): number {
  const p: Look = PENS[pen];
  return (low && p.low) || p.high;
}
/** How far down a line as high as its letters they stand, by that. */
export const STANDS = 0.8425;
/** What has a dark line throws a shade that far down. */
const SHADE = 2;
/** How much room each figure has where all of them have the same, by how high they are. */
const EVEN = 0.7;
/** How wide the sheet is, and how much room there is on it for what comes later, in points of it. */
const SHEET = { wide: 1024, spare: 160 } as const;
/** So much is left free about each of them, or one would see something of the next. */
const FREE = 2;
/** So many milliseconds after the page is there it is painted. */
const AFTER = 400;
/** What is no higher than that is a low screen: as in the styles of the page. */
const LOW = '(max-height: 345px)';

/** A colour as the chip has it, a byte each and red the lowest: `much` of it is there. */
export function tint(hex: string, much = 1): number {
  const n = parseInt(hex.length === 4 ? hex.slice(1).replace(/./g, '$&$&') : hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
  return ((Math.round(much * 255) << 24) | (b << 16) | (g << 8) | r) >>> 0;
}
export const WHITE = '#ffffff';
export const YELLOW = '#ffd21f';
/** How wide the signs are that stand among the letters. */
export const MARKS = { crown: 18, horns: 20, mask: 21, shield: 16, bone: 22 } as const;
const RED = '#ff3b30';
export const PINK = '#ff2f7e';
/** The arrows: how big each is beside how it is drawn, its colour, and how far over the place it is for
 * its tip is. All but the last have a light edge as well as a dark one. */
const OVER = { big: 34 / 30, up: 0.4 } as const;
const WAY = { big: 41 / 28, up: 0.9 } as const;
const ARROWS = {
  over: { ...OVER, color: YELLOW },
  way: { ...WAY, color: YELLOW },
  // home, in the colour of the side
  ...{ over0: { ...OVER, color: TEAMS[0].color }, over1: { ...OVER, color: TEAMS[1].color } },
  ...{ way0: { ...WAY, color: TEAMS[0].color }, way1: { ...WAY, color: TEAMS[1].color } },
  beware: { big: 2, color: RED, up: 2 },
  // the same two on a mission
  goal: { big: 34 / 30, color: PINK, up: 0.4 },
  there: { big: 52 / 30, color: PINK, up: 0.7 },
  // over whoever is here, who is white on the map as well
  me: { big: 34 / 30, color: WHITE, up: 2.5 },
} as const;
export type Arrow = keyof typeof ARROWS;
const ARROW = { is: 'M10 2h10v10h8L15 26 2 12h8z', box: [2, 2, 28, 26], tip: [15, 26] } as const;

type Paper = CanvasRenderingContext2D;

/** How finely something is painted: so many points of the sheet to one of the page, and whether that is
 * a low one. */
interface Finely {
  readonly fine: number;
  readonly low: boolean;
}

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
    private readonly takes: (c: Paper, how: Finely) => Takes,
    /** Puts it on the paper, the place it is put by at the corner that is counted from. */
    private readonly paints: (c: Paper, how: Finely) => void,
    /** So many times as big as it is on the page. */
    private readonly more = 1,
  ) {}

  /** How much room it takes, painted like that. */
  sizes(c: Paper, { fine: k, low }: Finely): void {
    const fine = k * this.more;
    const { l, u, r, d, on } = this.takes(c, { fine, low });
    [this.l, this.u] = [Math.ceil(l) + FREE, Math.ceil(u) + FREE];
    [this.w, this.h] = [this.l + Math.ceil(r) + FREE, this.u + Math.ceil(d) + FREE];
    [this.wide, this.high] = [this.w / fine, this.h / fine];
    [this.ox, this.oy] = [this.l / fine, this.u / fine];
    this.on = on / fine;
  }

  /** On the paper, its upper left corner there. */
  puts(c: Paper, how: Finely, x = this.x, y = this.y): void {
    c.save();
    c.translate(x + this.l, y + this.u);
    this.paints(c, { fine: how.fine * this.more, low: how.low });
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

const font = (pen: Pen, { fine, low }: Finely): string =>
  `italic ${PENS[pen].heavy} ${highOf(pen, low) * fine}px Rubik, system-ui, sans-serif`;

/** Letters: `whole` with the line about them, or that alone (`under`), or without it. */
function letters(text: string, pen: Pen, color: string, how: 'whole' | 'under' | 'over'): Print {
  const { line = 0, flat, more }: Look = PENS[pen];
  const dark = how !== 'over' && line > 0;
  const shade = flat ? 0 : SHADE;
  return new Print(
    (c, finely) => {
      const { fine } = finely;
      c.font = font(pen, finely);
      const m = c.measureText(text);
      const edge = dark ? (line / 2) * fine : 0;
      return {
        l: m.actualBoundingBoxLeft + edge,
        u: m.actualBoundingBoxAscent + edge,
        r: m.actualBoundingBoxRight + edge,
        d: m.actualBoundingBoxDescent + edge + (dark ? shade * fine : 0),
        on: m.width,
      };
    },
    (c, finely) => {
      const { fine } = finely;
      c.font = font(pen, finely);
      if (dark) {
        c.fillStyle = c.strokeStyle = NAVY;
        c.lineWidth = line * fine;
        c.miterLimit = 4;
        for (const down of shade ? [shade * fine, 0] : [0]) {
          c.strokeText(text, 0, down);
          c.fillText(text, 0, down);
        }
      }
      if (how === 'under') return;
      c.fillStyle = color;
      c.fillText(text, 0, 0);
    },
    more,
  );
}

type Box = readonly [left: number, top: number, right: number, bottom: number];

/** Something drawn, the box round it, and the place in it that is put somewhere; `big`: how many points
 * of the page one of those it is drawn in is, on a low screen as well if it is smaller there. `edge`:
 * how far it goes over its box. */
function drawn(
  [x0, y0, x1, y1]: Box,
  [x, y]: readonly [number, number],
  big: number | readonly [high: number, low: number],
  edge: number,
  paints: (c: Paper) => void,
): Print {
  const by = ({ fine, low }: Finely): number =>
    fine * (typeof big === 'number' ? big : big[low ? 1 : 0]);
  return new Print(
    (_, finely) => {
      const k = by(finely);
      const [l, u, r, d] = [x - x0, y - y0, x1 - x, y1 - y].map((v) => (v + edge) * k);
      return { l: l!, u: u!, r: r!, d: d!, on: 0 };
    },
    (c, finely) => {
      const k = by(finely);
      c.scale(k, k);
      c.translate(-x, -y);
      c.lineJoin = 'round';
      paints(c);
    },
  );
}

/** One shape in white, to be had in any colour, by its middle or by another place in it. */
function white(shape: string, box: Box, big: number, by?: readonly [number, number]): Print {
  const [x0, y0, x1, y1] = box;
  return drawn(box, by ?? [(x0 + x1) / 2, (y0 + y1) / 2], big, 0, (c) => {
    c.fillStyle = WHITE;
    c.fill(new Path2D(shape));
  });
}

/** What lies under such a shape and goes over it by so much all round: its edge. */
function under(
  shape: string,
  [x0, y0, x1, y1]: Box,
  big: number,
  by: readonly [number, number],
  edge: number,
): Print {
  return drawn([x0 - edge, y0 - edge, x1 + edge, y1 + edge], by, big, 0, (c) => {
    const p = new Path2D(shape);
    c.fillStyle = c.strokeStyle = WHITE;
    c.lineWidth = edge * 2;
    c.fill(p);
    c.stroke(p);
  });
}

/** Whoever is here on the map, going to the right, by the middle; what stands over a rival, by its lower
 * end; the golden bone, and the crown of whoever leads. */
const SHAPES = {
  goer: ['M17-0L-12 11.5V-11.5z', [-12, -11.5, 17, 11.5], 0.5, [0, 0]],
  fang: ['M0 0h18L9 12.5z', [0, 0, 18, 12.5], 1, [9, 12.5]],
  bone: [blocks(BONE), [0, 0, 13, 7], MARKS.bone / 13, [6.5, 3.5]],
  crown: [blocks(CROWN), [0, 0, 12, 8], MARKS.crown / 12, [6, 4]],
} as const;
/** How far the edges of what stands over a rival go out: of all of them, and of whoever has the golden
 * bone, who has a line about a broad one. */
export const EDGES = { all: 2.2, broad: 3, line: 4.6 } as const;

/** A sign made of blocks, so wide on the page. */
function sign(rows: readonly string[], wide: number): Print {
  const [w, h] = [rows[0]!.length, rows.length];
  return white(blocks(rows), [0, 0, w, h], wide / w);
}

function arrow({ big, color }: (typeof ARROWS)[Arrow], light: boolean): Print {
  const { is, box, tip } = ARROW;
  return drawn(box, tip, big, 4, (c) => {
    const p = new Path2D(is);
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

/** How the edges of the picture go red: by so much of its width and height out from the middle, how much
 * of that there is, and how many points it is painted with, across and down: it is as soft as that. */
const HURT = { color: '224, 32, 10', out: [0.74, 0.8], parts: [96, 48] } as const;
const REDDENS = [
  [0.74, 0],
  [0.9, 0.26],
  [1, 0.65],
] as const;

/** The figures of one pen, and what else it writes; what lies under each of them, if they have a dark
 * line. */
interface Figures {
  readonly over: ReadonlyMap<string, Print>;
  readonly under: ReadonlyMap<string, Print>;
}
function figures(pen: Pen, more = ''): Figures {
  const { line }: Look = PENS[pen];
  const all = [...`${more}0123456789`];
  const make = (how: 'under' | 'over'): Map<string, Print> =>
    new Map(all.map((s) => [s, letters(s, pen, WHITE, how)]));
  return { over: make('over'), under: line ? make('under') : new Map<string, Print>() };
}

const isFigure = (s: string): boolean => s >= '0' && s <= '9';
/** The words and the numbers in something that is said. */
const parted = (text: string): readonly string[] => text.match(/\d+|\D+/g) ?? [];
/** A number as it is written. Most of them are written again and again. */
const WRITTEN = Array.from({ length: 1000 }, (_, n) => String(n));
const written = (n: number): string => {
  const whole = Math.max(0, Math.round(n));
  return WRITTEN[whole] ?? String(whole);
};

/**
 * What there is to be read and seen over the picture in a round is written and drawn with this
 * (engine/signs.ts): what goes about there, and what stands at the edges all the while. The letters,
 * the figures and the signs are painted once on a sheet, as finely as the screen has it: nothing is
 * painted while they fight but what somebody is called who has just come.
 */
export class Ink {
  /** White, to be had in any colour. */
  readonly crown = white(...SHAPES.crown);
  readonly horns = sign(HORNS, MARKS.horns);
  readonly mask = sign(MASK, MARKS.mask);
  readonly shield = sign(SHIELD, MARKS.shield);
  readonly bone = white(...SHAPES.bone);
  /** Whoever is here on the map (ten times as big as one that is a point half as wide), and what stands
   * over a rival; what is about each of them, and about the bone and the crown. */
  readonly goer = white(...SHAPES.goer);
  readonly fang = white(...SHAPES.fang);
  readonly about = {
    goer: under(...SHAPES.goer, 3.35),
    fang: under(...SHAPES.fang, EDGES.all),
    broad: under(...SHAPES.fang, EDGES.broad),
    line: under(...SHAPES.fang, EDGES.line),
    bone: under(...SHAPES.bone, 0.95),
    crown: under(...SHAPES.crown, 0.95),
  } as const;
  /** What there is to be had: a cube, by its upper left corner. */
  readonly cube = drawn([0, 0, 24, 26], [0, 0], [23 / 24, 20 / 24], 0, (c) => {
    for (const [d, color] of CUBE) {
      c.fillStyle = color;
      c.fill(new Path2D(d));
    }
  });
  private readonly arrows = Object.fromEntries(
    Object.entries(ARROWS).map(([is, a]) => [is, arrow(a, is !== 'me')]),
  ) as Record<Arrow, Print>;
  private readonly pens = {
    name: figures('name'),
    load: figures('load'),
    price: figures('price', '+\u2212'),
    count: figures('count', '+\u2212'),
    chain: figures('chain', '\u00d7'),
    side: figures('side', ','),
    clock: figures('clock', ':+'),
    pile: figures('pile'),
    chip: figures('chip'),
    tank: figures('tank'),
  } as const;
  /** What reddens at a hit: all about the picture, less and less further in. */
  private readonly hurt = new Print(
    () => ({ l: 0, u: 0, r: HURT.parts[0], d: HURT.parts[1], on: 0 }),
    (c) => {
      const [w, h] = HURT.parts;
      c.rect(-FREE, -FREE, w + FREE * 2, h + FREE * 2);
      c.clip();
      c.translate(w / 2, h / 2);
      c.scale(w * HURT.out[0], h * HURT.out[1]);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [at, much] of REDDENS) g.addColorStop(at, `rgba(${HURT.color}, ${much})`);
      c.fillStyle = g;
      c.fillRect(-1, -1, 2, 2);
    },
  );
  /** What is written on it, by the pen, the colour and the words; and what others paint, by its name. */
  private readonly words = new Map<string, Print>();
  private readonly theirs = new Map<string, Print>();
  private rows = new Rows(SHEET.wide);
  private tall = 0;
  /** How finely it is painted, 0 while nothing is on it. */
  private how: Finely = { fine: 0, low: false };
  private readonly lies = matchMedia(LOW);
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
    void document.fonts.load(font('name', { fine: 1, low: false })).then(() => {
      this.how = { fine: 0, low: false };
      setTimeout(() => this.fits(innerWidth), AFTER);
    });
  }

  /** Whether the screen is a low one: what stands at the edges is smaller there. */
  get low(): boolean {
    return this.lies.matches;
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
    const { how, low } = this;
    if (fine !== how.fine || low !== how.low) this.paints({ fine, low });
  }

  /** Something that is written there, ready to be put anywhere: as it is asked for the first time it is
   * painted, so ask for it before it is needed. */
  word(text: string, pen: Pen, color: string): Print {
    const is = `${pen}${color}${text}`;
    const there = this.words.get(is);
    if (there) return there;
    const p = letters(text, pen, color, 'whole');
    this.words.set(is, p);
    this.adds(p);
    return p;
  }

  /** Something others paint, so wide and high on the page, to be put by its upper left corner. The next
   * one of that name takes its place. */
  own(is: string, wide: number, high: number, paints: (c: Paper) => void): Print {
    const p = drawn([0, 0, wide, high], [0, 0], 1, 0, paints);
    this.theirs.set(is, p);
    this.adds(p);
    return p;
  }

  /** One more on the sheet, where there is room; else all of it is made anew. */
  private adds(p: Print): void {
    const { how } = this;
    if (!how.fine) return;
    const canvas = document.createElement('canvas');
    const c = canvas.getContext('2d', { willReadFrequently: true })!;
    p.sizes(c, how);
    if (!this.rows.takes(p, this.tall)) return void this.paints(how);
    [canvas.width, canvas.height] = [p.w, p.h];
    p.puts(c, how, 0, 0);
    this.signs.adds(canvas, p.x, p.y);
  }

  private paints(how: Finely): void {
    this.how = how;
    const canvas = document.createElement('canvas');
    const c = canvas.getContext('2d', { willReadFrequently: true })!;
    const all = [
      ...[this.crown, this.horns, this.mask, this.shield, this.bone, this.cube, this.hurt],
      ...[this.goer, this.fang, ...Object.values(this.about)],
      ...Object.values(this.arrows),
      ...Object.values(this.pens).flatMap((p) => [...p.over.values(), ...p.under.values()]),
      ...this.words.values(),
      ...this.theirs.values(),
    ];
    for (const p of all) p.sizes(c, how);
    this.rows = new Rows(SHEET.wide);
    for (const p of all.sort((a, b) => b.h - a.h)) this.rows.takes(p, Infinity);
    this.tall = this.rows.high + SHEET.spare;
    [canvas.width, canvas.height] = [SHEET.wide, this.tall];
    for (const p of all) p.puts(c, how);
    this.signs.paper(canvas, SHEET.wide, this.tall);
  }

  /** An arrow with its tip there on the page, turned so far from pointing down. */
  arrow(is: Arrow, x: number, y: number, turned = 0, size = 1): void {
    this.signs.at(x, y - ARROWS[is].up, size, turned);
    this.signs.stamp(this.arrows[is], 0, 0);
  }

  /** All about a page so wide and high the picture is red, by so much. */
  reddens(w: number, h: number, much: number): void {
    // (what is left free about it on the sheet lies outside of the page)
    const [x, y] = [(w / HURT.parts[0]) * FREE, (h / HURT.parts[1]) * FREE];
    this.signs.at(0, 0, 1, 0, much);
    this.signs.spread(this.hurt, -x, -y, w + x * 2, h + y * 2);
  }

  /** How broad something is that is written with that pen: figures, and what else it has. */
  broad(text: string | number, pen: Figured, first = ''): number {
    const { over } = this.pens[pen];
    const { even }: Look = PENS[pen];
    const cell = EVEN * highOf(pen, this.how.low);
    const all = typeof text === 'number' ? written(text) : text;
    let wide = first ? over.get(first)!.on : 0;
    for (let i = 0; i < all.length; i++)
      wide += even && isFigure(all[i]!) ? cell : over.get(all[i]!)!.on;
    return wide;
  }

  /** Write it, from there on and standing on that line: the dark lines of all of it lie under all that is
   * written. */
  number(
    text: string | number,
    pen: Figured,
    x: number,
    y: number,
    color: number,
    first = '',
  ): void {
    const { over, under } = this.pens[pen];
    const { even }: Look = PENS[pen];
    const cell = EVEN * highOf(pen, this.how.low);
    const all = typeof text === 'number' ? written(text) : text;
    for (const marks of under.size ? [under, over] : [over]) {
      const tone = marks === under ? 0xffffffff : color;
      let at = x;
      if (first) {
        this.signs.stamp(marks.get(first)!, at, y, tone);
        at += marks.get(first)!.on;
      }
      for (let i = 0; i < all.length; i++) {
        const p = marks.get(all[i]!)!;
        const wide = even && isFigure(all[i]!) ? cell : p.on;
        this.signs.stamp(p, at + (wide - p.on) / 2, y, tone);
        at += wide;
      }
    }
  }

  /** Words with numbers in them that count, from there on and standing on that line; how far that goes.
   * The words alone are on the sheet, or each number would be painted anew. */
  says(text: string, pen: Figured, x: number, y: number, color: string): number {
    let at = x;
    for (const part of parted(text)) {
      if (isFigure(part[0]!)) {
        this.number(part, pen, at, y, tint(color));
        at += this.broad(part, pen);
        continue;
      }
      const p = this.word(part, pen, color);
      this.signs.stamp(p, at, y);
      at += p.on;
    }
    return at - x;
  }

  /** How broad that is. */
  spans(text: string, pen: Figured, color: string): number {
    let wide = 0;
    for (const part of parted(text))
      wide += isFigure(part[0]!) ? this.broad(part, pen) : this.word(part, pen, color).on;
    return wide;
  }
}
