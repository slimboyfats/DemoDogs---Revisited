import { GARAGE, gauges, MAKES, type Make } from '../game/garage';
import { ARENA_NAMES, worldOf, type ArenaName } from '../world/worlds';
import { $, CAT, cube, el, PAW, sign } from './dom';

const LAPS = [1, 3, 5];

/** What can be done on the picking screen. */
export interface Picks {
  /** Another vehicle is looked at. */
  look(make: Make): void;
  /** Off into an arena. */
  play(make: Make, name: ArenaName): void;
  race(make: Make, laps: number): void;
  missions(): void;
}

/** A row of slabs of which one is picked. */
class Choice<T> {
  private readonly slabs: readonly HTMLElement[];

  constructor(
    row: HTMLElement,
    private readonly all: readonly T[],
    now: T,
    says: (one: T) => string,
    picked: (one: T) => void,
  ) {
    this.slabs = all.map((one) => {
      const b = el('button', says(one), 'slab');
      b.addEventListener('click', () => {
        this.now = one;
        picked(one);
      });
      return b;
    });
    row.append(...this.slabs);
    this.now = now;
  }

  set now(one: T) {
    this.slabs.forEach((b, i) => b.classList.toggle('on', this.all[i] === one));
  }
}

/** Before it begins: which vehicle, and what to do with it. The arena comes first; races and
 * missions are behind it, on the other side. The vehicle itself stands in the picture. */
export class Picker {
  private readonly box = $('#picker');
  private readonly bars: { readonly name: HTMLElement; readonly bar: HTMLElement }[] = [];
  private readonly dots: HTMLElement[] = [];
  private readonly sides: Choice<ArenaName>;
  /** Whether one cannot be had, as somebody else is in it. */
  taken: (make: Make) => boolean = () => false;

  constructor(
    private make: Make,
    private laps: number,
    private side: ArenaName,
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
    if (!LAPS.includes(laps)) this.laps = 3;
    new Choice(
      $('#laps'),
      LAPS,
      this.laps,
      (n) => (n === 1 ? '1 LAP' : `${n} LAPS`),
      (n) => (this.laps = n),
    );
    this.sides = new Choice(
      $('#sides'),
      ARENA_NAMES,
      side,
      (n) => worldOf(n).title,
      (n) => (this.side = n),
    );
    const press = (id: string, does: () => void, first?: SVGElement): void => {
      const b = $(id);
      if (first) b.prepend(first);
      b.addEventListener('click', does);
    };
    press('#play', () => this.goes(), cube());
    press('#race', () => this.goes());
    press('#mission', () => picks.missions(), sign(CAT));
    press('#more', () => (this.roads = true));
    press('#less', () => (this.roads = false), cube());
    $('#online').prepend(sign(PAW));
    addEventListener('keydown', (e) => {
      if (this.box.hidden || document.querySelector('.sheet:not([hidden])')) return;
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === 'ArrowLeft') this.step(-1);
      else if (e.code === 'ArrowRight') this.step(1);
      else if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement) && this.alone)
        this.goes();
    });
    this.show();
  }

  set open(on: boolean) {
    this.box.hidden = !on;
  }

  /** Whether the side with the races and the missions is up. */
  get roads(): boolean {
    return this.box.classList.contains('roads');
  }

  set roads(on: boolean) {
    this.box.classList.toggle('roads', on);
    this.show();
  }

  /** Which arena one was in last. */
  set arena(name: ArenaName) {
    this.sides.now = this.side = name;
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
    const { make, picks } = this;
    if (this.roads) picks.race(make, this.laps);
    else picks.play(make, this.side);
  }

  /** Whether nobody else is on the grid. */
  private get alone(): boolean {
    return !this.box.classList.contains('together');
  }

  private show(): void {
    const g = GARAGE[this.make];
    const { roads } = this;
    this.box.querySelector('h1')!.textContent = g.name;
    $('#says').textContent = `${g.dog} drives. ${roads ? g.says : (g.smashes ?? g.says)}`;
    gauges(g, !roads).forEach((is, i) => {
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
