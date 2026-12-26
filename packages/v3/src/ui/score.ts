import { TEAMS, type Bout } from '../game/bout';
import type { Clear } from './clear';
import { highOf, MARKS, tint, WHITE, YELLOW, type Ink, type Print } from './ink';

/** The two halves and the clock between them, in points of the page: how high, and how wide each is at
 * the least, on a screen that is high enough and on a low one. */
const PARTS = { high: [32, 74], low: [27, 62] } as const;
/** What is left free beside what stands in one, at the side that leans and at the other one; by how much
 * that one leans; and how far the crown is from the number. */
const ROOM = { outer: 17, inner: 10, leans: 9, crown: 5, twice: 5 } as const;
/** How high the crown is. */
const CROWN = 12;
/** How far down a line the letters stand that are in the middle of it, by how high they are. */
const DOWN = 0.3425;
/** Who leads is seen and need not be read: the half of whoever does gets bigger and the other one
 * smaller, by so much once they are ahead by such a part (`by`) of all there is at home, or of `from`
 * cubes while that is less. And one of them has a crown, who has to be ahead by so many cubes and such a
 * part, or it would go to and fro. */
const LEADS = { grows: 0.15, shrinks: 0.24, by: 0.35, from: 3000, least: 20, part: 0.01 } as const;
/** How fast a half gets to its size, and how soon it is at rest there: it goes a little past it. */
const SPRING = { pull: 260, holds: 15 } as const;
/** What one sees of a half for a moment: how many seconds that is, after what part of them there is most
 * of it, and how much lighter and bigger it is then. Cubes come in one after another: a flash now and
 * then says as much, and a red one that some go. */
const FLASH = {
  up: { long: 0.4, at: 0.25, light: 1.45, big: 1 },
  down: { long: 0.4, at: 0.25, light: 1, big: 1.12 },
  takes: { long: 0.55, at: 0.3, light: 1.6, big: 1.35 },
} as const;
type Flash = keyof typeof FLASH;
const AGAIN = 0.42;
/** How many were taken out of one's own planet is said by a number beside its count, and by nothing else
 * where rounds are easy to follow (`Game.calms`): from so many cubes on, all that goes within `joins`
 * seconds of the last as one, and it stands there for `lasts`. It comes with a hop and goes softly. */
const LOST = { least: 150, joins: 1.2, lasts: 2.6, hops: 0.16, big: 1.35, fades: 0.35 } as const;
/** What goes on just now, and will be over in a moment, beside it or under it: a tab with a line that
 * runs out. */
const TAB = {
  high: 26,
  side: 10,
  round: 7,
  line: 4,
  by: 6,
  crown: 16,
  under: 4,
  aside: 19,
} as const;
const [dark, white, yellow, red] = [
  tint('#0b1734', 0.85),
  ...['#ffffff', YELLOW, '#ff3b30'].map((c) => tint(c)),
] as [number, number, number, number];
const INK = '#14213f';
const MINUS = '\u2212';
const out = tint('#e0331f');

