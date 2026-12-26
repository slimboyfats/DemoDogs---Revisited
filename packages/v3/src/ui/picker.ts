import { GARAGE, gauges, MAKES, type Make } from '../game/garage';
import { TRICKS } from '../tricks/table';
import { worldOf, type WorldName } from '../world/worlds';
import type { Cup } from '../game/cup';
import { standing } from './cups';
import { $, cube, el, PAW, sign } from './dom';
import { strip } from './tour';
import { Where } from './where';

/** What can be done on the picking screen. */
export interface Picks {
  /** Another vehicle is looked at. */
  look(make: Make): void;
  /** To another arena than the one that is there. */
  elsewhere(): void;
  /** Off, in the world that is there. */
  play(make: Make): void;
  /** The cup that is on from its beginning. */
  anew(): void;
}

/** Before it begins: which vehicle, and what to do with it. The vehicle itself stands in the
 * picture. */
export class Picker {
  private readonly box = $('#picker');
  private readonly bars: { readonly name: HTMLElement; readonly bar: HTMLElement }[] = [];
  private readonly dots: HTMLElement[] = [];
  private readonly where: Where;
  /** Whether it is an arena one is in, and no race and no mission. */
  private arena = true;
  /** The cup that is on, if one is. */
  private cup: Cup | null = null;
  /** Whether one cannot be had, as somebody else is in it. */
  taken: (make: Make) => boolean = () => false;
  /** Whether none of them can do more than drive yet: what each can is still in its present. */
  plain: () => boolean = () => false;
  /** Who does what is asked for on it. It is there long before anybody is, and until then one can look
   * through them all the same (`looked`). */
  picks: Picks | null = null;

  constructor(private make: Make) {
    for (const b of this.box.querySelectorAll<HTMLElement>('.step'))
      b.addEventListener('click', () => this.step(Number(b.dataset.by)));
    for (const m of MAKES) {
      const b = el('button');
      b.ariaLabel = GARAGE[m].name;
      b.append(el('i'));
      b.style.setProperty('--c', GARAGE[m].color);
      b.addEventListener('click', () => {
        if (!this.taken(m) && !this.going) this.to(m);
      });
      this.dots.push(b);
    }
    $('#dots').append(...this.dots);
    for (const { name } of gauges(GARAGE[make])) {
      const [says, bar] = [el('span', name), el('i')];
      this.bars.push({ name: says, bar });
      $('#gauges').append(says, bar);
    }
    this.where = new Where($('#where'), () => this.picks?.elsewhere());
    const press = (id: string, does: () => void, first?: SVGElement): void => {
      const b = $(id);
      if (first) b.prepend(first);
      b.addEventListener('click', does);
    };
    press('#play', () => this.goes(), cube());
    press('#anew', () => this.picks?.anew());
    $('#online').prepend(sign(PAW));
    addEventListener('keydown', (e) => {
      if (this.box.hidden || document.querySelector('.sheet:not([hidden])')) return;
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === 'ArrowLeft' && !this.going) this.step(-1);
      else if (e.code === 'ArrowRight' && !this.going) this.step(1);
      else if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement) && this.alone)
        this.goes();
    });
  }

  get open(): boolean {
    return !this.box.hidden;
  }

  set open(on: boolean) {
    this.box.hidden = !on;
    // (it comes in once, and is just there from then on)
    if (!on) this.box.classList.remove('comes');
  }

  /** The one that is looked at. */
  get looked(): Make {
    return this.make;
  }

  /** It is the first thing there is, and comes in from the side. */
  comes(): void {
    this.box.classList.add('comes');
  }

  /** The world one is in, and the cup it is a round of, if it is one. A race and a mission are on no
   * screen: whoever is in one came by its address. */
  at(name: WorldName, cup: Cup | null): void {
    this.arena = worldOf(name).arena !== undefined;
    this.cup = cup;
    this.where.at(name, cup);
    $('#where').hidden = !this.arena;
    this.show();
  }

  /** Whether one is in the middle of a cup: it is driven in the same vehicle to its end. */
  private get going(): boolean {
    return this.cup !== null && this.cup.done.length > 0;
  }

  /** One is driven now, without a tap here, or somebody else has another. */
  shows(make = this.make): void {
    this.make = make;
    this.show();
  }

  private to(make: Make): void {
    if (make === this.make) return;
    this.make = make;
    this.picks?.look(make);
    this.show();
  }

  private step(by: number): void {
    const { length } = MAKES;
    let at = MAKES.indexOf(this.make);
    do at = (at + by + length) % length;
    while (this.taken(MAKES[at]!));
    this.to(MAKES[at]!);
  }

  /** Off they go. */
  private goes(): void {
    this.picks?.play(this.make);
  }

  /** Whether nobody else is on the grid. */
  private get alone(): boolean {
    return !this.box.classList.contains('together');
  }

  private show(): void {
    const { arena, cup, going } = this;
    const g = GARAGE[this.make];
    this.box.querySelector('h1')!.replaceChildren(g.name, el('small', `${g.dog} drives`));
    this.box.classList.toggle('going', going);
    const own = arena && !this.plain() && TRICKS[this.make];
    if (cup && going) $('#says').textContent = standing(cup, this.make, (m) => GARAGE[m].dog);
    else if (own)
      $('#says').replaceChildren(sign(own.sign), el('b', `${own.called}:`), ` ${own.says}`);
    else $('#says').textContent = (arena && g.smashes) || g.says;
    if (cup && going) $('#so-far').replaceChildren(strip(cup, this.make));
    gauges(g, arena).forEach((is, i) => {
      const { name, bar } = this.bars[i]!;
      name.textContent = is.name;
      bar.style.setProperty('--much', `${Math.round(is.full * 100)}%`);
    });
    this.dots.forEach((d, i) => {
      d.classList.toggle('on', MAKES[i] === this.make);
      d.classList.toggle('taken', this.taken(MAKES[i]!));
    });
  }
}
