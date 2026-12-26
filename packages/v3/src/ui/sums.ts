import type { Game } from '../game/game';
import { CHAINS } from '../game/chains';
import { GARAGE, MAKES } from '../game/garage';
import type { Kind } from '../game/sums';
import type { Spot } from '../game/view';
import { sq } from '../engine/exact';
import type { Clear } from './clear';
import { highOf, STANDS, tint, WHITE, YELLOW, type Ink, type Print } from './ink';
import { NAVY } from './map';

/** Where each of them stands beside the vehicle: how far to the side of it it begins, and how far
 * over its top, by the lesser side of the page. What is ahead of the vehicle stays to be seen. */
const PLACES: Readonly<Record<Kind, readonly [side: number, up: number]>> = {
  got: [0.13, 0.12],
  lost: [-0.13, 0.12],
  home: [-0.13, 0.12],
};
/** From how few on it is said at all, and how many it takes to be as big as it gets. */
const LEAST = 10;
const GROWS = { from: 0.6, to: 1.05, by: 420 } as const;
/** A number that goes up beats: so many seconds of the game's own time between two of them at the least,
 * how long one is and what part of that it swells in, and by how much. */
const BEATS = { every: 0.13, lasts: 0.18, swells: 0.3, by: 0.22 } as const;
/** What is done with goes up so far, and is gone after so long. */
const GOES = { up: 34, lasts: 0.46 } as const;
/** What each of them is written in, and what is somebody else's or was one's own already. */
const COLORS = { got: YELLOW, lost: '#ff5a4a', home: '#8dff7a', stole: '#ff9dd0', back: '#8dff7a' };
const TINTS = Object.fromEntries(
  Object.entries(COLORS).map(([is, color]) => [is, tint(color)]),
) as Record<keyof typeof COLORS, number>;
/** What it may say under one, and in which of those colours it is written then. */
const WORDS = {
  HOME: 'home',
  STOLEN: 'stole',
  RAID: 'stole',
  'GOT BACK': 'back',
} as const;
type Word = keyof typeof WORDS;

/** How much bigger than it is something looks that has beaten so long ago. */
function swells(ago: number): number {
  const t = ago / BEATS.lasts;
  if (!(t >= 0 && t < 1)) return 1;
  return 1 + BEATS.by * (t < BEATS.swells ? t / BEATS.swells : (1 - t) / (1 - BEATS.swells));
}

/** What stands somewhere, and goes up from there as it is done. */
class Rises {
  /** Where on the page it is, or was last. */
  x = 0;
  y = 0;
  /** Since when it is gone, in the game's own time. */
  private gone = -Infinity;
  private there = false;

  /** Whether it is to be seen: `on`, or on its way up. Whatever is put after this is. */
  shows(ink: Ink, on: boolean): boolean {
    if (this.there && !on) this.gone = ink.time;
    this.there = on;
    return on || this.left(ink) > 0;
  }

  private left(ink: Ink): number {
    const ago = (ink.time - this.gone) / GOES.lasts;
    return ago >= 0 && ago < 1 ? sq(1 - ago) : 0;
  }

  /** What is put next stands there, so big, and `much` of it is to be seen; so far aside of there. */
  at(ink: Ink, size: number, much = 1, aside = 0): void {
    const left = this.there ? 1 : this.left(ink);
    const { x, y } = this;
    ink.signs.at(x + aside * ink.big, y - GOES.up * (1 - left), size * ink.big, 0, left * much);
  }
}

/** A number that counts, goes up into the air as it is done, and is gone. */
class Count {
  private readonly place = new Rises();
  /** When it last beat, in the game's own time. */
  private beats = -Infinity;
  /** What it says, and what is written under that. */
  private n = 0;
  private word: Print | null = null;
  private color = 0;
  private size = 1;
  /** Down to where on the page it goes, 0 while it is not there. */
  under = 0;
  /** How wide it is by itself, before it is made bigger or smaller. */
  private wide = 0;

  constructor(
    private readonly kind: Kind,
    private readonly ink: Ink,
  ) {}

  /** What it says now. */
  private says(game: Game): void {
    const { kind, ink } = this;
    const { sums } = game.bout!;
    const { n, stolen, back, raided } = sums.all[kind];
    if (n !== this.n) {
      this.n = n;
      if (ink.time >= this.beats + BEATS.every || ink.time < this.beats) this.beats = ink.time;
    }
    this.color = TINTS[kind];
    if (kind === 'lost') {
      // of what is lost it says who has it
      const { taker } = sums;
      this.word = taker ? taken(ink, game.called(taker)) : null;
      return;
    }
    const theirs = stolen + back;
    let word: Word | null = kind === 'home' ? 'HOME' : null;
    if (kind === 'got') {
      if (theirs * 2 > n) word = back > stolen ? 'GOT BACK' : 'STOLEN';
      else if (raided * 2 > n) word = 'RAID';
    }
    this.word = word && ink.word(word, 'word', COLORS[WORDS[word]]);
    if (word) this.color = TINTS[WORDS[word]];
  }

