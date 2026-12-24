import type { Game } from '../game/game';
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
  });

  /** Beside the vehicle that is there on the page, and never in the words that go down so `low`. */
  draw(game: Game, x: number, y: number, page: number, low: number): void {
    const { sums } = game.bout!;
    const { n, stolen, raided } = sums.all[this.kind];
    const on = sums.on(this.kind) && n >= LEAST;
    if (on !== this.there) {
      this.there = on;
      this.box.classList.toggle('on', on);
    }
    if (!on) return;
    this.has(n);
    const from = stolen * 2 > n ? 'STOLEN' : raided * 2 > n ? 'RAID' : '';
    // of what is lost it says who has it
    const { taker } = sums;
    const by = taker ? game.called(taker) : '';
    this.says({ home: 'HOME', got: from, lost: by }[this.kind]);
    const [side, up] = PLACES[this.kind];
    const size = GROWS.from + (GROWS.to - GROWS.from) * Math.min(1, n / GROWS.by);
    const half = (this.word.textContent ? 24 : 17) * size;
    const [px, py] = [x + side * page, Math.max(70, low + half, y - up * page)];
    this.box.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) scale(${size.toFixed(2)})`;
  }
}

/** What comes to the vehicle here, goes from it and goes home, beside it, for as long as it does. */
export class Counts {
  private readonly all = (['got', 'lost', 'home'] as const).map((k) => new Count(k));

  constructor(
    private readonly game: Game,
    box: HTMLElement,
  ) {
    box.append(...this.all.map((c) => c.box));
  }

  draw(w: number, h: number, low: number): void {
    const { game } = this;
    const v = game.shown();
    const high = Math.max(v.spec.hull.high, v.load?.box[3] ?? 0);
    const [u, t] = game.view.spot(v.x, v.y, v.z + high * 0.7);
    for (const c of this.all) c.draw(game, u * w, t * h, Math.min(w, h), low);
  }
}
