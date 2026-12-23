import { GARAGE } from '../game/garage';
import { nth, type Game } from '../game/game';
import type { Mission } from '../game/mission';
import { after, worldOf } from '../world/worlds';
import { $, BONE, el, sign, TICK } from './dom';

export const clock = (s: number): string => {
  const t = Math.round(s * 10);
  return `${Math.floor(t / 600)}:${String(Math.floor(t / 10) % 60).padStart(2, '0')}.${t % 10}`;
};
/** The same without the tenths: for what is to be done in so many. */
const about = (s: number): string => clock(s).slice(0, -2);

/** Who came in where, those still out on the track filled in as they come home; or how a mission
 * went. */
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
    const { mission } = this.game;
    if (mission) this.tells(mission);
    else this.places();
  }

  /** What stands on it, its lines coming in one after another as it opens, and only then. */
  private show(head: string, says: string, again: string, lines: readonly HTMLElement[]): void {
    const list = this.box.querySelector('ol')!;
    list.classList.toggle('new', this.box.hidden !== false);
    this.box.hidden = false;
    this.box.querySelector('h1')!.textContent = head;
    this.box.querySelector('p')!.textContent = says;
    $('#again').textContent = again;
    const { name } = this.game.world;
    const to = after(name);
    $('#next').hidden = to === name;
    $('#next').textContent = `NEXT: ${worldOf(to).title}`;
    lines.forEach((li, i) => li.style.setProperty('--i', String(i)));
    list.replaceChildren(...lines);
  }

  private places(): void {
    const { mark, race } = this.game;
    const order = race.rank();
    const is = order.map((e) => `${e.make}${e.time ?? ''}${e.wrecks}`).join();
    if (is === this.was) return;
    this.was = is;
    const says =
      mark.place === 1 ? 'First home. Good dog!' : `${mark.place - 1} to catch next time.`;
    const lines = order.map((e) => {
      const { name, dog, color } = GARAGE[e.make];
      const li = el('li', '', e === mark ? 'me' : '');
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
    });
    this.show(nth(mark.place), says, 'RACE AGAIN', lines);
  }

  /** The three bones there are to be had, and what for; or, of one that was lost, how far it
   * went. */
  private tells(m: Mission): void {
    if (this.was) return;
    this.was = 'told';
    const line = (
      is: typeof BONE | typeof TICK,
      has: boolean,
      what: string,
      came: string,
    ): HTMLElement => {
      const li = el('li', '', has ? 'told on' : 'told');
      li.append(sign(is, has ? 'on' : ''), el('span', what), el('span', came));
      return li;
    };
    const { orders, clock: took, hearts, lives } = m;
    const boom = `${this.game.mark.wrecks} blown up by you.`;
    if (m.over === 'lost') {
      const lines = orders.tasks.map((t) => {
        const [gone, all] = m.done(t);
        return line(TICK, gone >= all, t.says, `${gone}/${all}`);
      });
      this.show('NEXT TIME!', boom, 'TRY AGAIN', lines);
      return;
    }
    const [done, quick, whole] = m.bones;
    const lost = hearts - lives;
    this.show('GOOD DOGS!', boom, 'ONCE MORE', [
      line(BONE, done, `${worldOf(this.game.world.name).title} DONE`, ''),
      line(BONE, quick, `FASTER THAN ${about(orders.quick)}`, about(took)),
      line(BONE, whole, 'NO VEHICLE LOST', lost ? `${lost} lost` : 'none'),
    ]);
  }
}