  /** Beside the vehicle that is there on the page, and never in the words that go down so `low`. Whatever
   * goes about over the picture keeps off it. `all`: also what need not be as new as the picture. */
  draw(
    game: Game,
    tops: Clear,
    x: number,
    y: number,
    page: number,
    low: number,
    all: boolean,
  ): void {
    const { sums } = game.bout!;
    const { ink, place } = this;
    const { n } = sums.all[this.kind];
    const on = sums.on(this.kind) && n >= LEAST;
    const comes = on && this.under === 0;
    this.under = 0;
    if (!place.shows(ink, on)) return;
    if (on) {
      // nobody reads sixty numbers a second
      if (all || comes) this.says(game);
      const [side, up] = PLACES[this.kind];
      this.size = GROWS.from + (GROWS.to - GROWS.from) * Math.min(1, n / GROWS.by);
      const half = (this.word ? 24 : 17) * this.size;
      place.x = x + side * page;
      place.y = Math.max(70, low + half, y - up * page);
      this.under = place.y + half;
    }
    place.at(ink, this.size * swells(ink.time - this.beats));
    this.writes();
    if (!on) return;
    const [wide, high] = [(this.wide / 2) * this.size * ink.big, (this.under - place.y) * ink.big];
    const middle = place.x + (this.kind === 'got' ? wide : -wide);
    tops.marks.push(middle, place.y + high, wide, high * 2);
  }

  /** Right of there or left of it, its middle as high as that. */
  private writes(): void {
    const { ink, word, n, color, kind } = this;
    const first = kind === 'lost' ? '\u2212' : '+';
    const broad = ink.broad(n, 'count', first);
    const wide = (this.wide = Math.max(broad, word?.on ?? 0));
    const x = kind === 'got' ? 0 : -wide;
    const [high, small] = [highOf('count'), word ? highOf('word') : 0];
    const top = -(high + small) / 2;
    if (word) ink.signs.stamp(word, x + (wide - word.on) / 2, top + high + STANDS * small);
    ink.number(n, 'count', x + (wide - broad) / 2, top + STANDS * high, color, first);
  }
}

/** The name of somebody who has what was one's own. */
const taken = (ink: Ink, name: string): Print => ink.word(name, 'word', COLORS.lost);

/** Where it says how many times as much the next smash is worth, as those of the counts, and how far
 * under that: `below` the words there, if something comes to the vehicle just now; and the bar under it
 * that says how long there is for the next one. */
const CHAIN = { side: 0.13, up: 0.12, under: 34, below: 26, wide: 44, high: 7, edge: 2 } as const;
/** From what part of the time for the next one on it blinks, how often a second, and how much of it is
 * there in between. */
const SOON = { from: 0.35, every: 1.8, least: 0.45 } as const;
const [plain, most, navy] = [WHITE, '#ffb02e', NAVY].map((c) => tint(c)) as [
  number,
  number,
  number,
];

/** How many times as much what one smashes is worth, and how long one has for the next one. */
class Chained {
  private readonly place = new Rises();
  /** How many smashes it is by now, when the last one was, and what it says. */
  private length = 0;
  private beats = -Infinity;
  private n = 1;
  private left = 0;

  constructor(private readonly ink: Ink) {}

  /** Under what comes to the vehicle, down to where that goes (0: nothing does). */
  draw(game: Game, x: number, y: number, page: number, low: number, under: number): void {
    const { ink, place } = this;
    const { me } = game;
    const { chains, over } = game.bout!;
    const who = game.who(me);
    const now = chains.now(who);
    const on = now > 1 && me.alive && !over;
    if (!place.shows(ink, on)) return;
    if (on) {
      this.n = now;
      this.left = chains.left(who);
      const length = chains.length(who);
      if (length !== this.length) this.beats = ink.time;
      this.length = length;
      place.x = x + CHAIN.side * page;
      place.y = under
        ? under + CHAIN.below
        : Math.max(70, low + 17, y - CHAIN.up * page) + CHAIN.under;
    }
    const blinks = on && this.left < SOON.from && (ink.time * SOON.every) % 1 > 0.5;
    this.writes(blinks ? SOON.least : 1);
  }

  private writes(much: number): void {
    const { ink, n } = this;
    const { wide, high, edge } = CHAIN;
    const color = n === CHAINS.most ? most : plain;
    const tall = highOf('chain');
    const broad = ink.broad(n, 'chain', '\u00d7');
    // it beats about its own middle
    this.place.at(ink, swells(ink.time - this.beats), much, Math.max(broad, wide) / 2);
    const top = -(tall + edge + high) / 2;
    const bar = top + tall + edge;
    ink.number(n, 'chain', -broad / 2, top + STANDS * tall, color, '\u00d7');
    ink.signs.box(-wide / 2, bar, wide, high, 0, navy);
    const left = (wide - edge * 2) * this.left;
    ink.signs.box(-wide / 2 + edge, bar + edge, left, high - edge * 2, 0, color);
  }
}

/** What comes to the vehicle here, goes from it and goes home, beside it, for as long as it does. */
export class Counts {
  private readonly all: readonly Count[];
  private readonly chain: Chained;

  constructor(
    private readonly game: Game,
    private readonly ink: Ink,
    private readonly tops: Clear,
  ) {
    this.all = (['got', 'lost', 'home'] as const).map((k) => new Count(k, ink));
    this.chain = new Chained(ink);
    for (const [word, is] of Object.entries(WORDS)) ink.word(word, 'word', COLORS[is]);
    this.knows(MAKES.map((make) => GARAGE[make].dog));
  }

  /** These may have what was one's own: their names are written before that. */
  knows(names: Iterable<string>): void {
    for (const name of names) taken(this.ink, name);
  }

  draw(w: number, h: number, spot: Spot, all: boolean): void {
    const { game, tops } = this;
    const { low } = tops;
    const v = game.shown();
    const high = Math.max(v.spec.hull.high, v.load?.box[3] ?? 0);
    const [u, t] = spot(v.x, v.y, v.z + high * 0.7);
    for (const c of this.all) c.draw(game, tops, u * w, t * h, Math.min(w, h), low, all);
    this.chain.draw(game, u * w, t * h, Math.min(w, h), low, this.all[0]!.under);
  }
}
