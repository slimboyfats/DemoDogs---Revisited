import { TEAMS } from '../game/bout';
import { comes, leads, type Cup } from '../game/cup';
import { GARAGE, type Make } from '../game/garage';
import type { Game } from '../game/game';
import type { Company } from './board';
import { $, el, shows } from './dom';

/** Seconds from when the golden cup is there until it says whose it is, and from the start of it all
 * until one can go on: whoever taps twice on the way there has seen it all the same. */
const SAYS = 0.35;
const WAITS = 2.2;
/** How high over the ground the name of somebody is who does not stand on it. */
const OVER = 34;

/** What can be done there. */
export interface Exits {
  /** Another cup, for whoever picks what is next; back to the others for whoever does not. */
  onward(): void;
  leaves(): void;
}

/** What it says over the podium: who stands on it, whose cup it is, and where one goes from there. */
export class Crowning {
  private readonly box = $('#podium');
  private readonly tags: HTMLElement[] = [];
  private own: HTMLElement | null = null;

  constructor(
    private readonly game: Game,
    exits: Exits,
  ) {
    $('#another').addEventListener('click', () => exits.onward());
    $('#home').addEventListener('click', () => exits.leaves());
  }

  get open(): boolean {
    return !this.box.hidden;
  }

  close(): void {
    this.box.hidden = true;
  }

  /** `make`: what the one here drives; `company`: who else plays along, if anybody does. */
  show(cup: Cup, make: Make, company: Company | null): void {
    const { box, game, tags } = this;
    const { podium } = game;
    if (!podium) return;
    const called = (m: Make): string => game.names.get(m) ?? GARAGE[m].dog;
    const won = comes(cup, make) === 1;
    const side = TEAMS[leads(cup)]?.name;
    const first = podium.steps[0]?.v;
    const who = side ?? (first ? called(first.name as Make) : 'NOBODY');
    box.querySelector('h1')!.textContent = won ? 'YOU WIN THE CUP!' : `${who} WINS THE CUP`;
    box.classList.toggle('won', won);
    tags.length = 0;
    for (const { v } of podium.steps) {
      const tag = el('b', called(v.name as Make), v === game.me ? 'me' : '');
      tag.style.setProperty('--c', GARAGE[v.name].color);
      tags.push(tag);
    }
    this.own = podium.steps.some(({ v }) => v === game.me) ? null : el('b', 'YOU', 'me there');
    box.querySelector('.feet')!.replaceChildren(...tags, ...(this.own ? [this.own] : []));
    this.along(company);
    $('#home').textContent = company ? 'LEAVE' : 'MENU';
    box.classList.remove('says', 'ready');
    box.hidden = false;
  }

  /** Who else plays along: who of them picks what is next may change. */
  along(company: Company | null): void {
    this.goes(!company || company.mine ? 'ANOTHER CUP' : 'TO THE OTHERS');
  }

  private readonly goes = shows<string>((says) => {
    $('#another').textContent = says;
  });

  /** Once a picture. */
  draw(): void {
    const { box, game, own, tags } = this;
    const { podium, me, view } = game;
    if (!this.open || !podium) return;
    box.classList.toggle('says', podium.won > SAYS);
    box.classList.toggle('ready', podium.t > WAITS);
    const puts = (tag: HTMLElement, x: number, y: number, z: number): void => {
      const [u, t] = view.spot(x, y, z);
      const [a, b] = [(u * innerWidth).toFixed(1), (t * innerHeight).toFixed(1)];
      tag.style.transform = `translate(${a}px, ${b}px)`;
    };
    for (const [k, s] of podium.steps.entries()) {
      const tag = tags[k]!;
      puts(tag, ...podium.foot(s));
      tag.classList.toggle('there', s.there);
    }
    if (own) puts(own, me.x, me.y, me.z + OVER);
  }
}
