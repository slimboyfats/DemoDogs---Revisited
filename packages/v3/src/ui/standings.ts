import { TEAMS } from '../game/bout';
import {
  comes,
  nextOf,
  ROUNDS,
  rulesOf,
  table,
  wins,
  wonBy,
  type Cup,
  type Row,
} from '../game/cup';
import { GARAGE, type Make } from '../game/garage';
import { nth, type Game } from '../game/game';
import { worldOf } from '../world/worlds';
import { Ballot } from './ballot';
import type { Company } from './board';
import { $, CROWN, el, shows, sign } from './dom';
import { standing } from './cups';
import { Strip, type Told } from './feud';
import { strip } from './tour';

/** Milliseconds after it opens: when the first of them is told what they got, and how long after one
 * another; when that is added up, when they go to where that puts them, when it says how one stands,
 * and when all of it has been seen. */
const TIMES = { gets: 850, each: 80, adds: 1750, moves: 2400, says: 2950, seen: 3400 } as const;
/** In how many steps it is added up, and milliseconds between two of them. */
const ADDS = { steps: 11, every: 45 } as const;

/** What can be done on it. */
export interface Ways {
  /** On to the next round, or to the podium. */
  onward(): void;
  leaves(): void;
  /** All there is on it has been seen: time to get the next arena ready. */
  seen(): void;
}

/** One line of it. */
interface Line {
  readonly row: Row;
  readonly li: HTMLElement;
  readonly place: HTMLElement;
  readonly got: HTMLElement;
  readonly all: HTMLElement;
}

/**
 * How a cup stands after a round: everyone as they were before it, then what each of them got for
 * it, and then all of them go to where that puts them.
 */
export class Standings {
  private readonly box = $('#cup');
  private readonly go = $('#onward');
  /** What is still to come, and how many milliseconds it has been open for. */
  private due: { readonly at: number; readonly does: () => void }[] = [];
  private t = 0;
  private lines: Line[] = [];
  /** Where it goes on, and whether one waits for that by now. */
  private next = '';
  private waiting = false;
  /** What the round came to between whoever drives alone and the one that has it in for them. */
  told: Told | null = null;
  private readonly match = new Strip('#cup');
  private readonly ballot: Ballot;

  constructor(
    private readonly game: Game,
    private readonly ways: Ways,
  ) {
    this.ballot = new Ballot({ again: this.go });
    this.go.addEventListener('click', () => ways.onward());
    $('#leaves').addEventListener('click', () => ways.leaves());
  }

  get open(): boolean {
    return !this.box.hidden;
  }

  close(): void {
    this.box.hidden = true;
    this.due.length = 0;
  }

  /** `make`: what the one here drives; `company`: who else plays along, if anybody does. */
  show(cup: Cup, make: Make, company: Company | null): void {
    const { box, game, ways } = this;
    const called = (m: Make): string => game.names.get(m) ?? GARAGE[m].dog;
    const teams = rulesOf(cup) === 'teams';
    const rows = table(cup);
    const last = cup.done.at(-1)!;
    const own = rows.find((r) => r.make === make);
    const over = cup.done.length === ROUNDS;
    this.t = 0;
    box.hidden = false;
    // as they were; whoever was not there yet stands under those who were
    const before = [...rows].sort((a, b) => (a.was || 99) - (b.was || 99) || a.place - b.place);
    this.lines = before.map((row, i) => this.line(row, i, row === own, teams, called));
    const list = box.querySelector('ol')!;
    list.classList.add('new');
    list.replaceChildren(...this.lines.map((l) => l.li));

    const mine = own?.team ?? 0;
    const by = wonBy(last);
    const place = own?.places.at(-1) ?? 0;
    const said = by < 0 ? 'A DRAW!' : by === mine ? 'YOU WIN!' : `${TEAMS[by]!.name} WINS`;
    box.querySelector('h1')!.textContent = teams ? said : nth(place);
    const says = box.querySelector('p')!;
    says.textContent = teams
      ? `${last.sides[mine]!} blocks to ${last.sides[1 - mine]!}.`
      : `${last.had[place - 1] ?? 0} blocks.`;
    box.querySelector('.tour')!.replaceWith(strip(cup, make));
    const tally = box.querySelector<HTMLElement>('.tally')!;
    tally.hidden = !teams;
    const counted = (n: number): void => {
      const all = wins(cup, n);
      tally.replaceChildren(
        ...[mine, 1 - mine].map((k) => {
          const { name, color } = TEAMS[k]!;
          const b = el('b', name);
          b.style.setProperty('--c', color);
          b.append(el('u', String(all[k]!)));
          return b;
        }),
      );
    };
    if (teams) counted(cup.done.length - 1);

    const to = nextOf(cup);
    this.next = to ? `NEXT: ${worldOf(to).title}` : '';
    this.waiting = false;
    this.match.show(this.told, make, true);
    this.along(company);
    this.go.style.removeProperty('--full');
    $('#leaves').textContent = company ? 'LEAVE' : 'MENU';

    const { gets, each, adds, moves, says: speaks, seen } = TIMES;
    // the one who did best is told last
    const order = [...this.lines].sort((a, b) => b.row.places.at(-1)! - a.row.places.at(-1)!);
    this.due = [
      ...order.map((l, i) => ({
        at: gets + i * each,
        does: (): void => {
          l.got.classList.add('on');
          this.tick((i + 1) / order.length);
        },
      })),
      ...Array.from({ length: ADDS.steps }, (_, k) => ({
        at: adds + k * ADDS.every,
        does: (): void => {
          const part = (k + 1) / ADDS.steps;
          for (const { all, row } of this.lines)
            all.textContent = String(row.had + Math.round((row.all - row.had) * part));
          this.tick(part);
        },
      })),
      { at: moves, does: () => this.moves(teams) },
      {
        at: speaks,
        does: () => {
          if (teams) counted(cup.done.length);
          says.textContent = standing(cup, make, called);
          if (over) box.querySelector('h1')!.textContent = this.ends(cup, make);
          this.match.tells();
          if (comes(cup, make) === 1) game.noise('jackpot', game.me.x, game.me.y);
        },
      },
      { at: seen, does: () => ways.seen() },
    ];
  }

