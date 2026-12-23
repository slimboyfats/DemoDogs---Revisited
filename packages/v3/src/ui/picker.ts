import { GARAGE, gauges, MAKES, type Make } from '../game/garage';
import { worldOf, type WorldName } from '../world/worlds';
import { $, cube, el, PAW, sign } from './dom';
import { Where } from './where';

/** What can be done on the picking screen. */
export interface Picks {
  /** Another vehicle is looked at. */
  look(make: Make): void;
  /** To another arena than the one that is there. */
  elsewhere(): void;
  /** Off, in the world that is there. */
  play(make: Make): void;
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
  /** Whether one cannot be had, as somebody else is in it. */
  taken: (make: Make) => boolean = () => false;

  constructor(
    private make: Make,
    private readonly picks: Picks,
  ) {
    for (const b of this.box.querySelectorAll<HTMLElement>('.step'))
      b.addEventListener('click', () => this.step(Number(b.dataset.by)));
    for (const m of MAKES) {
      const b = el('button');
      b.ariaLabel = GARAGE[m].name;
      b.append(el('i'));
      b.style.setProperty('--c', GARAGE[m].color);
      b.addEventListener('click', () => {
        if (!this.taken(m)) this.to(m);
      });
      this.dots.push(b);
    }
    $('#dots').append(...this.dots);
    for (const { name } of gauges(GARAGE[make])) {
      const [says, bar] = [el('span', name), el('i')];
      this.bars.push({ name: says, bar });
      $('#gauges').append(says, bar);
    }
    this.where = new Where($('#where'), () => picks.elsewhere());
    const press = (id: string, does: () => void, first?: SVGElement): void => {
      const b = $(id);
      if (first) b.prepend(first);
      b.addEventListener('click', does);
    };
    press('#play', () => this.goes(), cube());
    $('#online').prepend(sign(PAW));
    addEventListener('keydown', (e) => {
      if (this.box.hidden || document.querySelector('.sheet:not([hidden])')) return;
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === 'ArrowLeft') this.step(-1);
      else if (e.code === 'ArrowRight') this.step(1);
      else if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement) && this.alone)
        this.goes();
    });
  }

  set open(on: boolean) {
    this.box.hidden = !on;
  }

  /** The world one is in. A race and a mission are on no screen: whoever is in one came by its
   * address. */
  set at(name: WorldName) {
    this.arena = worldOf(name).arena !== undefined;
    this.where.at(name);
    $('#where').hidden = !this.arena;
    this.show();
  }

  /** One is driven now, without a tap here, or somebody else has another. */
  shows(make = this.make): void {
    this.make = make;
    this.show();
  }

  private to(make: Make): void {
    if (make === this.make) return;
    this.make = make;
    this.picks.look(make);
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
    this.picks.play(this.make);
  }

  /** Whether nobody else is on the grid. */
  private get alone(): boolean {
    return !this.box.classList.contains('together');
  }

  private show(): void {
    const { arena } = this;
    const g = GARAGE[this.make];
    this.box.querySelector('h1')!.textContent = g.name;
    $('#says').textContent = `${g.dog} drives. ${(arena && g.smashes) || g.says}`;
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
