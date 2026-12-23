import { GARAGE, gauges, MAKES, type Make } from '../game/garage';
import { $, CAT, el, sign } from './dom';

const LAPS = [1, 3, 5];

/** Before the race: which vehicle, how many laps, or a mission instead. The vehicle itself stands
 * in the picture. */
export class Picker {
  private readonly box = $('#picker');
  private readonly bars: HTMLElement[] = [];
  private readonly dots: HTMLElement[] = [];

  constructor(
    private make: Make,
    private laps: number,
    /** Another vehicle is looked at. */
    private readonly look: (make: Make) => void,
    race: (make: Make, laps: number) => void,
    missions: () => void,
  ) {
    const to = (m: Make): void => {
      if (m === this.make) return;
      this.make = m;
      this.look(m);
      this.show();
    };
    for (const b of this.box.querySelectorAll<HTMLElement>('.step'))
      b.addEventListener('click', () => this.step(Number(b.dataset.by), to));
    for (const m of MAKES) {
      const b = el('button');
      b.ariaLabel = GARAGE[m].name;
      b.append(el('i'));
      b.style.setProperty('--c', GARAGE[m].color);
      b.addEventListener('click', () => to(m));
      this.dots.push(b);
    }
    $('#dots').append(...this.dots);
    for (const g of gauges(GARAGE[make])) {
      const bar = el('i');
      this.bars.push(bar);
      $('#gauges').append(el('span', g.name), bar);
    }
    const picks = LAPS.map((n) => {
      const b = el('button', n === 1 ? '1 LAP' : `${n} LAPS`, 'slab');
      b.addEventListener('click', () => {
        this.laps = n;
        mark();
      });
      return b;
    });
    const mark = (): void => {
      picks.forEach((b, i) => b.classList.toggle('on', LAPS[i] === this.laps));
    };
    if (!LAPS.includes(laps)) this.laps = 3;
    mark();
    $('#laps').append(...picks);
    $('#race').addEventListener('click', () => race(this.make, this.laps));
    const cats = $('#mission');
    cats.prepend(sign(CAT));
    cats.addEventListener('click', missions);
    addEventListener('keydown', (e) => {
      if (this.box.hidden || document.querySelector('.sheet:not([hidden])')) return;
      if (e.code === 'ArrowLeft') this.step(-1, to);
      else if (e.code === 'ArrowRight') this.step(1, to);
      else if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement))
        race(this.make, this.laps);
    });
    this.show();
  }

  set open(on: boolean) {
    this.box.hidden = !on;
  }

  private step(by: number, to: (m: Make) => void): void {
    to(MAKES[(MAKES.indexOf(this.make) + by + MAKES.length) % MAKES.length]!);
  }

  private show(): void {
    const g = GARAGE[this.make];
    this.box.querySelector('h1')!.textContent = g.name;
    $('#says').textContent = `${g.dog} drives. ${g.says}`;
    gauges(g).forEach((b, i) =>
      this.bars[i]!.style.setProperty('--much', `${Math.round(b.full * 100)}%`),
    );
    this.dots.forEach((d, i) => d.classList.toggle('on', MAKES[i] === this.make));
  }
}
