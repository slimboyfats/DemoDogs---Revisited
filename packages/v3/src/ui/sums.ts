import type { Game } from '../game/game';
import { CHAINS } from '../game/chains';
import type { Kind } from '../game/sums';
import { el, shows } from './dom';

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
/** Milliseconds between two beats of a number that goes up. */
const BEATS = 110;

/** A number that counts, goes up into the air as it is done, and is gone. */
class Count {
  readonly box = el('b');
  private readonly beat = el('span');
  private readonly n = el('i');
  private readonly word = el('small');
  private next = 0;
  private there = false;

  constructor(private readonly kind: Kind) {
    this.box.className = kind;
    this.beat.append(this.n, this.word);
    this.box.append(this.beat);
  }

  private readonly has = shows<number>((now) => {
    this.n.textContent = `${this.kind === 'lost' ? '\u2212' : '+'}${now}`;
    const t = performance.now();
    if (t < this.next) return;
    this.next = t + BEATS;
    this.beat.classList.remove('up');
    void this.beat.offsetWidth;
    this.beat.classList.add('up');
  });
  private readonly says = shows<string>((now) => {
    this.word.textContent = now;
    this.box.classList.toggle('stole', now === 'STOLEN' || now === 'RAID');
    this.box.classList.toggle('back', now === 'GOT BACK');
  });

  /** Down to where on the page it goes, 0 while it is not there. */
  under = 0;

  /** Beside the vehicle that is there on the page, and never in the words that go down so `low`. */
  draw(game: Game, x: number, y: number, page: number, low: number): void {
    const { sums } = game.bout!;
    const { n, stolen, back, raided } = sums.all[this.kind];
    const on = sums.on(this.kind) && n >= LEAST;
    if (on !== this.there) {
      this.there = on;
      this.box.classList.toggle('on', on);
    }
    this.under = 0;
    if (!on) return;
    this.has(n);
    const theirs = stolen + back;
    const says = back > stolen ? 'GOT BACK' : 'STOLEN';
    const from = theirs * 2 > n ? says : raided * 2 > n ? 'RAID' : '';
    // of what is lost it says who has it
    const { taker } = sums;
    const by = taker ? game.called(taker) : '';
    this.says({ home: 'HOME', got: from, lost: by }[this.kind]);
    const [side, up] = PLACES[this.kind];
    const size = GROWS.from + (GROWS.to - GROWS.from) * Math.min(1, n / GROWS.by);
    const half = (this.word.textContent ? 24 : 17) * size;
    const [px, py] = [x + side * page, Math.max(70, low + half, y - up * page)];
    this.under = py + half;
    this.box.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) scale(${size.toFixed(2)})`;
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
    this.n.textContent = `\u00d7${now}`;
    this.box.classList.toggle('most', now === CHAINS.most);
  });
  private readonly goes = shows<number>(() => {
    this.beat.classList.remove('up');
    void this.beat.offsetWidth;
    this.beat.classList.add('up');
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
    if (!on) return;
    this.has(now);
    this.goes(chains.length(who));
    const left = chains.left(who);
    this.soon(left < SOON);
    this.bar.style.transform = `scaleX(${left.toFixed(3)})`;
    const py = under
      ? under + CHAIN.below
      : Math.max(70, low + 17, y - CHAIN.up * page) + CHAIN.under;
    this.box.style.transform = `translate(${(x + CHAIN.side * page).toFixed(1)}px, ${py.toFixed(1)}px)`;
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

  draw(w: number, h: number, low: number): void {
    const { game } = this;
    const v = game.shown();
    const high = Math.max(v.spec.hull.high, v.load?.box[3] ?? 0);
    const [u, t] = game.view.spot(v.x, v.y, v.z + high * 0.7);
    for (const c of this.all) c.draw(game, u * w, t * h, Math.min(w, h), low);
    this.chain.draw(game, u * w, t * h, Math.min(w, h), low, this.all[0]!.under);
  }
}
