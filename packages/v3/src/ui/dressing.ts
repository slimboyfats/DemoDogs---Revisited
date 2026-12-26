import { bestOf, comes, type Cup } from '../game/cup';
import { besides, coatsFor, HATTED } from '../game/fines';
import type { Game } from '../game/game';
import { MAKES, type Make } from '../game/garage';
import { Locker, type Stash } from '../game/locker';
import {
  ofSort,
  prizeOf,
  PRIZES,
  SORTS,
  whereOf,
  wornAs,
  type Paint,
  type Prize,
  type Sort,
  type Where,
} from '../game/prizes';
import { called } from '../game/stocks';
import type { Pool } from '../work/pool';
import { fill, inPaint, isPainted } from '../work/shelf';
import { $, el, HAT, sign } from './dom';
import { Portraits } from './portraits';
import { Wardrobe } from './wardrobe';

/** How big the pictures are of what is won, in points of the page, which may show them smaller; and
 * those on the card of a place. */
const PICTURE = { w: 62, h: 48 } as const;
const SMALL = { w: 31, h: 24 } as const;
/** Milliseconds between two looks at what was done. */
const LOOKS = 200;
/** For how many milliseconds what was won is told in the middle of a round: alone, and when more
 * is waiting; how long after the start what there is to win there; and after how many of them a horn
 * is tried out. */
const TELLS = { won: 3400, more: 1900, goal: 4200, honks: 700 } as const;

/** What is to be seen of the wardrobe on the first screen: a hat, and how much was won that nobody has
 * looked at yet. */
export function offers({ length }: Stash['fresh']): void {
  const b = $('#dress');
  if (!b.querySelector('.sign')) b.prepend(sign(HAT));
  const n = b.querySelector<HTMLElement>('b')!;
  n.hidden = !length;
  n.textContent = String(length);
}

/** What the page does about it. */
export interface Page {
  /** What was won and what is worn is to be kept. */
  keeps(): void;
  /** Everyone is to be lined up anew: there is another coat of paint to be seen. */
  paints(): void;
  /** What one wears is to be told to those who play together. */
  told(wears: string): void;
  /** Whether there is a tip to be read just now. */
  reads(): boolean;
}

/** Something to be told beside the count: a picture, a small line and one to be read, for so many
 * milliseconds; and what was won, if that is what it tells. */
export interface Word {
  readonly head: string;
  readonly says: string;
  readonly picture: () => HTMLElement;
  readonly long: number;
  readonly won?: Prize;
}

/**
 * What the one here has won and wears, for the page: it looks what they did in the round that is on,
 * tells them as soon as that got them something, and has it on them there and then; and the wardrobe
 * where they pick what to wear.
 */
export class Dressing {
  readonly locker: Locker;
  private readonly portraits: Portraits;
  private readonly wardrobe: Wardrobe;
  /** What was won since this round began, or in the cup that ended with it. */
  private got: Prize[] = [];
  private words: Word[] = [];
  /** How long the one that is told now has been there, and since when nobody looked what was done. */
  private t = 0;
  private since = 0;
  /** Whether there is nothing to be won yet: somebody has enough that is new to them as it is. */
  none = (): boolean => false;

  constructor(
    private readonly game: Game,
    private readonly pool: Pool,
    private readonly stash: Stash,
    private readonly page: Page,
  ) {
    this.locker = new Locker(stash);
    this.portraits = new Portraits(pool);
    const { chase } = game.view;
    this.wardrobe = new Wardrobe(this.locker, this.portraits, {
      turns: (sort) => (chase.fitting = sort),
      tries: (sort, p) => this.tries(sort, p),
      done: () => (this.open = false),
    });
    $('#dress').addEventListener('click', () => (this.open = true));
    game.finery.mine = this.locker.wear;
    offers(stash.fresh);
  }

  /** Somebody else plays now, with other things to wear. */
  anew(): void {
    this.open = false;
    this.got = [];
    this.words = [];
    this.game.finery.mine = this.locker.wear;
    offers(this.stash.fresh);
  }

  // ---- picking what to wear

  get open(): boolean {
    return this.wardrobe.open;
  }

