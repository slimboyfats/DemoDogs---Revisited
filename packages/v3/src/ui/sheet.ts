import type { Cup } from '../game/cup';
import { against } from '../game/field';
import type { Rules } from '../world/pitch';
import { whereOf, type Where } from '../game/prizes';
import { PLACES, RULES, worldOf, type ArenaName, type WorldName } from '../world/worlds';
import { roundOf } from './cups';
import { CUP, el, sign } from './dom';
import { medal } from './tour';
import { cupPictured, pictured } from './where';

/** Hears how much of it is built. */
type Told = (done: number) => void;
/** What a tap leads to. */
export interface Goes {
  /** To an arena, for a round there. */
  arena(name: ArenaName, told: Told): Promise<void>;
  /** Through all of them for the cup, played like this. */
  cup(rules: Rules, told: Told): Promise<void>;
}
/** The cups there are to go on with, and where one came in at best, by how they are played. */
export interface Cups {
  readonly on: Partial<Record<Rules, Cup>>;
  readonly best: Partial<Record<Rules, number>>;
}

const WAYS = ['teams', 'solo'] as const;

/** Something to tap, which way to play it is for, and the card it is on. */
interface Slab {
  readonly by: Rules;
  readonly slab: HTMLElement;
  readonly says: HTMLElement;
  readonly card: HTMLElement;
}

/** A sheet over the picking screen with a card for each place there is, and on it a slab for each
 * way to play there; before them all one for the cup, that goes through all of them. The one that is
 * picked is built while its card shows how far that is. */
export class Sheet {
  /** The slab for each arena, and those for the cup. */
  private readonly slabs = new Map<string, Slab>();
  private busy = false;

  constructor(
    private readonly box: HTMLElement,
    private readonly goes: Goes,
  ) {
    const row = box.querySelector('div')!;
    row.append(this.cup(), ...PLACES.map((p) => this.place(p)));
    // the wheel of a mouse only goes up and down
    const rolls = (e: WheelEvent): void => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) row.scrollLeft += e.deltaY;
    };
    row.addEventListener('wheel', rolls, { passive: true });
    // beside the cards is out again
    box.addEventListener('click', (e) => {
      if (!(e.target as HTMLElement).closest('.card')) this.close();
    });
    addEventListener('keydown', (e) => {
      if (box.hidden) return;
      if (e.code === 'Escape') this.close();
      const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.code];
      if (!by) return;
      const all = [...this.slabs.values()].map(({ slab }) => slab);
      const at = all.findIndex((s) => s === document.activeElement);
      all[(at + by + all.length) % all.length]!.focus();
    });
  }

  /** Where one is now is the one that is picked: `playing` the cup there, if one is on. `people`: how
   * many play together, as it goes by that how many there are. */
  open(now: WorldName, playing: Rules | null, cups: Cups, people = 1): void {
    if (this.busy) return;
    this.box.hidden = false;
    for (const { by, says } of this.slabs.values()) says.textContent = against(by, people);
    for (const by of WAYS) {
      const { slab, says } = this.slabs.get(`cup ${by}`)!;
      const on = cups.on[by];
      const best = cups.best[by];
      if (on?.done.length) says.textContent = roundOf(on);
      slab.querySelector('.sign')?.remove();
      if (!best) continue;
      const won = sign(CUP);
      won.style.color = medal(best);
      slab.append(won);
    }
    const key = playing ? `cup ${playing}` : now;
    this.shows(key);
    const { slab, card } = this.slabs.get(key) ?? {};
    slab?.focus({ preventScroll: true });
    // where there is no room for all of them, one looks at that one first
    const row = card?.parentElement;
    row?.scrollTo(
      card!.offsetLeft - (row.clientWidth - card!.offsetWidth) / 2,
      card!.offsetTop - (row.clientHeight - card!.offsetHeight) / 2,
    );
  }

  private close(): void {
    if (!this.busy) this.box.hidden = true;
  }

  private place(place: Readonly<Record<Rules, ArenaName>>): HTMLElement {
    const { title, says } = worldOf(place.teams);
    const [card, ways] = this.card(title, says, whereOf(place.teams));
    pictured(card, place.teams);
    for (const by of WAYS) {
      const name = place[by];
      this.slab(name, by, card, ways, (told) => this.goes.arena(name, told));
    }
    return card;
  }

  private cup(): HTMLElement {
    const [card, ways] = this.card('THE CUP', 'All five arenas.', 'cup');
    card.classList.add('all');
    cupPictured(card);
    for (const by of WAYS)
      this.slab(`cup ${by}`, by, card, ways, (told) => this.goes.cup(by, told));
    return card;
  }

  /** `where`: the place it is for, as one wins things there (ui/dressing.ts puts those on it). */
  private card(
    title: string,
    says: string,
    where: Where,
  ): readonly [card: HTMLElement, ways: HTMLElement] {
    const [card, words, ways] = [el('div', '', 'card'), el('span'), el('div', '', 'row')];
    const loot = el('div', '', 'loot');
    loot.dataset.where = where;
    words.append(el('b', title), el('small', says), ways);
    card.append(loot, words, el('i'));
    return [card, ways];
  }

  private slab(
    key: string,
    by: Rules,
    card: HTMLElement,
    ways: HTMLElement,
    does: (told: Told) => Promise<void>,
  ): void {
    const slab = el('button', '', 'slab');
    const says = el('small', against(by));
    slab.append(el('b', RULES[by].title), says);
    slab.addEventListener('click', () => void this.pick(key, does));
    ways.append(slab);
    this.slabs.set(key, { by, slab, says, card });
  }

  private async pick(key: string, does: (told: Told) => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.shows(key);
    this.box.classList.add('busy');
    const { card } = this.slabs.get(key)!;
    await does((done) => card.style.setProperty('--done', done.toFixed(3)));
    card.style.removeProperty('--done');
    this.box.classList.remove('busy');
    this.busy = false;
    this.close();
  }

  private shows(key: string): void {
    const on = this.slabs.get(key);
    for (const { slab, card } of this.slabs.values()) {
      slab.classList.toggle('on', slab === on?.slab);
      card.classList.toggle('on', card === on?.card);
    }
  }
}
