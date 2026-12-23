import { TEAMS } from '../game/bout';
import { GARAGE } from '../game/garage';
import type { Arena, Rules } from '../world/arena';
import { worldOf, type WorldName } from '../world/worlds';
import { bones, el } from './dom';
import { chartOf, NAVY, type Dot } from './map';
import arena from './shots/arena.webp';
import canyon from './shots/canyon.webp';
import catnap from './shots/catnap.webp';
import convoy from './shots/convoy.webp';
import forest from './shots/forest.webp';
import milk from './shots/milk.webp';
import solo from './shots/solo.webp';
import town from './shots/town.webp';

/** What each looks like, taken by the game itself (scripts/v3-shots.mjs). */
const SHOTS: Partial<Record<WorldName, string>> = {
  forest,
  canyon,
  town,
  milk,
  convoy,
  catnap,
  arena,
  solo,
};

/** Who is there on the map of an arena: two homes and those who hold with each, or everyone for
 * themselves. */
function whoPlays({ homes }: Arena, rules: Rules | undefined): Dot[] {
  const dot = (x: number, y: number, r: number, color: string): Dot => ({
    x,
    y,
    r,
    color,
    edge: NAVY,
  });
  if (rules === 'teams')
    return homes.flatMap(({ x, y }, i) => {
      const { color } = TEAMS[i]!;
      const four = [-1, -0.4, 0.4, 1].map((k) =>
        dot(x * (0.42 + Math.abs(k) * 0.2), y + k * 1300, 3, color),
      );
      return [dot(x, y, 9, color), ...four];
    });
  return Object.values(GARAGE)
    .slice(0, 8)
    .map(({ color }, i) => {
      const a = (i / 8) * Math.PI * 2 + 0.3;
      return dot(Math.cos(a) * 1500, Math.sin(a) * 1150, 3.5, color);
    });
}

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
    const { title, says, arena, rules } = worldOf(name);
    const b = el('button', '', 'card');
    b.style.setProperty('--shot', `url(${SHOTS[name]})`);
    const map = el('canvas');
    const chart = chartOf(name, 118, 84, 5);
    const pen = chart.sheet(map);
    chart.paint(pen);
    if (arena) for (const d of whoPlays(arena, rules)) chart.dot(pen, d);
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