  set open(on: boolean) {
    if (on === this.open) return;
    $('#picker').classList.toggle('dressing', on);
    if (on) {
      // whatever they try on is there from near by, the hats first
      const { fines, mark } = this.game;
      fines.readies(HATTED);
      fines.may([...coatsFor(mark.make), ...besides(mark.make)]);
      this.wardrobe.opens(mark.make);
    } else {
      this.wardrobe.shuts();
      this.game.view.chase.fitting = null;
      this.wears();
      this.page.keeps();
    }
    offers(this.stash.fresh);
  }

  private tries(sort: Sort, p: Prize | null): void {
    const { game, locker } = this;
    game.finery.mine = { ...locker.wear, [sort]: p };
    if (sort === 'paint') void this.painted(p as Paint | null);
    else game.finery.shows(sort);
    offers(this.stash.fresh);
  }

  /** What one has won and put on is on them, and everybody knows. */
  private wears(): void {
    const { game, locker } = this;
    const was = game.finery.mine;
    game.finery.mine = locker.wear;
    if (was.paint !== locker.wear.paint && game.waiting) void this.painted(locker.wear.paint);
    this.page.told(wornAs(locker.wear));
  }

  /** Another coat of paint on what one drives, as soon as the builders have made that. */
  private async painted(paint: Paint | null): Promise<void> {
    const { game, pool } = this;
    const { make } = game.mark;
    const fine = game.fines.soon([called(make, paint, null)]);
    if (paint) await fill(pool, [inPaint(make, paint)], () => undefined);
    await fine;
    // by now one may look at something else
    if (!game.waiting || game.finery.mine.paint !== paint || game.mark.make !== make) return;
    if (game.finery.coat(make) !== paint) this.page.paints();
  }

  /** One has just been lined up in something else to drive: it is to have the coat of paint as well. */
  suits(): void {
    const { finery, mark } = this.game;
    if (finery.coat(mark.make) !== finery.mine.paint) void this.painted(finery.mine.paint);
  }

  /** The coat of paint one wears is made for all there is to drive, `first` before the others. */
  async readies(first: Make): Promise<void> {
    const { paint } = this.locker.wear;
    if (!paint) return;
    const all = [first, ...MAKES.filter((m) => m !== first)].filter((m) => !isPainted(m, paint));
    const made = all.map((m) => fill(this.pool, [inPaint(m, paint)], () => undefined));
    await made[0];
  }

  // ---- winning it

  /** Off they go: nothing was won yet, and this is what there is to win there; or, as there is to be one
   * thing to read at a time, what there is to be told instead of that, or neither if a tip stands there. */
  begins(first: Word | null = null): void {
    this.open = false;
    this.got = [];
    this.words = first ? [first] : [];
    this.t = 0;
    this.lists();
    const next = this.next(whereOf(this.game.world.name));
    if (!next || first || this.none()) return;
    const { name, says } = prizeOf(next);
    this.tells({
      head: `WIN: ${name}`,
      says,
      picture: () => this.picture(next),
      long: TELLS.goal,
    });
  }

  /** What there is still to be won in a place, another one with each round: a horn is the first. */
  private next(where: Where): Prize | null {
    const { locker, game } = this;
    const all = [...SORTS]
      .reverse()
      .flatMap((s) => ofSort(s).filter((p) => prizeOf(p).where === where));
    const left = all.filter((p) => !locker.has(p));
    const { horn } = locker.wear;
    if (left[0] && prizeOf(left[0]).sort === 'horn' && !horn) return left[0];
    return left[game.deeds.no % left.length] ?? null;
  }

  /** Once a frame, so many milliseconds after the last one. */
  step(ms: number): void {
    this.since += ms;
    if (this.since >= LOOKS) this.looks();
    this.speaks(ms);
  }

  private looks(): void {
    this.since = 0;
    const { game, locker } = this;
    if (!game.bout || game.waiting || this.none()) return;
    this.won(locker.counts(game.deeds, whereOf(game.world.name)));
  }

  /** The round is over, and this is all there is to be had for it. */
  ends(): void {
    this.looks();
    this.words = [];
    this.lists();
  }

