import type { Bout } from '../game/bout';
import { GARAGE } from '../game/garage';
import { nth, type Game } from '../game/game';
import type { Vehicle } from '../game/vehicle';
import type { Clear } from './clear';
import { $, shows } from './dom';
import { highOf, MARKS, tint, WHITE, YELLOW, type Ink, type Print } from './ink';
import { NAVY } from './map';
import { atStake, toNext, type AtStake } from './stakes';

/** How wide and high the cube is before the number, on a screen that is high enough and on a low one, and
 * how far from there the number is. */
const PILE = { high: [23, 25], low: [20, 22], gap: 5 } as const;
/** How far down a line the letters stand that are in the middle of it, by how high they are. */
const DOWN = 0.3425;
/** The number swells and is green for a moment as it goes up by more than `least`: how long that takes,
 * from when to when in it it is green, how big it gets, after what part of it, and how often. */
const SWELLS = {
  least: 5,
  long: 0.45,
  green: [0.08, 0.71],
  big: 1.35,
  at: 0.3,
  again: 0.46,
} as const;
/** What is at stake stands in a chip under that: how much room there is about the words and how round it
 * is; and as it comes it is there after so long. */
const CHIP = { side: 7, high: 20, round: 8, comes: 0.12 } as const;
/** The first few where everyone is for themselves: how many of them, how wide and high each one's line is
 * and how far from one another they are; where in it the place, the name and (from the right) the number
 * stand; and the crown behind a name. */
const LIST = {
  ...{ best: 3, wide: 138, high: 16.65, gap: 2, round: 4, edge: 4 },
  ...{ place: 9, name: 24, right: 7 },
  /** How wide and high that is, and how far behind it. */
  crown: { wide: 14, high: 9, after: 4 },
} as const;

const PINK = '#ff2f7e';
const [white, yellow, pink, green, rest, dark] = [
  ...[WHITE, YELLOW, PINK, '#7dff6b'].map((c) => tint(c)),
  tint('#0b1734', 0.55),
  tint('#14264f', 0.62),
] as [number, number, number, number, number, number];
/** The line under the number: how much there is on the way to the next lot that pays more, and what is
 * left of it; the chip, and the letters in it. */
const STAKES: Readonly<
  Record<AtStake['is'], { has: number; rest: number; chip: number; ink: string }>
> = {
  '': { has: yellow, rest, chip: tint('#14264f', 0.85), ink: WHITE },
  gold: { has: white, rest: yellow, chip: yellow, ink: NAVY },
  full: { has: pink, rest: pink, chip: pink, ink: WHITE },
};

/** A line on the list. */
interface Row {
  readonly place: string;
  readonly name: Print;
  readonly n: number;
  readonly color: number;
  readonly mine: boolean;
  readonly leads: boolean;
}

/**
 * What one carries oneself, how much more pays more, and what is at stake just now; and where everyone is
 * for themselves the list of who has the most. It counts all the while, so it is a part of the picture:
 * the page only says where (`#haul` and what is in it), and has what is won or can be under it.
 */
export class Haul {
  private n = 0;
  private part = 0;
  private stake: AtStake = { says: '', is: '' };
  private rows: readonly Row[] = [];
  /** When it last swelled, and when what is at stake came, in the game's own time. */
  private swells = -9;
  private comes = -9;
  private readonly chip = $('#stake');

  constructor(
    private readonly game: Game,
    private readonly ink: Ink,
    private readonly tops: Clear,
  ) {}

  /** There is room for it on the page while there is something. */
  private readonly told = shows<boolean>((now) => {
    this.chip.hidden = !now;
  });

  begins(bout: Bout): void {
    [this.n, this.part, this.swells, this.comes] = [0, 0, -9, -9];
    this.stake = { says: '', is: '' };
    this.told(false);
    this.rows = [];
    $('#ladder').hidden = bout.teams;
    this.stands(bout);
  }

  /** What there is to be read. Nobody reads more than some of that a second. */
  stands(bout: Bout): void {
    const { game, ink } = this;
    const { me } = game;
    // each for themselves what held stays theirs while they are gone, and what they had when it was over
    const has = me.alive || !bout.teams ? (me.load?.n ?? 0) : 0;
    const n = bout.over && !bout.teams ? bout.score(me.team) : has;
    if (n > this.n + SWELLS.least && ink.time > this.swells + SWELLS.again) this.swells = ink.time;
    this.n = n;
    this.part = toNext(bout, has);
    const stake = atStake(game, bout, nth);
    if (stake.says && !this.stake.says) this.comes = ink.time;
    this.stake = stake;
    this.told(stake.says !== '');
    if (!bout.teams) this.rows = this.ladder(bout);
  }

