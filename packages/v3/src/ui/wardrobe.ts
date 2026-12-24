import type { Make } from '../game/garage';
import type { Locker } from '../game/locker';
import { calledOf, ofSort, prizeOf, SORTS, type Prize, type Sort } from '../game/prizes';
import { $, el, HAT, HORN, LOCK, NOPE, PAINT, sign, TRAIL } from './dom';
import type { Portraits } from './portraits';

const SIGNS: Readonly<Record<Sort, readonly string[]>> = {
  hat: HAT,
  paint: PAINT,
  trail: TRAIL,
  horn: HORN,
};
/** What there is to say of having none. */
const NONE: Readonly<Record<Sort, readonly [name: string, says: string]>> = {
  hat: ['NO HAT', 'Ears in the wind.'],
  paint: ['OWN COLOUR', 'The way it was built.'],
  trail: ['NO TRAIL', 'Fire out of the pipes, and that is it.'],
  horn: ['NO HORN', 'Your dog does the talking.'],
};
/** How broad a picture is for how high it is, and how much room it leaves round it, in points of the
 * page. */
const PICTURE = { shape: 62 / 48, rim: 5 } as const;

/** What can be done in there. */
export interface Tries {
  /** One looks at another sort of it. */
  turns(sort: Sort): void;
  /** One is to see this on what one drives, or none of that sort: what is not theirs only for as long
   * as they look at it. */
  tries(sort: Sort, p: Prize | null): void;
  done(): void;
}

/** One place on the shelf: with nothing on it, or something there is to win. */
interface Cell {
  readonly box: HTMLElement;
  readonly picture: HTMLCanvasElement;
}

/**
 * All there is to win for one's dog and what it drives, on the card of the first screen: a shelf for
 * each sort of it, and what one has on. What is not theirs yet can be tried on all the same, and says
 * how it is won.
 */
export class Wardrobe {
  private readonly box = $('#wardrobe');
  private readonly tabs = new Map<Sort, HTMLElement>();
  private readonly cells: Cell[] = [];
  private sort: Sort = 'hat';
  /** What one looks at now. */
  private at: Prize | null = null;
  private make: Make = 'bruiser';
  /** What was new as it was opened: it says so until it is shut. */
  private fresh: ReadonlySet<Prize> = new Set();

  constructor(
    private readonly locker: Locker,
    private readonly portraits: Portraits,
    private readonly does: Tries,
  ) {
    for (const sort of SORTS) {
      const b = el('button', '', 'slab');
      b.append(sign(SIGNS[sort]), el('span', sort.toUpperCase()));
      b.addEventListener('click', () => this.turns(sort));
      this.tabs.set(sort, b);
    }
    const done = el('button', 'DONE', 'slab go');
    done.addEventListener('click', () => does.done());
    this.box.querySelector('.row')!.append(...this.tabs.values(), done);
    const shelf = this.box.querySelector('.shelf')!;
    for (let i = 0; i <= ofSort('hat').length; i++) {
      const [box, picture] = [el('button', '', 'slab'), el('canvas')];
      box.append(picture, sign(LOCK, 'lock'), sign(NOPE, 'nope'));
      box.addEventListener('click', () => this.looks(this.of(i)));
      this.cells.push({ box, picture });
      shelf.append(box);
    }
    addEventListener('keydown', (e) => {
      if (this.box.hidden) return;
      if (e.code === 'Escape') does.done();
      const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 }[e.code];
      if (!by) return;
      const { length } = this.cells;
      const is = this.cells.findIndex((_, i) => this.of(i) === this.at);
      this.looks(this.of((is + by + length) % length));
    });
  }

  get open(): boolean {
    return !this.box.hidden;
  }

  /** With what is new on top, if anything is. `make`: what one drives. */
  opens(make: Make): void {
    this.make = make;
    this.fresh = new Set(this.locker.fresh);
    this.box.hidden = false;
    const [first] = this.fresh;
    this.turns(first ? prizeOf(first).sort : this.sort);
  }

  shuts(): void {
    this.box.hidden = true;
  }

  /** What lies in a place of this shelf. */
  private of(i: number): Prize | null {
    return ofSort(this.sort)[i - 1] ?? null;
  }

  /** Another shelf; what was tried on from the last one and is not theirs goes back. */
  private turns(sort: Sort): void {
    const { locker } = this;
    if (this.at && !locker.has(this.at)) this.does.tries(this.sort, locker.wear[this.sort]);
    this.sort = sort;
    this.does.turns(sort);
    this.at = locker.wear[sort];
    for (const p of ofSort(sort)) locker.sees(p);
    this.draw();
  }

  /** One takes something off the shelf: what is theirs they put on. */
  private looks(p: Prize | null): void {
    this.at = p;
    if (!p || this.locker.has(p)) this.locker.puts(this.sort, p);
    this.does.tries(this.sort, p);
    this.draw();
  }

  private draw(): void {
    const { at, cells, locker, make, sort, tabs, portraits, fresh } = this;
    const wear = locker.wear[sort];
    for (const [s, b] of tabs) {
      b.classList.toggle('on', s === sort);
      b.classList.toggle(
        'new',
        locker.fresh.some((p) => prizeOf(p).sort === s),
      );
    }
    // as big as there is room for
    const { clientWidth, clientHeight } = cells[0]!.box;
    const h = Math.min((clientWidth - PICTURE.rim) / PICTURE.shape, clientHeight - PICTURE.rim);
    const w = h * PICTURE.shape;
    cells.forEach(({ box, picture }, i) => {
      const p = this.of(i);
      box.classList.toggle('on', p === wear);
      box.classList.toggle('at', p === at);
      box.classList.toggle('far', p !== null && !locker.has(p));
      box.classList.toggle('new', p !== null && fresh.has(p));
      box.ariaLabel = p ? prizeOf(p).name : NONE[sort][0];
      box.style.setProperty('--much', p ? `${(locker.far(p) / prizeOf(p).much) * 100}%` : '0%');
      // a vehicle without any paint on it can be looked at; no hat cannot
      box.classList.toggle('none', !p && sort !== 'paint');
      if (!p && sort !== 'paint') return;
      picture.style.width = `${w.toFixed(1)}px`;
      portraits.put(picture, { of: p, make }, w, h);
    });
    this.tells();
  }

  /** What one looks at, how it is won, and how far one is with that. */
  private tells(): void {
    const { at, box, locker, sort } = this;
    const [head, says, bar] = ['h2', 'p', 'i'].map((q) =>
      box.querySelector<HTMLElement>(`.about ${q}`)!,
    );
    if (!at) {
      const [name, what] = NONE[sort];
      head!.replaceChildren(name);
      says!.textContent = what;
      bar!.hidden = true;
      return;
    }
    const { name, where, says: how, much } = prizeOf(at);
    const has = locker.has(at);
    head!.replaceChildren(name, el('small', calledOf(where)));
    says!.textContent = how;
    bar!.hidden = false;
    bar!.style.setProperty('--much', `${(locker.far(at) / much) * 100}%`);
    const far = Math.floor(locker.far(at));
    bar!.textContent = has
      ? 'WON'
      : `${far.toLocaleString('en-US')} / ${much.toLocaleString('en-US')}`;
    bar!.classList.toggle('won', has);
  }
}
