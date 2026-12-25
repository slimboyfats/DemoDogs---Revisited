import { TEAMS } from '../game/bout';
import { GARAGE, type Make } from '../game/garage';
import { nth, type Game } from '../game/game';
import type { Stacks } from '../game/stacks';
import { $, el, shows } from './dom';
import { titles } from './stakes';

/** Seconds from when one sees who has won until it says so, and until what one was the best at is told
 * as well. */
const SAYS = { won: 0.12, titles: 0.9 } as const;
/** So many seconds of it nobody can skip: thumbs are still at the wheel. */
const HOLDS = 0.5;

/** What is written at the foot of a stack about one of those on it, and on its front. */
interface Foot {
  readonly box: HTMLElement;
  readonly number: HTMLElement;
  was: number;
}

/**
 * What there is to be read while all that everybody has is stacked up at the end of a round: who that
 * is, how many it comes to and in which place that puts them. It is all there is to know of who came in
 * where: the board that comes after it says the rest.
 */
export class Counting {
  private readonly box = $('#stacks');
  private is: Stacks | null = null;
  private feet: Foot[] = [];
  private faces: HTMLElement[] = [];
  private readonly named = shows<boolean>((on) => this.box.classList.toggle('named', on));
  private readonly won = shows<boolean>((on) => this.box.classList.toggle('won', on));

  constructor(private readonly game: Game) {
    this.box.addEventListener('pointerdown', () => {
      if ((this.is?.t ?? 0) > HOLDS) this.is?.skip();
    });
    addEventListener('keydown', ({ repeat }) => {
      if (!repeat && (this.is?.t ?? 0) > HOLDS) this.is?.skip();
    });
  }

  /** Whether one has seen who has won, for so many seconds at the least. */
  told(least = 0): boolean {
    const { stacks } = this.game;
    return stacks !== null && stacks.won > SAYS.won + least;
  }

  /** Once a picture. */
  draw(): void {
    const { stacks } = this.game;
    if (stacks !== this.is) this.opens(stacks);
    if (!stacks || this.box.hidden) return;
    const { bout, vehicles, view } = this.game;
    const puts = (box: HTMLElement, at: readonly [number, number, number]): void => {
      const [u, t] = view.spot(...at);
      const [a, b] = [(u * innerWidth).toFixed(1), (t * innerHeight).toFixed(1)];
      box.style.transform = `translate(${a}px, ${b}px)`;
    };
    for (const [i, f] of this.feet.entries()) {
      puts(f.box, stacks.foot(i));
      const on = stacks.on(i);
      f.box.classList.toggle('there', on > 0);
      const n = Math.round(bout!.share(i) * on);
      if (n === f.was) continue;
      f.was = n;
      f.number.textContent = String(n);
    }
    for (const [k, face] of this.faces.entries()) {
      puts(face, stacks.face(k));
      if (bout!.teams) face.textContent = String(stacks.many(k));
      else face.classList.toggle('there', stacks.on(k) > 0);
    }
    this.won(this.told());
    this.named(this.told(SAYS.titles));
    void vehicles;
  }

  close(): void {
    this.box.hidden = true;
    document.body.classList.remove('counted');
  }

  private opens(stacks: Stacks | null): void {
    this.is = stacks;
    if (!stacks) return this.close();
    const { bout: b, vehicles, me, names } = this.game;
    const bout = b!;
    const best = titles(bout, vehicles.indexOf(me));
    const { won } = stacks.rises;
    this.feet = vehicles.map((v, i) => {
      const make = v.name as Make;
      const { dog, color } = GARAGE[make];
      const box = el('div', '', v === me ? 'me' : names.has(make) ? 'friend' : '');
      box.style.setProperty('--c', bout.teams ? TEAMS[v.team]!.color : color);
      const number = el('u', '0');
      box.append(el('b', names.get(make) ?? dog), number, el('small', best[i] ?? ''));
      return { box, number, was: 0 };
    });
    this.faces = stacks.rises.all.map(({ n }, k) => {
      if (bout.teams) return el('b', '0', k === won ? 'sum first' : 'sum');
      const place = 1 + stacks.rises.all.filter((o) => o.n > n).length;
      return el('b', nth(place), place === 1 ? 'place first' : 'place');
    });
    this.box.querySelector('.feet')!.replaceChildren(...this.feet.map((f) => f.box));
    this.box.querySelector('.faces')!.replaceChildren(...this.faces);
    this.box.classList.remove('named', 'won');
    this.box.hidden = false;
    document.body.classList.add('counted');
  }
}