  /** A whole cup is over; `make`: what the one here drove in it. */
  cup(cup: Cup, make: Make): void {
    const did = ['cup'];
    if (bestOf(cup).includes(make)) did.push('podium');
    if (comes(cup, make) === 1) did.push('champion');
    this.won(this.locker.did(did));
    this.words = [];
    this.lists();
  }

  private won(all: readonly Prize[]): void {
    if (!all.length) return;
    const { game } = this;
    this.got.push(...all);
    for (const p of all) {
      const { sort, name } = prizeOf(p);
      // it is painted now, so that it is there by the time it is told
      this.picture(p);
      this.tells({
        head: `NEW ${sort.toUpperCase()}`,
        says: name,
        picture: () => this.picture(p),
        long: TELLS.won,
        won: p,
      });
    }
    game.cheers();
    this.wears();
    void this.readies(game.mark.make);
    offers(this.stash.fresh);
    this.page.keeps();
  }

  // ---- telling of it: beside the count while they play, and on the boards when it is over

  private tells(word: Word): void {
    // what there is to win can wait until one has none of it to be glad of
    if (word.won) this.words = this.words.filter((w) => w.won);
    this.words.push(word);
  }

  private speaks(ms: number): void {
    const [now, ...rest] = this.words;
    const box = $('#won');
    if (!now) {
      if (box.childElementCount) box.replaceChildren();
      this.t = 0;
      return;
    }
    if (!now.won && !this.t && this.page.reads()) return void this.words.shift();
    const [before, long] = [this.t, rest.length ? Math.min(now.long, TELLS.more) : now.long];
    if (!before || !box.childElementCount) box.replaceChildren(this.word(now));
    this.t += ms;
    const { horn } = this.locker.wear;
    if (now.won && now.won === horn && before < TELLS.honks && this.t >= TELLS.honks)
      this.game.honk(this.game.me);
    if (this.t < long) return;
    this.words.shift();
    this.t = 0;
  }

  private word({ head, says, picture, won }: Word): HTMLElement {
    const [box, words] = [el('div', '', won ? 'won' : 'todo'), el('span')];
    words.append(el('small', head), el('b', says));
    box.append(picture(), words);
    return box;
  }

  private picture(of: Prize, { w, h }: Readonly<{ w: number; h: number }> = PICTURE): HTMLElement {
    const canvas = el('canvas');
    this.portraits.put(canvas, { of, make: this.game.mark.make }, w, h);
    return canvas;
  }

  /** What there is to win in each place, on the card of that place: what one has of it is bright. */
  loot(): void {
    for (const box of document.querySelectorAll<HTMLElement>('.loot')) {
      const all = PRIZES.filter((p) => prizeOf(p).where === box.dataset.where);
      box.replaceChildren(
        ...all.map((p) => {
          const one = el('span', '', this.locker.has(p) ? 'has' : '');
          one.title = `${prizeOf(p).name}: ${prizeOf(p).says}`;
          one.append(this.picture(p, SMALL));
          return one;
        }),
      );
    }
  }

  /** All that was won, on whatever board there is over the end of it; or if that is nothing, what is
   * nearest to being won and how far one is with it. */
  private lists(): void {
    for (const list of document.querySelectorAll<HTMLElement>('.wins')) {
      list.hidden = !this.got.length;
      list.replaceChildren(
        ...this.got.map((p, i) => {
          const box = el('span');
          box.title = prizeOf(p).name;
          box.style.setProperty('--i', String(i));
          box.append(this.picture(p));
          return box;
        }),
      );
    }
    const { locker, game, got } = this;
    const { name } = game.world;
    const next = got.length || !game.over ? null : locker.nearest(game.deeds, whereOf(name));
    for (const box of document.querySelectorAll<HTMLElement>('.near')) {
      box.hidden = !next;
      if (next) box.replaceChildren(...this.nears(next));
    }
  }

  private nears(p: Prize): HTMLElement[] {
    const { says, much } = prizeOf(p);
    const far = Math.floor(this.locker.far(p));
    const [words, bar] = [el('span'), el('i')];
    bar.style.setProperty('--part', `${((far / much) * 100).toFixed(1)}%`);
    const so = `${far.toLocaleString('en-US')} / ${much.toLocaleString('en-US')}`;
    words.append(el('b', says), el('small', so), bar);
    return [this.picture(p), words];
  }
}
