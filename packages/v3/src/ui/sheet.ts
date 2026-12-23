import { worldOf, type WorldName } from '../world/worlds';
import { bones, el } from './dom';
import { chartOf } from './map';
import canyon from './shots/canyon.webp';
import catnap from './shots/catnap.webp';
import convoy from './shots/convoy.webp';
import forest from './shots/forest.webp';
import milk from './shots/milk.webp';
import town from './shots/town.webp';

/** What each looks like, taken by the game itself (scripts/v3-shots.mjs). */
const SHOTS: Readonly<Record<WorldName, string>> = {
  forest,
  canyon,
  town,
  milk,
  convoy,
  catnap,
};

/** Goes there, telling how much of it is built. */
export type Go = (name: WorldName, told: (done: number) => void) => Promise<void>;

/** A sheet over the picking screen with a card for each world there is of a kind. The one that is
 * picked is built while its card shows how far that is. */
export class Sheet {
  private readonly cards = new Map<WorldName, HTMLButtonElement>();
  private busy = false;

  constructor(
    private readonly box: HTMLElement,
    names: readonly WorldName[],
    private now: WorldName,
    private readonly go: Go,
    /** Which of the three bones there are to be had there the driver has. */
    private readonly has?: (name: WorldName) => readonly boolean[],
  ) {
    for (const name of names) this.cards.set(name, this.card(name));
    box.querySelector('div')!.append(...this.cards.values());
    // beside the cards is out again
    box.addEventListener('click', (e) => {
      if (!(e.target as HTMLElement).closest('.card')) this.open = false;
    });
    addEventListener('keydown', (e) => {
      if (!this.open) return;
      if (e.code === 'Escape') this.open = false;
      const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.code];
      if (!by) return;
      const all = [...this.cards.values()];
      const at = all.findIndex((c) => c === document.activeElement);
      all[(at + by + all.length) % all.length]!.focus();
    });
    this.show();
  }

  get open(): boolean {
    return !this.box.hidden;
  }

  set open(on: boolean) {
    if (this.busy) return;
    this.box.hidden = !on;
    if (!on) return;
    this.show();
    this.cards.get(this.now)?.focus();
  }

  /** One is somewhere else now. */
  set at(name: WorldName) {
    this.now = name;
    this.show();
  }

  private card(name: WorldName): HTMLButtonElement {
    const { title, says } = worldOf(name);
    const b = el('button', '', 'card');
    b.style.setProperty('--shot', `url(${SHOTS[name]})`);
    const map = el('canvas');
    const chart = chartOf(name, 118, 84, 5);
    chart.paint(chart.sheet(map));
    const words = el('span');
    words.append(el('b', title), el('small', says));
    b.append(map, words, el('i'));
    b.addEventListener('click', () => void this.pick(name));
    return b;
  }

  private async pick(name: WorldName): Promise<void> {
    if (this.busy) return;
    const card = this.cards.get(name)!;
    this.busy = true;
    this.at = name;
    this.box.classList.add('busy');
    await this.go(name, (done) => card.style.setProperty('--done', done.toFixed(3)));
    this.box.classList.remove('busy');
    this.busy = false;
    this.open = false;
  }

  private show(): void {
    for (const [name, card] of this.cards) {
      card.classList.toggle('on', name === this.now);
      if (!this.has) continue;
      card.querySelector('.bones')?.remove();
      card.append(bones(this.has(name)));
    }
  }
}
