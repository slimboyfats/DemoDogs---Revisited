import { GARAGE } from '../game/garage';
import { MOST, type Gathering, type Member } from '../net/gathering';
import { worldOf, type WorldName } from '../world/worlds';
import { $, CROWN, el, shows, sign } from './dom';
import { invites } from './invite';

/** How long a name may be. */
export const LETTERS = 12;
/** For how many milliseconds it says what became of an invitation. */
const SAYS = 2500;

/** What one is called who gave no name: as the dog who drives. */
export const nameOf = ({ name, make }: Pick<Member, 'name' | 'make'>): string =>
  (name || GARAGE[make].dog).toUpperCase();

/** What can be done on it. */
export interface Asks {
  named(name: string): void;
  arenas(): void;
  start(): void;
  leave(): void;
  /** To a room that nobody has the link to. */
  anew(): void;
}

/** Who is there to drive together, what is next, and who picks that: on the card of the picking
 * screen, where the vehicle is told of when one drives alone. */
export class Lobby {
  private readonly card = $('#card');
  private readonly box = $('#lobby');
  private readonly list = $('#there');
  private readonly name = el('input');
  /** The next free place, for somebody one asks along, and what is to be sent to them; and the way
   * to another room. */
  private readonly free = el('li', '', 'free');
  private readonly other = el('li', '', 'free other');
  private link: string | undefined;

  constructor(name: string, asks: Asks) {
    const { name: input } = this;
    Object.assign(input, { type: 'text', maxLength: LETTERS, value: name, spellcheck: false });
    input.enterKeyHint = 'done';
    input.ariaLabel = 'Your name';
    input.addEventListener('input', () => asks.named(input.value.trim()));
    input.addEventListener('keydown', (e) => {
      if (e.code === 'Enter') input.blur();
    });
    const press = (id: string, does: () => void): void =>
      $(id).addEventListener('click', () => {
        input.blur();
        does();
      });
    press('#next-arena', () => asks.arenas());
    press('#set-off', () => asks.start());
    press('#leave', () => asks.leave());
    const invite = el('button', 'INVITE', 'slab');
    this.free.append(invite);
    invite.addEventListener('click', () => {
      input.blur();
      void invites(this.link ?? '').then((said) => {
        invite.textContent = said || 'INVITE';
        setTimeout(() => (invite.textContent = 'INVITE'), SAYS);
      });
    });
    const anew = el('button', 'NEW ROOM', 'slab');
    this.other.append(anew);
    anew.addEventListener('click', () => asks.anew());
  }

  get open(): boolean {
    return !this.box.hidden;
  }

  set open(on: boolean) {
    this.box.hidden = !on;
    this.card.classList.toggle('together', on);
    $('#picker').classList.toggle('together', on);
  }

  /** What there is to say, when there is nothing else to be shown yet. */
  readonly says = shows<string>((text) => {
    this.box.querySelector('p')!.textContent = text;
  });

  private readonly next = shows<WorldName>((name) => {
    $('#next-arena b').textContent = worldOf(name).title;
  });

  private readonly there = shows<string>((is) => {
    const all = JSON.parse(is) as Member[];
    const typing = document.activeElement === this.name;
    this.list.replaceChildren(
      ...all.map((m) => {
        const { name, color } = GARAGE[m.make];
        const li = el('li', '', `${m.me ? 'me' : ''} ${m.away ? 'away' : ''}`);
        li.style.setProperty('--c', color);
        if (m.me) this.name.placeholder = GARAGE[m.make].dog;
        li.append(m.me ? this.name : el('span', nameOf(m)));
        if (m.leads) li.append(sign(CROWN));
        li.append(el('small', m.away ? 'AWAY' : m.racing ? 'PLAYING' : name));
        return li;
      }),
    );
    if (this.link && all.length < MOST) this.list.append(this.free);
    if (this.link && all.length === 1) this.list.append(this.other);
    // to be moved takes a thing out of one's hands
    if (typing) this.name.focus();
  });

  /** How it is now. `how`: what another has to do to come along; `link`: what they have to open. */
  show(room: Gathering, how: string, link?: string): void {
    const { members, plan, mine, start } = room;
    this.link = link;
    this.next(plan.world);
    this.there(JSON.stringify(members));
    this.box.classList.toggle('mine', mine);
    const boss = members.find((m) => m.leads);
    const go = $('#set-off');
    go.toggleAttribute('disabled', !mine);
    if (room.asking) this.says('Looking who is there');
    else if (start) this.says('They are playing. You come along in the next one.');
    else if (members.length < 2) this.says(how);
    else if (mine) this.says('You pick where to, and when.');
    else this.says(`${boss ? nameOf(boss) : 'Somebody'} picks where to, and when.`);
  }

  /** How much of a world that is to be built is there. */
  built(done: number): void {
    $('#next-arena').style.setProperty('--full', done.toFixed(3));
  }
}
