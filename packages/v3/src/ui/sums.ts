import type { Game } from '../game/game';
import { CHAINS } from '../game/chains';
import type { Kind } from '../game/sums';
import type { Spot } from '../game/view';
import { again, at, el, says, shows } from './dom';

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
/** A number that goes up beats: so many milliseconds between two of them at the least, how long one is
 * and what part of that it swells in, and by how much. */
const BEATS = { every: 110, lasts: 160, swells: 0.3, by: 0.22 } as const;

/** A number that counts, goes up into the air as it is done, and is gone. */
class Count {
  readonly box = el('b');
  private readonly beat = el('span');
  private readonly n = el('i');
  private readonly word = el('small');
  /** When it last beat, by the page's clock. */
  private beats = -Infinity;
  private there = false;

  constructor(private readonly kind: Kind) {
    this.box.className = kind;
    this.beat.append(this.n, this.word);
    this.box.append(this.beat);
  }

  private readonly has = shows<number>((now) => {
    says(this.n, `${this.kind === 'lost' ? '\u2212' : '+'}${now}`);
    const t = performance.now();
    if (t >= this.beats + BEATS.every) this.beats = t;
  });
  private readonly from = shows<string>((now) => {
    this.tall = now !== '';
    if (now) says(this.word, now);
    this.word.hidden = !now;
    this.box.classList.toggle('stole', now === 'STOLEN' || now === 'RAID');
    this.box.classList.toggle('back', now === 'GOT BACK');
  });

  /** How much bigger than it is it looks, as it beats. It goes with where it is, which is told with
   * every picture anyway: an animation of its own had the page begin a new one nine times a second. */
  private get swells(): number {
    const t = (performance.now() - this.beats) / BEATS.lasts;
    if (t >= 1) return 1;
    return 1 + BEATS.by * (t < BEATS.swells ? t / BEATS.swells : (1 - t) / (1 - BEATS.swells));
  }

  /** Whether there is a word under it. */
  private tall = false;

  /** Down to where on the page it goes, 0 while it is not there. */
  under = 0;

  /** Beside the vehicle that is there on the page, and never in the words that go down so `low`.
   * `all`: also what need not be as new as the picture. */
  draw(game: Game, x: number, y: number, page: number, low: number, all: boolean): void {
    const { sums } = game.bout!;
    const { n, stolen, back, raided } = sums.all[this.kind];
    const on = sums.on(this.kind) && n >= LEAST;
    const comes = on && !this.there;
    if (on !== this.there) {
      this.there = on;
      this.box.classList.toggle('on', on);
    }
    this.under = 0;
    if (!on) return;
    // nobody reads sixty numbers a second
    if (all || comes) {
      this.has(n);
      const theirs = stolen + back;
      const word = back > stolen ? 'GOT BACK' : 'STOLEN';
      const from = theirs * 2 > n ? word : raided * 2 > n ? 'RAID' : '';
      // of what is lost it says who has it
      const { taker } = sums;
      const by = taker ? game.called(taker) : '';
      this.from({ home: 'HOME', got: from, lost: by }[this.kind]);
    }
    const [side, up] = PLACES[this.kind];
    const size = GROWS.from + (GROWS.to - GROWS.from) * Math.min(1, n / GROWS.by);
    const half = (this.tall ? 24 : 17) * size;
    const [px, py] = [x + side * page, Math.max(70, low + half, y - up * page)];
    this.under = py + half;
    const big = (size * this.swells).toFixed(2);
    this.box.style.transform = `translate(${at(px)}, ${at(py)}) scale(${big})`;
  }
}

/** Where it says how many times as much the next smash is worth, as those of the counts, and how far
 * under that: `below` the words there, if something comes to the vehicle just now. */
const CHAIN = { side: 0.13, up: 0.12, under: 34, below: 26 } as const;
/** From what part of the time for the next one on it blinks. */
const SOON = 0.35;

/** How many times as much what one smashes is worth, and how long one has for the next one. */
class Chained {
  readonly box = el('b', '', 'chain');
  private readonly beat = el('span');
  private readonly n = el('i');
  private readonly bar = el('u');
  private readonly there = shows<boolean>((now) => this.box.classList.toggle('on', now));
  private readonly soon = shows<boolean>((now) => this.box.classList.toggle('soon', now));
  private readonly has = shows<number>((now) => {
    says(this.n, `\u00d7${now}`);
    this.box.classList.toggle('most', now === CHAINS.most);
  });
  private readonly goes = shows<number>(() => again(this.beat, 'up'));
  private readonly lasts = shows<string>((now) => {
    this.bar.style.transform = `scaleX(${now})`;
  });

  constructor() {
    this.beat.append(this.n, this.bar);
    this.box.append(this.beat);
  }

  /** Under what comes to the vehicle, down to where that goes (0: nothing does). */
  draw(game: Game, x: number, y: number, page: number, low: number, under: number): void {
    const { me } = game;
    const { chains, over } = game.bout!;
    const who = game.who(me);
    const now = chains.now(who);
    const on = now > 1 && me.alive && !over;
    this.there(on);
    const left = chains.left(who);
    // (nor does it blink any more once it is over: one would see that wherever it was last)
    this.soon(on && left < SOON);
    if (!on) return;
    this.has(now);
    this.goes(chains.length(who));
    // the bar is some forty points wide
    this.lasts(left.toFixed(2));
    const py = under
      ? under + CHAIN.below
      : Math.max(70, low + 17, y - CHAIN.up * page) + CHAIN.under;
    this.box.style.transform = `translate(${at(x + CHAIN.side * page)}, ${at(py)})`;
  }
}

/** What comes to the vehicle here, goes from it and goes home, beside it, for as long as it does. */
export class Counts {
  private readonly all = (['got', 'lost', 'home'] as const).map((k) => new Count(k));
  private readonly chain = new Chained();

  constructor(
    private readonly game: Game,
    box: HTMLElement,
  ) {
    box.append(...this.all.map((c) => c.box), this.chain.box);
  }

  draw(w: number, h: number, low: number, spot: Spot, all: boolean): void {
    const { game } = this;
    const v = game.shown();
    const high = Math.max(v.spec.hull.high, v.load?.box[3] ?? 0);
    const [u, t] = spot(v.x, v.y, v.z + high * 0.7);
    for (const c of this.all) c.draw(game, u * w, t * h, Math.min(w, h), low, all);
    this.chain.draw(game, u * w, t * h, Math.min(w, h), low, this.all[0]!.under);
  }
}
