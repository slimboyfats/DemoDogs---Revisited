import { GARAGE } from '../game/garage';
import { nth, type Game } from '../game/game';
import { after, worldOf } from '../world/worlds';
import { $, el } from './dom';

export const clock = (s: number): string => {
  const t = Math.round(s * 10);
  return `${Math.floor(t / 600)}:${String(Math.floor(t / 10) % 60).padStart(2, '0')}.${t % 10}`;
};

/** Who came in where. Those still out on the track are filled in as they come home. */
export class Board {
  private readonly box = $('#board');
  private was = '';

  constructor(
    private readonly game: Game,
    again: () => void,
    other: () => void,
    next: () => void,
  ) {
    $('#next').addEventListener('click', next);
    $('#again').addEventListener('click', again);
    $('#other').addEventListener('click', other);
  }

  close(): void {
    this.box.hidden = true;
    this.was = '';
  }

  draw(): void {
    const { mark, race } = this.game;
    const order = race.rank();
    const is = order.map((e) => `${e.make}${e.time ?? ''}${e.wrecks}`).join();
    if (is === this.was) return;
    this.was = is;
    const list = this.box.querySelector('ol')!;
    // its lines come in one after another as it opens, and only then
    list.classList.toggle('new', this.box.hidden !== false);
    this.box.hidden = false;
    this.box.querySelector('h1')!.textContent = nth(mark.place);
    $('#next').textContent = `NEXT: ${worldOf(after(this.game.world.name)).title}`;
    this.box.querySelector('p')!.textContent =
      mark.place === 1 ? 'First home. Good dog!' : `${mark.place - 1} to catch next time.`;
    list.replaceChildren(
      ...order.map((e, i) => {
        const { name, dog, color } = GARAGE[e.make];
        const li = el('li', '', e === mark ? 'me' : '');
        li.style.setProperty('--i', String(i));
        const chip = el('i');
        chip.style.setProperty('--c', color);
        const who = el('span', `${dog} `);
        who.append(el('small', name));
        const wrecks = e.wrecks ? `${e.wrecks} WRECKED` : '';
        li.append(
          el('b', String(e.place)),
          chip,
          who,
          el('small', wrecks),
          el('span', e.time === null ? 'racing' : clock(e.time)),
        );
        return li;
      }),
    );
  }
}
