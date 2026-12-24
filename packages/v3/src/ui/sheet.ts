import type { Rules } from '../world/pitch';
import { PLACES, RULES, worldOf, type ArenaName, type WorldName } from '../world/worlds';
import { el } from './dom';
import { pictured } from './where';

/** Goes there, telling how much of it is built. */
export type Go = (name: ArenaName, told: (done: number) => void) => Promise<void>;

/** A sheet over the picking screen with a card for each place there is, and on it a slab for each
 * way to play there. The one that is picked is built while its card shows how far that is. */
export class Sheet {
  /** The slab for each arena, and the card it is on. */
  private readonly slabs = new Map<ArenaName, readonly [HTMLElement, HTMLElement]>();
  private busy = false;

  constructor(
    private readonly box: HTMLElement,
    private readonly go: Go,
  ) {
    box.querySelector('div')!.append(...PLACES.map((p) => this.card(p)));
    // beside the cards is out again
    box.addEventListener('click', (e) => {
      if (!(e.target as HTMLElement).closest('.card')) this.close();
    });
    addEventListener('keydown', (e) => {
      if (box.hidden) return;
      if (e.code === 'Escape') this.close();
      const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.code];
      if (!by) return;
      const all = [...this.slabs.values()].map(([slab]) => slab);
      const at = all.findIndex((s) => s === document.activeElement);
      all[(at + by + all.length) % all.length]!.focus();
    });
  }

  /** Where one is now is the one that is picked. */
  open(now: WorldName): void {
    if (this.busy) return;
    this.box.hidden = false;
    this.shows(now);
    const [slab, card] = this.slabs.get(now as ArenaName) ?? [];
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

  private card(place: Readonly<Record<Rules, ArenaName>>): HTMLElement {
    const { title, says } = worldOf(place.teams);
    const card = el('div', '', 'card');
    pictured(card, place.teams);
    const [words, ways] = [el('span'), el('div', '', 'row')];
    words.append(el('b', title), el('small', says), ways);
    for (const by of ['teams', 'solo'] as const) {
      const name = place[by];
      const slab = el('button', '', 'slab');
      slab.append(el('b', RULES[by].title), el('small', RULES[by].says));
      slab.addEventListener('click', () => void this.pick(name));
      ways.append(slab);
      this.slabs.set(name, [slab, card]);
    }
    card.append(words, el('i'));
    return card;
  }

  private async pick(name: ArenaName): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.shows(name);
    this.box.classList.add('busy');
    const [, card] = this.slabs.get(name)!;
    await this.go(name, (done) => card.style.setProperty('--done', done.toFixed(3)));
    card.style.removeProperty('--done');
    this.box.classList.remove('busy');
    this.busy = false;
    this.close();
  }

  private shows(now: WorldName): void {
    const on = this.slabs.get(now as ArenaName);
    for (const [slab, card] of this.slabs.values()) {
      slab.classList.toggle('on', slab === on?.[0]);
      card.classList.toggle('on', card === on?.[1]);
    }
  }
}
