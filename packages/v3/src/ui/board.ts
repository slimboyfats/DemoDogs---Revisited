import { TEAMS, type Bout } from '../game/bout';
import { GARAGE } from '../game/garage';
import { nth, type Game } from '../game/game';
import type { Mission } from '../game/mission';
import type { Votes } from '../net/picks';
import { after, worldOf } from '../world/worlds';
import { $, BONE, el, sign, TICK } from './dom';
import { Ballot } from './ballot';
import { Strip, type Told } from './feud';
import { grudge, titles } from './stakes';

export const clock = (s: number): string => {
  const t = Math.round(s * 10);
  return `${Math.floor(t / 600)}:${String(Math.floor(t / 10) % 60).padStart(2, '0')}.${t % 10}`;
};
/** The same without the tenths: for what is to be done in so many. */
const about = (s: number): string => clock(s).slice(0, -2);

/** How much of what the others have one has to have for it to have been a near thing. */
const CLOSE = 0.8;

/** What there is to know of those who play together once it is over here. */
export interface Company {
  /** Whether the one here picks what is next, and what whoever does is called. */
  readonly mine: boolean;
  readonly boss: string;
  /** Who is waited for until it goes on, now that it is picked. */
  readonly waits: string;
  /** After a round everybody picks what is next, and that is what they have picked so far. */
  readonly votes: Votes | null;
}

/** Who came in where, those still out on the track filled in as they come home; or how a mission
 * went. */
export class Board {
  /** The others, if one does not play alone. */
  company: Company | null = null;
  /** The most the one here ever had in this arena before the round that is over. */
  best = 0;
  /** What that round came to between them and the one that has it in for them, or among friends. */
  told: Told | null = null;
  /** What there is on the button that goes on, if that is something of its own. */
  goes: string | null = null;
  private readonly strip = new Strip('#board');
  private readonly ballot = new Ballot({ again: $('#again'), next: $('#next') });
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
    const { mission, bout } = this.game;
    if (mission) this.tells(mission);
    else if (bout) this.rounds(bout);
    else this.places();
    this.strip.draw();
    this.ballot.draw(this.company?.votes ?? null);
  }

  /** How much of the arena that is next is there. */
  built(done: number): void {
    this.ballot.built(done);
  }

  /** What stands on it, its lines coming in one after another as it opens, and only then. */
  private show(head: string, says: string, again: string, lines: readonly HTMLElement[]): void {
    const { box, company } = this;
    const list = box.querySelector('ol')!;
    const opens = box.hidden !== false;
    list.classList.toggle('new', opens);
    box.hidden = false;
    const h1 = box.querySelector('h1')!;
    h1.textContent = head;
    h1.style.setProperty('--n', String(head.length));
    // of several who race together one picks what is next
    const picks = !company || company.mine || company.votes !== null;
    const waits = company?.waits;
    box.querySelector('p')!.textContent = waits
      ? `On it goes as soon as ${waits} is home.`
      : picks
        ? says
        : `${says} ${company.boss} picks what is next.`;
    $('#again').textContent = waits ? 'GO NOW' : again;
    $('#again').hidden = !picks;
    const { name } = this.game.world;
    const to = after(name);
    $('#next').hidden = to === name || !picks;
    $('#next').textContent = `NEXT: ${worldOf(to).title}`;
    $('#other').textContent = !company || company.mine ? 'MENU' : 'LEAVE';
    if (opens) {
      this.strip.show(this.told, this.game.mark.make);
      this.ballot.built(1);
    }
    lines.forEach((li, i) => li.style.setProperty('--i', String(i)));
    list.replaceChildren(...lines);
  }

  /** Whether what is to stand on it is something else than what stands on it. */
  private news(is: string): boolean {
    const { mine, boss, waits, votes } = this.company ?? {};
    const now = `${is} ${JSON.stringify([mine, boss, waits, Boolean(votes)])}`;
    if (now === this.was) return false;
    this.was = now;
    return true;
  }

  /** Who had how much at the end of a round: what each brought home, or has on. */
  private rounds(b: Bout): void {
    if (!this.news('round')) return;
    const { vehicles, race, names, me } = this.game;
    const has = (i: number): number => b.share(i);
    const order = vehicles.map((_, i) => i).sort((p, q) => has(q) - has(p));
    const own = vehicles.indexOf(me);
    const named = titles(b, own);
    const lines = order.map((i, at) => {
      const e = race.entries[i]!;
      const { name, dog, color } = GARAGE[e.make];
      const friend = names.get(e.make);
      const li = el('li', '', vehicles[i] === me ? 'me' : friend ? 'friend' : '');
      const chip = el('i');
      chip.style.setProperty('--c', b.teams ? TEAMS[vehicles[i]!.team]!.color : color);
      const who = el('span', `${friend ?? dog} `);
      who.append(el('small', name));
      const did = named[i] || (e.wrecks ? `${e.wrecks} WRECKED` : '');
      const what = el('small', did, named[i] ? 'title' : '');
      li.append(el('b', String(at + 1)), chip, who, what, el('span', `${has(i)}`));
      return li;
    });
    const place = order.indexOf(own) + 1;
    const mine = has(own);
    const { best, told } = this;
    const near =
      mine > best * CLOSE
        ? `Only ${best - mine + 1} short of your best!`
        : best
          ? `Your best: ${best}.`
          : '';
    // where a match is on there is more than enough to be read below
    const beat = mine > best ? 'Your best yet!' : told ? '' : near;
    const owes = told ? '' : grudge(this.game, b);
    const goes = this.goes ?? told?.goes ?? 'ONCE MORE';
    if (!b.teams) {
      const says =
        place === 1 ? 'The biggest pile of them all.' : `${has(order[0]!) - mine + 1} more to win.`;
      this.show(nth(place), `${says} ${beat} ${owes}`, goes, lines);
      return;
    }
    const [ours, theirs] = [b.score(me.team), b.score(1 - me.team)];
    const says = `${ours} blocks to ${theirs}, ${mine || 'none'} of them yours. ${beat} ${owes}`;
    const lost = ours > theirs * CLOSE ? 'SO CLOSE!' : `${TEAMS[1 - me.team]!.name} WINS`;
    this.show(b.won ? 'YOU WIN!' : b.even ? 'A DRAW!' : lost, says, goes, lines);
  }

  private places(): void {
    const { mark, race, names } = this.game;
    const order = race.rank();
    if (!this.news(order.map((e) => `${e.make}${e.time ?? ''}${e.wrecks}`).join())) return;
    const says =
      mark.place === 1 ? 'First home. Good dog!' : `${mark.place - 1} to catch next time.`;
    const lines = order.map((e) => {
      const { name, dog, color } = GARAGE[e.make];
      const friend = names.get(e.make);
      const li = el('li', '', e === mark ? 'me' : friend ? 'friend' : '');
      const chip = el('i');
      chip.style.setProperty('--c', color);
      const who = el('span', `${friend ?? dog} `);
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
    if (!this.news('told')) return;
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
    const { mark, race, names } = this.game;
    const theirs = race.entries.filter((e) => e !== mark && names.has(e.make));
    const by = theirs.map((e) => `, ${e.wrecks} by ${names.get(e.make)!}`).join('');
    const boom = `${mark.wrecks} blown up by you${by}.`;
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
