import { GARAGE } from '../game/garage';
import { MOST, type Gathering, type Member, type Plan } from '../net/gathering';
import { worldOf, type WorldName } from '../world/worlds';
import { $, CROWN, el, shows, sign } from './dom';
import { invites } from './invite';

/** How long a name may be. */
export const LETTERS = 12;
const LAPS = [1, 3, 5] as const;
/** For how many milliseconds it says what became of an invitation. */
const SAYS = 2500;

/** What one is called who gave no name: as the dog who drives. */
export const nameOf = ({ name, make }: Pick<Member, 'name' | 'make'>): string =>
  (name || GARAGE[make].dog).toUpperCase();

/** The slab for worlds of that kind. */
const slabOf = (name: WorldName): '#next-arena' | '#next-race' | '#next-mission' => {
  const { orders, arena } = worldOf(name);
  return orders ? '#next-mission' : arena ? '#next-arena' : '#next-race';
};

/** What can be done on it. */
export interface Asks {
  named(name: string): void;
  tracks(): void;
  missions(): void;
  arenas(): void;
  laps(n: number): void;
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
  private plan: Plan | null = null;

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
    press('#next-race', () => asks.tracks());
    press('#next-mission', () => asks.missions());
    press('#next-arena', () => asks.arenas());
    press('#next-laps', () => {
      const at = LAPS.findIndex((n) => n === this.plan?.laps);
      asks.laps(LAPS[(at + 1) % LAPS.length]!);
    });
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

  private readonly next = shows<string>(() => {
    const { world, laps } = this.plan!;
    const { title } = worldOf(world);
    const is = slabOf(world);
    for (const slab of ['#next-arena', '#next-race', '#next-mission'] as const) {
      $(slab).classList.toggle('on', slab === is);
      $(`${slab} b`).textContent = slab === is ? title : 'PICK';
    }
    $('#next-laps').hidden = is !== '#next-race';
    $('#next-laps').textContent = laps === 1 ? '1 LAP' : `${laps} LAPS`;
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
        li.append(el('small', m.away ? 'AWAY' : m.racing ? 'RACING' : name));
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
    this.plan = plan;
    this.link = link;
    this.next(`${plan.world} ${plan.laps}`);
    this.there(JSON.stringify(members));
    this.box.classList.toggle('mine', mine);
    const boss = members.find((m) => m.leads);
    const go = $('#set-off');
    go.toggleAttribute('disabled', !mine);
    if (room.asking) this.says('Looking who is there');
    else if (start) this.says(`They are racing. You come along in the next one.`);
    else if (members.length < 2) this.says(how);
    else if (mine) this.says('You pick where to. All there? Then off you go!');
    else this.says(`${boss ? nameOf(boss) : 'Somebody'} picks where to, and when.`);
  }

  /** How much of a world that is to be built is there. */
  built(name: WorldName, done: number): void {
    $(slabOf(name)).style.setProperty('--full', done.toFixed(3));
  }
}