  /** What it says in the end. */
  private ends(cup: Cup, make: Make): string {
    const place = comes(cup, make);
    if (place === 1) return rulesOf(cup) === 'teams' ? 'YOU WIN!' : 'TOP DOG!';
    return rulesOf(cup) === 'teams' ? 'SO CLOSE!' : nth(place);
  }

  private tick(up: number): void {
    const { me } = this.game;
    this.game.noise('stack', me.x, me.y, 1.5, up);
  }

  private line(
    row: Row,
    i: number,
    own: boolean,
    teams: boolean,
    called: (make: Make) => string,
  ): Line {
    const { name, color } = GARAGE[row.make];
    const friend = this.game.names.has(row.make);
    const li = el('li', '', own ? 'me' : friend ? 'friend' : '');
    li.style.setProperty('--i', String(i));
    li.style.setProperty('--at', String(i));
    const chip = el('i');
    chip.style.setProperty('--c', teams ? TEAMS[row.team]!.color : color);
    const who = el('span', `${called(row.make)} `);
    who.append(el('small', name));
    const [place, got, all] = [
      el('b', String(row.was || i + 1)),
      el('em', `+${row.all - row.had}`),
      el('span', String(row.had)),
    ];
    li.append(place, chip, who, got, all);
    return { row, li, place, got, all };
  }

  private moves(teams: boolean): void {
    for (const { row, li, place } of this.lines) {
      li.style.setProperty('--at', String(row.place - 1));
      li.classList.toggle('up', row.place < row.was);
      place.textContent = String(row.place);
      if (row.place === 1 && !teams) li.children[2]!.append(sign(CROWN));
    }
    if (this.lines.some(({ row }) => row.was && row.was !== row.place)) {
      const { me } = this.game;
      this.game.noise('flutter', me.x, me.y, 0.8);
    }
  }

  /** So many milliseconds on. */
  step(ms: number): void {
    if (!this.open) return;
    this.t += ms;
    while (this.due[0] && this.due[0].at <= this.t) this.due.shift()!.does();
    this.match.draw();
  }

  /** How much of what is next is there, and whether it is waited for. */
  built(done: number): void {
    this.go.style.setProperty('--full', done.toFixed(3));
  }

  waits(): void {
    this.waiting = true;
    this.goes('ON THE WAY');
  }

  /** It is there, and the one here has said that it can go on. */
  picked(): void {
    this.waiting = false;
  }

  /** Who else plays along: it goes on when all of them have said that it can. */
  along(company: Company | null): void {
    if (!this.waiting) this.goes(this.next || 'TO THE PODIUM');
    this.ballot.draw(company?.votes ?? null);
  }

  private readonly goes = shows<string>((says) => {
    this.go.textContent = says;
  });
}
