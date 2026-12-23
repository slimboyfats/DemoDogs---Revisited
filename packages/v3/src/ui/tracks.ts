import { WORLD_NAMES, worldOf, type WorldName } from '../world/worlds';
import { $, el } from './dom';
import { Chart } from './map';
import canyon from './shots/canyon.webp';
import forest from './shots/forest.webp';
import town from './shots/town.webp';

/** What each looks like, taken by the game itself (scripts/v3-shots.mjs). */
const SHOTS: Readonly<Record<WorldName, string>> = { forest, canyon, town };

/** Which track to race on: a slab on the picking screen, and behind it a sheet with a card for
 * each. The one that is picked is built while its card shows how far that is. */
export class Tracks {
  private readonly sheet = $('#tracks');
  private readonly slab = $('#track');
  private readonly cards = new Map<WorldName, HTMLButtonElement>();
  private busy = false;

  constructor(
    private now: WorldName,
    private readonly go: (name: WorldName, told: (done: number) => void) => Promise<void>,
  ) {
    for (const name of WORLD_NAMES) this.cards.set(name, this.card(name));
    $('#tracks > div').append(...this.cards.values());
    this.slab.addEventListener('click', () => (this.open = true));
    // beside the cards is out again
    this.sheet.addEventListener('click', (e) => {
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
    return !this.sheet.hidden;
  }

  set open(on: boolean) {
    if (this.busy) return;
    this.sheet.hidden = !on;
    if (on) this.cards.get(this.now)!.focus();
  }

  /** The race is somewhere else now. */
  set at(name: WorldName) {
    this.now = name;
    this.show();
  }

  private card(name: WorldName): HTMLButtonElement {
    const { title, says, course, cut } = worldOf(name);
    const b = el('button', '', 'card');
    b.style.setProperty('--shot', `url(${SHOTS[name]})`);
    const map = el('canvas');
    const chart = new Chart(course(), cut, 118, 84, 5);
    chart.paint(chart.sheet(map));
    const words = el('span');
    words.append(el('b', title), el('small', says));
    b.append(map, words, el('i'));
    b.addEventListener('click', () => void this.pick(name));
    return b;
  }

  private async pick(name: WorldName): Promise<void> {
    if (this.busy) return;
    if (name !== this.now) {
      const card = this.cards.get(name)!;
      this.busy = true;
      this.at = name;
      this.sheet.classList.add('busy');
      await this.go(name, (done) => card.style.setProperty('--done', done.toFixed(3)));
      this.sheet.classList.remove('busy');
      this.busy = false;
    }
    this.open = false;
  }

  private show(): void {
    for (const [name, card] of this.cards) card.classList.toggle('on', name === this.now);
    const { title, course, cut } = worldOf(this.now);
    const chart = new Chart(course(), cut, 84, 54, 4);
    chart.paint(chart.sheet(this.slab.querySelector('canvas')!));
    this.slab.querySelector('b')!.textContent = title;
  }
}
