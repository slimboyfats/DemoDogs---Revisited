import { $ } from './dom';

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** What stands at the top of the page all the while, and where else something is drawn into the picture
 * that the styles of the page have a place for. */
const TOPS = ['#haul', '#score', '#map', '#gear'] as const;
const PLACES = [...TOPS, '#pile', '#room', '#stake', '#ladder', '#boost'] as const;
export type Placed = (typeof PLACES)[number];

/**
 * Where on the page there is something. What is read all the while (what one carries, the board, the
 * map, how full the tank is) is drawn into the picture, but the styles of the page say where, for every
 * sort of screen. And what goes about over the picture keeps clear of what stands at the top, or neither
 * can be read.
 *
 * All of that is asked when one of them has got another size, and the page has just been laid out for
 * that: to ask in the middle of a picture has it laid out once more.
 */
export class Clear {
  private readonly all = PLACES.map((q) => [q, $(q)] as const);
  private readonly lines = ['#tip', '#tells'].map((q) => $(q));
  private readonly boxes = new Map<Placed, Readonly<Box>>();
  /** From where to where what is drawn there goes by now, if that is more or less than its place. */
  private readonly drawn = new Map<Placed, { left: number; right: number }>();
  /** Where the words are that are told at the top now. While there are none it says where they would begin,
   * and ends there. */
  readonly words: Readonly<Box> = { left: 0, right: 0, top: 0, bottom: 0 };
  /** The sign that says what something great is worth, if it is told now: its middle and its foot, and
   * how much room it takes to both sides and up. */
  readonly sign = { told: false, x: 0, y: 0, wide: 0, high: 0 };
  /** The same of all marks over somebody that are there now, and of what is counted beside one's own
   * vehicle, one after another. */
  readonly marks: number[] = [];
  private asked = false;

  constructor() {
    const sees = new ResizeObserver(() => this.asks());
    for (const [, e] of this.all) sees.observe(e);
    for (const e of this.lines) sees.observe(e);
    addEventListener('resize', () => this.anew());
  }

  /** Something has got another place. */
  anew(): void {
    this.asked = false;
  }

  /** Once a picture. */
  looks(): void {
    if (!this.asked) this.asks();
  }

  private asks(): void {
    this.asked = true;
    this.boxes.clear();
    for (const [q, e] of this.all) {
      const { left, right, top, bottom, width } = e.getBoundingClientRect();
      if (width > 0) this.boxes.set(q, { left, right, top, bottom });
    }
    const all = this.lines.map((e) => e.getBoundingClientRect());
    // (one that is not on the page is nowhere)
    const there = all.filter(({ top, bottom }) => top || bottom);
    const top = there.length ? Math.min(...there.map((b) => b.top)) : 0;
    const told = there.filter((b) => b.bottom > b.top);
    Object.assign(this.words, {
      ...{ top, bottom: Math.max(top, ...told.map((b) => b.bottom)) },
      left: Math.min(...told.map((b) => b.left)),
      right: Math.max(...told.map((b) => b.right)),
    });
  }

  /** How far down the page there are words now; 0: there are none. */
  get low(): number {
    const { top, bottom } = this.words;
    return bottom > top ? bottom : 0;
  }

  /** How far down the page the words go that something would lie over which is so wide to both sides of a place,
   * and so high over it; 0: over none. */
  read(x: number, y: number, wide: number, high: number): number {
    const { left, right, top, bottom } = this.words;
    if (y <= top || y - high >= bottom || bottom === top) return 0;
    return x + wide > left && x - wide < right ? bottom : 0;
  }

  /** The place of one of them, if it is on the page at all. */
  of(what: Placed): Readonly<Box> | null {
    return this.boxes.get(what) ?? null;
  }

  /** What is drawn there goes from here to there now. */
  spans(what: Placed, left: number, right: number): void {
    const it = this.drawn.get(what);
    if (it) [it.left, it.right] = [left, right];
    else this.drawn.set(what, { left, right });
  }

  /** Whether something that is so wide to both sides of a place, and so high over it, would lie over
   * that sign. */
  signed(x: number, y: number, wide: number, high: number): boolean {
    const { sign } = this;
    if (!sign.told || Math.abs(x - sign.x) >= sign.wide + wide) return false;
    return y > sign.y - sign.high && y - high < sign.y;
  }

  /** How far down the page something that is so wide to both sides, and so high, has its foot if it is not
   * to lie over any of the marks. */
  lifts(x: number, y: number, wide: number, high: number): number {
    const { marks } = this;
    let up = y;
    // over the one it may lie over another
    for (let lies = true; lies;) {
      lies = false;
      for (let i = 0; i < marks.length; i += 4) {
        const foot = marks[i + 1]!;
        const top = foot - marks[i + 3]!;
        if (Math.abs(x - marks[i]!) >= marks[i + 2]! + wide || up <= top || up - high >= foot)
          continue;
        up = top;
        lies = true;
      }
    }
    return up;
  }

  /** Which of those at the top something would lie over that is so wide to both sides of a place, and so
   * high over it. */
  over(x: number, y: number, wide: number, high: number): Readonly<Box> | null {
    for (const q of TOPS) {
      const b = this.boxes.get(q);
      if (!b || y <= b.top || y - high >= b.bottom) continue;
      const { left, right } = this.drawn.get(q) ?? b;
      if (x + wide > left && x - wide < right) return b;
    }
    return null;
  }
}