  /** The first few, and whoever is here. Those who have as much as one another share a place: nobody
   * is last before it has begun. */
  private ladder(bout: Bout): Row[] {
    const { game, ink } = this;
    const { order } = bout;
    return order
      .map((k, i) => ({ v: game.vehicles[k]!, k, i }))
      .filter(({ v, i }) => i < LIST.best || v === game.me)
      .map(({ v, k }) => {
        const mine = v === game.me;
        return {
          place: String(1 + order.findIndex((o) => bout.score(o) === bout.score(k))),
          name: ink.word(game.called(v), 'name', mine ? NAVY : WHITE),
          n: bout.score(k),
          color: tint(GARAGE[v.name].color),
          mine,
          leads: this.leads(v),
        };
      });
  }

  /** Whether somebody has more points in the cup than all the others: that is whom to rob. */
  leads(v: Vehicle): boolean {
    const { bout, heat } = this.game;
    return bout?.teams === false && heat?.field[0] === v.name;
  }

  /** Once a picture. */
  draw(): void {
    const { tops } = this;
    const at = tops.of('#haul');
    if (!at) return;
    // names keep off all of it
    tops.spans('#haul', at.left, Math.max(this.pile(), this.stakes(), this.list()));
  }

  /** Each of these says how far to the right it goes. */
  private pile(): number {
    const { ink, tops, n, part } = this;
    const { signs, big, low, time } = ink;
    const [at, line] = [tops.of('#pile'), tops.of('#room')];
    if (!at || !line) return 0;
    const [cube, tall] = PILE[low ? 'low' : 'high'];
    signs.at(at.left, at.top, big);
    signs.stamp(ink.cube, 0, 0);
    const x = cube + PILE.gap;
    const k = (time - this.swells) / SWELLS.long;
    const on = k > 0 && k < 1;
    let size = 1;
    if (on) {
      const up = k < SWELLS.at ? k / SWELLS.at : (1 - k) / (1 - SWELLS.at);
      size += (SWELLS.big - 1) * up * up * (3 - 2 * up);
    }
    const broad = ink.broad(n, 'pile');
    // it swells about its own middle
    signs.at(at.left + (x + broad / 2) * big, at.top + (tall / 2) * big, size * big);
    const color = on && k >= SWELLS.green[0] && k < SWELLS.green[1] ? green : white;
    ink.number(n, 'pile', -broad / 2, DOWN * highOf('pile', low), color);
    // where rounds are easy to follow no lot pays more than another, so there is nothing to fill up to
    if (this.game.calms) return at.left + (x + broad) * big;
    // its ends are round, and so is that of what there is of it
    const [wide, thick] = [(line.right - line.left) / big, (line.bottom - line.top) / big];
    const { has, rest: left } = STAKES[this.stake.is];
    signs.at(line.left, line.top, big);
    signs.box(0, 0, wide, thick, thick / 2, left);
    const much = wide * part;
    if (much > 0) signs.box(0, 0, much, thick, Math.min(thick, much) / 2, has);
    return Math.max(line.right, at.left + (x + broad) * big);
  }

  private stakes(): number {
    const { ink, tops, stake } = this;
    const at = tops.of('#stake');
    if (!stake.says || !at) return 0;
    const { chip, ink: color } = STAKES[stake.is];
    const { signs, big, time } = ink;
    const there = Math.max(0, Math.min(1, (time - this.comes) / CHIP.comes));
    const { side, high, round } = CHIP;
    const wide = ink.spans(stake.says, 'chip', color) + side * 2;
    signs.at(at.left, at.top, big, 0, there);
    signs.box(0, 0, wide, high, round, chip);
    ink.says(stake.says, 'chip', side, high / 2 + DOWN * highOf('chip'), color);
    return at.left + wide * big;
  }

  private list(): number {
    const { ink, tops, rows } = this;
    const at = tops.of('#ladder');
    if (!at) return 0;
    const { signs, big, crown } = ink;
    const { wide, high, gap, round, edge } = LIST;
    signs.at(at.left, at.top, big);
    const base = high / 2 + DOWN * highOf('name');
    rows.forEach(({ place, name, n, color, mine, leads }, i) => {
      const y = i * (high + gap);
      const tone = mine ? tint(NAVY) : white;
      signs.box(0, y, wide, high, round, mine ? yellow : dark);
      signs.box(0, y, edge, high, edge / 2, color);
      ink.number(place, 'name', LIST.place, y + base, tone);
      signs.stamp(name, LIST.name, y + base);
      if (leads) {
        const { wide: w, high: h, after } = LIST.crown;
        const x = LIST.name + name.on + after + w / 2;
        signs.stamp(crown, x, y + base - h / 2, mine ? tone : yellow, w / MARKS.crown);
      }
      ink.number(n, 'name', wide - LIST.right - ink.broad(n, 'name'), y + base, tone);
    });
    return at.right;
  }
}