const minutes = (s: number): string => {
  const t = Math.ceil(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
/** With a comma after each three figures. Asked for that way of writing, the browser first has to read
 * all it knows about numbers, right in the first picture of a round. */
const thousands = (n: number): string => String(n).replace(/\B(?=(\d{3})+$)/g, ',');

/** A colour so many times as light. */
function lit(color: number, k: number): number {
  if (k === 1) return color;
  const of = (by: number): number => Math.min(255, Math.round(((color >>> by) & 255) * k)) << by;
  return ((color & 0xff000000) | of(16) | of(8) | of(0)) >>> 0;
}
/** From one colour to another one. */
function mixed(a: number, b: number, k: number): number {
  const of = (by: number): number => {
    const [from, to] = [(a >>> by) & 255, (b >>> by) & 255];
    return Math.round(from + (to - from) * k) << by;
  };
  return ((a & 0xff000000) | of(16) | of(8) | of(0)) >>> 0;
}

/** One of the two halves: what a side has. */
class Half {
  private n = 0;
  private says = '0';
  color = white;
  /** Since when each of them goes on, in the game's own time. */
  private readonly since: Record<Flash, number> = { up: -9, down: -9, takes: -9 };
  private next = 0;
  /** How many went from it one lot after another, and when the last of them did. */
  private less = 0;
  private went = -9;
  /** How big it is, how fast it grows, and how big it is to be. */
  private size = 1;
  private speed = 0;
  aim = 1;
  crown = false;

  /** Nothing of the round before is left. */
  begins(color: number): void {
    this.color = color;
    [this.n, this.says, this.next, this.less, this.went] = [0, '0', 0, 0, -9];
    Object.assign(this.since, { up: -9, down: -9, takes: -9 });
    [this.size, this.speed, this.aim, this.crown] = [1, 0, 1, false];
  }

  has(n: number, time: number): void {
    const before = this.n;
    if (n === before) return;
    this.n = n;
    this.says = thousands(n);
    // (all of it goes only as another round begins)
    if (n && n < before) {
      this.less = (time - this.went < LOST.joins ? this.less : 0) + before - n;
      this.went = time;
    }
    if (!n || time < this.next) return;
    this.next = time + AGAIN;
    this.since[n > before ? 'up' : 'down'] = time;
  }

  /** How many went just now, if they are worth telling of, and for how long that has been said. */
  lost(time: number): readonly [n: number, since: number] {
    const since = time - this.went;
    return [this.less >= LOST.least && since < LOST.lasts ? this.less : 0, since];
  }

  /** Whether it has the crown now; `first`: nobody had it before. */
  leads(is: boolean, first: boolean, time: number): void {
    if (is && !this.crown && !first) this.since.takes = time;
    this.crown = is;
  }

  /** How much there is of one of them now, 0 to 1. */
  private flash(is: Flash, time: number): number {
    const { long, at } = FLASH[is];
    const k = (time - this.since[is]) / long;
    if (!(k > 0 && k < 1)) return 0;
    const p = k < at ? k / at : (1 - k) / (1 - at);
    return p * p * (3 - 2 * p);
  }

  grows(dt: number): void {
    if (dt <= 0 || dt > 0.1) [this.size, this.speed] = [this.aim, 0];
    else {
      this.speed += (SPRING.pull * (this.aim - this.size) - SPRING.holds * this.speed) * dt;
      this.size += this.speed * dt;
    }
  }

  wide(ink: Ink, least: number): number {
    const crown = this.crown ? MARKS.crown + ROOM.crown : 0;
    return Math.max(least, ROOM.outer + ROOM.inner + crown + ink.broad(this.says, 'side'));
  }

  /** Its upper corner beside the clock is there, and it lies to the left of that (-1) or to the right:
   * away from there it grows. */
  draw(ink: Ink, x: number, y: number, to: -1 | 1, wide: number, high: number): void {
    const { time, signs, low } = ink;
    const [up, down, takes] = (['up', 'down', 'takes'] as const).map((is) =>
      this.flash(is, time),
    ) as [number, number, number];
    const light = 1 + Math.max((FLASH.up.light - 1) * up, (FLASH.takes.light - 1) * takes);
    const big = 1 + Math.max((FLASH.down.big - 1) * down, (FLASH.takes.big - 1) * takes);
    signs.at(x, y, this.size * big * ink.big);
    const left = to < 0 ? -wide : 0;
    const [l, r] = to < 0 ? [ROOM.leans, 0] : [0, ROOM.leans];
    const color = down ? mixed(this.color, red, down) : this.color;
    signs.leans(left, 0, wide, high, l, r, lit(color, light));
    const broad = ink.broad(this.says, 'side');
    const crown = this.crown ? MARKS.crown + ROOM.crown : 0;
    const [from, room] = [left + (to < 0 ? ROOM.outer : ROOM.inner), ROOM.outer + ROOM.inner];
    let at = from + (wide - room - broad - crown) / 2;
    const base = high / 2 + DOWN * highOf('side', low);
    if (crown) {
      // it stands on the same line as the figures
      signs.stamp(ink.crown, at + MARKS.crown / 2, base - CROWN / 2, white);
      at += crown;
    }
    ink.number(this.says, 'side', at, base, white);
  }
}

/**
 * The board at the top of a round: what both sides have, one's own on the left, how long it goes on, and
 * what goes on just now that does not in every round. It is a part of the picture, as it changes all the
 * while: as a part of the page it had the browser at work in nearly every picture.
 */
export class Score {
  private readonly halves = [new Half(), new Half()] as const;
  private clock = '0:00';
  private late = false;
  private twist: Print | null = null;
  private left = 0;
  /** Which of the two has the crown, and when it was last seen to. */
  private first = -1;
  private last = 0;
  /** Whether it says how many were taken out of one's own planet. */
  private loses = false;
  private readonly twice: Print;

  constructor(
    private readonly ink: Ink,
    private readonly tops: Clear,
  ) {
    this.twice = ink.word('\u00d72', 'twice', WHITE);
  }

  begins(bout: Bout, team: number, loses: boolean): void {
    this.loses = loses && bout.teams;
    for (const [i, h] of this.halves.entries())
      h.begins(tint(TEAMS[i ? 1 - team : team]?.color ?? WHITE));
    this.first = -1;
    this.twist = null;
    this.stands(bout, team);
  }

  /** What there is to be read. Nobody reads more than some of that a second. */
  stands(bout: Bout, team: number): void {
    const { time } = this.ink;
    // the clock stands still in the last run: it says how long that goes on
    const { run } = bout.finish;
    this.clock = run < 0 ? minutes(bout.left) : `+${Math.ceil(run)}`;
    this.late = bout.late;
    const { name } = bout.twists;
    this.twist = name ? this.ink.word(name, 'twist', INK) : null;
    if (bout.twists.on) this.left = bout.twists.part;
    if (!bout.teams) return;
    const [a, b] = [bout.score(team), bout.score(1 - team)];
    const by = (a - b) / Math.max(LEADS.from, a + b) / LEADS.by;
    const k = Math.max(-1, Math.min(1, by));
    const before = this.first;
    if (Math.abs(a - b) > Math.max(LEADS.least, (a + b) * LEADS.part)) this.first = a > b ? 0 : 1;
    this.halves.forEach((h, i) => {
      h.has(i ? b : a, time);
      const more = i ? -k : k;
      h.aim = 1 + more * (more > 0 ? LEADS.grows : LEADS.shrinks);
      h.leads(i === this.first, before < 0, time);
    });
  }

  /** Once a picture. */
  draw(bout: Bout): void {
    const { ink, tops, halves } = this;
    const at = tops.of('#score');
    if (!at) return;
    const { signs, big, low, time } = ink;
    const [high, least] = PARTS[low ? 'low' : 'high'];
    const dt = time - this.last;
    this.last = time;
    const twice = this.late && bout.teams ? ROOM.twice + this.twice.on : 0;
    const says = ink.broad(this.clock, 'clock') + twice;
    const sides = bout.teams ? 0 : ROOM.leans * 2;
    const mid = Math.max(least, says + sides + 8);
    const wide = halves.map((h) => (bout.teams ? h.wide(ink, least) : 0)) as [number, number];
    const all = wide[0] + mid + wide[1];
    let x = (at.left + at.right) / 2 - (all / 2) * big;
    const from = x;
    x += wide[0] * big;
    if (bout.teams)
      for (const [i, h] of halves.entries()) {
        h.grows(dt);
        h.draw(ink, i ? x + mid * big : x, at.top, i ? 1 : -1, wide[i]!, high);
      }
    signs.at(x, at.top, big);
    const lean = bout.teams ? 0 : ROOM.leans;
    signs.leans(0, 0, mid, high, lean, lean, dark);
    const base = high / 2 + DOWN * highOf('clock', low);
    const begin = (mid - says) / 2;
    ink.number(this.clock, 'clock', begin, base, this.late ? yellow : white);
    if (twice) signs.stamp(this.twice, begin + says - this.twice.on, base);
    this.tab(from, from + all * big, at.top, high);
    if (this.loses) this.lost(from, from + all * big, at.top, high);
    // names keep off all of that
    tops.spans('#score', from, from + all * big);
  }

  /** How many were just taken out of one's own planet: left of it, or under it where the page is higher
   * than wide, beside what goes on just now. */
  private lost(left: number, right: number, top: number, high: number): void {
    const { ink } = this;
    const { signs, big, time } = ink;
    const [n, since] = this.halves[0].lost(time);
    if (!n) return;
    const [text, base] = [String(n), TAB.high / 2 + DOWN * highOf('price')];
    const wide = ink.broad(text, 'price', MINUS) + TAB.side * 2;
    const hop = 1 + (LOST.big - 1) * Math.max(0, 1 - since / LOST.hops);
    const much = Math.min(1, (LOST.lasts - since) / LOST.fades);
    const under = innerHeight > innerWidth;
    const beside = this.twist ? (this.twist.on + wide) / 2 + TAB.side + TAB.by : 0;
    const x = under
      ? (left + right) / 2 + (TAB.aside + beside) * big
      : left - (TAB.by + TAB.crown + wide / 2) * big;
    // it hops about its own middle
    signs.at(x, top + (under ? high + TAB.under : 0) * big, big * hop, 0, much);
    const over = under ? 0 : TAB.round;
    signs.box(-wide / 2, -over, wide, TAB.high + over, TAB.round, red);
    ink.number(text, 'price', TAB.side - wide / 2, base, white, MINUS);
  }

  /** What goes on just now: right of it, or under it where the page is higher than wide. */
  private tab(left: number, right: number, top: number, high: number): void {
    const { twist, ink } = this;
    if (!twist) return;
    const { signs, big } = ink;
    const wide = twist.on + TAB.side * 2;
    const under = innerHeight > innerWidth;
    if (under) {
      const mid = (left + right) / 2 + (TAB.aside - wide / 2) * big;
      signs.at(mid, top + (high + TAB.under) * big, big);
    } else signs.at(right + (TAB.by + (this.first === 1 ? TAB.crown : 0)) * big, top, big);
    // where it hangs from the top of the page only its lower corners are round
    const over = under ? 0 : TAB.round;
    signs.box(0, -over, wide, TAB.high + over, TAB.round, yellow);
    const line = TAB.round / 3;
    signs.box(line, TAB.high - TAB.line, (wide - line * 2) * this.left, TAB.line, 0, out);
    signs.stamp(twist, TAB.side, (TAB.high - 2) / 2 + DOWN * highOf('twist'));
  }
}
