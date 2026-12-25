import type { Vec3 } from '../engine/math';
import { TEAMS } from '../game/bout';
import { GARAGE, type Make } from '../game/garage';
import { nth, type Game } from '../game/game';
import type { Stacks } from '../game/stacks';
import { $, el, shows } from './dom';
import { titles } from './stakes';

/** Seconds from when one sees who has won until it says so, and until what each of them was the best at
 * is told as well. */
const SAYS = { won: 0.1, titles: 0.8 } as const;
/** So many seconds of it nobody can skip: thumbs are still at the wheel. */
const HOLDS = 0.5;

/** What is written at the foot of a stack about one of those on it. */
interface Foot {
  readonly box: HTMLElement;
  readonly number: HTMLElement;
  was: number;
}
/** What is written on the front of one, and how high that is in the picture. */
interface Face {
  readonly box: HTMLElement;
  high: number;
}

/**
 * What there is to be read while all that everybody has is stacked up at the end of a round: who that
 * is, how many it comes to and in which place that puts them. With it one knows who came in where, so
 * the board that comes then has only the rest to say, beside it.
 */
export class Counting {
  /** The most the one here ever had in this arena before this round. */
  best = 0;
  private readonly box = $('#stacks');
  private is: Stacks | null = null;
  private feet: Foot[] = [];
  private faces: Face[] = [];
  private readonly named = shows<boolean>((on) => this.box.classList.toggle('named', on));
  private readonly won = shows<boolean>((on) => this.box.classList.toggle('won', on));

  constructor(private readonly game: Game) {
    const skips = (): void => {
      if ((this.is?.t ?? 0) > HOLDS) this.is?.skip();
    };
    this.box.addEventListener('pointerdown', skips);
    addEventListener('keydown', ({ repeat }) => {
      if (!repeat) skips();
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
    const { bout, view } = this.game;
    // so far down in the picture it is then
    const puts = (box: HTMLElement, at: Vec3, most = Infinity): number => {
      const [u, t] = view.spot(...at);
      const down = Math.min(most, t * innerHeight);
      box.style.translate = `${(u * innerWidth).toFixed(1)}px ${down.toFixed(1)}px`;
      return down;
    };
    let foot = 0;
    for (const [i, f] of this.feet.entries()) {
      foot = puts(f.box, stacks.foot(i));
      const on = stacks.on(i);
      f.box.classList.toggle('there', on > 0);
      const n = Math.round(bout!.share(i) * on);
      if (n === f.was) continue;
      f.was = n;
      f.number.textContent = String(n);
    }
    const told = this.told();
    for (const [k, { box, high }] of this.faces.entries()) {
      // one that is not as high as what is written on it has that over its foot
      const down = puts(box, stacks.face(k), foot - high);
      if (bout!.teams) box.textContent = String(stacks.many(k));
      box.classList.toggle('there', bout!.teams ? told || foot - down > high : stacks.on(k) > 0);
      box.classList.toggle('gone', stacks.gone(k));
    }
    this.won(told);
    this.named(this.told(SAYS.titles));
  }

  close(): void {
    this.box.hidden = true;
    document.body.classList.remove('counted');
  }

  private opens(stacks: Stacks | null): void {
    this.is = stacks;
    if (!stacks) return this.close();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) stacks.skip();
    const { bout: b, vehicles, me, names } = this.game;
    const bout = b!;
    const own = vehicles.indexOf(me);
    const best = titles(bout, own);
    const beat = this.best > 0 && bout.share(own) > this.best;
    const { won, all } = stacks.rises;
    this.feet = vehicles.map((v, i) => {
      const make = v.name as Make;
      const { dog, color } = GARAGE[make];
      const box = el('div', '', v === me ? 'me' : names.has(make) ? 'friend' : '');
      const called = names.get(make) ?? dog;
      box.style.setProperty('--c', bout.teams ? TEAMS[v.team]!.color : color);
      box.style.setProperty('--n', String(called.length));
      const number = el('u', '0');
      const title =
        v === me && beat ? el('small', 'BEST YET!', 'beat') : el('small', best[i] ?? '');
      box.append(el('b', called), number, title);
      return { box, number, was: 0 };
    });
    const faces = all.map(({ n }, k) => {
      if (bout.teams) return el('b', '0', k === won ? 'sum first' : 'sum');
      const place = 1 + all.filter((o) => o.n > n).length;
      return el('b', nth(place), place === 1 ? 'place first' : 'place');
    });
    this.box.querySelector('.feet')!.replaceChildren(...this.feet.map((f) => f.box));
    this.box.querySelector('.faces')!.replaceChildren(...faces);
    this.box.classList.toggle('teams', bout.teams);
    this.box.hidden = false;
    this.faces = faces.map((box) => ({ box, high: box.offsetHeight }));
    document.body.classList.add('counted');
  }
}
