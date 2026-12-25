import { sq } from '../engine/exact';
import { TEAMS, type Bout } from '../game/bout';
import { GARAGE } from '../game/garage';
import { nth, type Game } from '../game/game';
import type { Vehicle } from '../game/vehicle';
import type { Clear } from './clear';
import { $, again, CROWN, cube, el, HORNS, shows, sign, STAR } from './dom';
import { atStake, toNext } from './stakes';
import { Counts } from './sums';

/** From how many cubes on they are worth a trip home, and it says so. */
const PLENTY = 400;
/** How far off one still sees whose side somebody is on, and from how many cubes on that is seen from
 * anywhere; fewer than `least` are not told. */
const SEES = { far: 1300, rich: 400, least: 25 } as const;
/** How big what stands over somebody is, near by and far off, and how far off that is; and how far
 * from the top of the page it stays. */
const SIZES = { near: 1, far: 0.72, by: 1300, top: 46 } as const;
/** So near to one another on the page the further one of two is not told, and one that was not has to
 * get so much further out of the way first, or it would come and go. Words in the middle at the top,
 * as wide as that to both sides, have their place to themselves. */
const APART = { x: 30, y: 15, again: 1.4, words: 140 } as const;
/** How much room one takes itself: so far to both sides, and so high. */
const TAKES = { wide: 26, high: 20 } as const;
/** How many stand on the list where everyone is for themselves. */
const BEST = 3;
/** Who leads is seen and need not be read: the half of whoever does gets bigger and the other one
 * smaller, by so much once they are ahead by such a part (`by`) of all there is at home, or of `from` cubes
 * while that is less. And one of them has a crown, who has to be ahead by so many cubes and such a part,
 * or it would go to and fro. */
const LEADS = { grows: 0.15, shrinks: 0.24, by: 0.35, from: 3000, least: 20, part: 0.01 } as const;
/** What is as light as that, 0 to 1, has dark letters on it. */
const LIGHT = 0.43;

/** Whether white letters could not be read on it. */
function light(color: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => sq(parseInt(color.slice(i, i + 2), 16) / 255));
  return 0.21 * r! + 0.72 * g! + 0.07 * b! > LIGHT;
}

const minutes = (s: number): string => {
  const t = Math.ceil(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
const thousands = (n: number): string => n.toLocaleString('en-US');

/** One of the two halves of the board over the picture: what a side has. */
class Side {
  readonly box = el('b');

  readonly is = shows<number>((team) => {
    this.box.style.setProperty('--c', TEAMS[team]!.color);
  });

  readonly has = shows<number>((now, before = 0) => {
    this.box.textContent = thousands(now);
    // it comes in cube after cube: a flash now and then says as much, and a dark one that some go
    const t = performance.now();
    if (now === before || t < this.next) return;
    this.next = t + 420;
    this.box.classList.remove(now > before ? 'down' : 'up');
    again(this.box, now > before ? 'up' : 'down');
  });
  private next = 0;

  /** How far ahead of the other one it is, -1 to 1. */
  readonly ahead = shows<number>((k) => {
    const size = 1 + k * (k > 0 ? LEADS.grows : LEADS.shrinks);
    this.box.style.setProperty('--size', size.toFixed(3));
  });

  readonly crown = shows<boolean>((on, before) => {
    this.box.classList.toggle('crown', on);
    this.box.classList.remove('takes');
    if (on && before === false) again(this.box, 'takes');
  });
}

/** Over somebody: whose side they are on, what they carry, who it is if that is a person or the one
 * that has it in for whoever plays here, and a crown if they are ahead of all the others in a cup. */
class Tag {
  readonly box = el('b');
  private readonly n = el('span');
  private readonly price = el('em');
  private seen = true;

  constructor(
    private readonly name: string,
    color: string,
    friend: boolean,
    readonly leads: boolean,
    readonly foe: boolean,
  ) {
    const plain = light(color) ? 'light' : '';
    this.box.className = friend ? 'mate' : leads ? 'leads' : foe ? 'foe' : plain;
    this.box.style.setProperty('--c', color);
    if (leads) this.box.append(sign(CROWN));
    else if (foe) this.box.append(sign(HORNS, 'horns'));
    this.box.append(name, this.n, this.price);
  }

  /** What there is on their head. */
  readonly wanted = shows<number>((n) => {
    this.price.replaceChildren(...(n ? [sign(STAR), `+${n}`] : []));
    this.box.classList.toggle('wanted', n > 0);
  });

  private readonly has = shows<number>((n) => {
    this.n.textContent = n ? String(n) : '';
    this.box.classList.toggle('bare', !n && !this.name && !this.leads);
    this.box.classList.toggle('rich', n >= PLENTY);
  });

  hide(): void {
    if (this.seen) this.box.style.display = 'none';
    this.seen = false;
  }

  /** How much room it has to have about it to be there. */
  get room(): number {
    return this.seen ? 1 : APART.again;
  }

  put(x: number, y: number, size: number, n: number): void {
    if (!this.seen) this.box.style.display = '';
    this.seen = true;
    this.has(n < SEES.least ? 0 : n);
    this.box.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${size.toFixed(2)})`;
  }
}

/**
 * What lies over the picture of a round in an arena: what both sides have and how long it goes on,
 * what one carries oneself, what the others carry over each of them, and whom what came out of a
 * crate would go for.
 */
export class Round {
  private readonly score = $('#score');
  private readonly haul = $('#haul');
  private readonly aim: Element = $('#aim');
  private readonly sides = [new Side(), new Side()] as const;
  private readonly clock = el('span');
  /** What goes on just now that does not in every round, and for how much longer. */
  private readonly twist = el('em');
  private readonly counts: Counts;
  /** One for each of them, by its place in the list; none for the one here. */
  private tags: (Tag | null)[] = [];
  private aims = false;
  /** Which of the two halves has the crown. */
  private first = -1;
  /** Which round they are of. */
  private of: Bout | null = null;

  constructor(
    private readonly game: Game,
    private readonly tops: Clear,
  ) {
    const [ours, theirs] = this.sides;
    this.score.append(ours.box, this.clock, theirs.box, this.twist);
    this.haul.querySelector('.count')!.prepend(cube());
    this.counts = new Counts(game, $('#sums'));
  }

  private readonly time = shows<string>((now) => {
    this.clock.textContent = now;
  });
  private readonly twists = shows<string>((now) => {
    this.twist.textContent = now;
    this.twist.hidden = !now;
  });
  private readonly late = shows<boolean>((now) => {
    this.clock.classList.toggle('late', now);
  });
  private readonly own = shows<number>((now, before = 0) => {
    const box = this.haul.querySelector<HTMLElement>('.count')!;
    box.querySelector('b')!.textContent = String(now);
    if (now > before + 5) again(box, 'up');
  });
  private readonly gets = shows<string>((now) => {
    this.haul.style.setProperty('--load', now);
  });
  private readonly says = shows<string>((now) => {
    const chip = this.haul.querySelector<HTMLElement>('.chip')!;
    chip.textContent = now;
    chip.hidden = !now;
  });
  private readonly stake = shows<string>((now) => {
    this.haul.dataset['stake'] = now;
  });
  private readonly best = shows<string>((now) => {
    const list = this.haul.querySelector('ol')!;
    list.replaceChildren(
      ...now
        .split('\n')
        .filter(Boolean)
        .map((l) => {
          const [place, name, n, color, mine, leads] = l.split('\t');
          const li = el('li', '', mine ? 'me' : '');
          li.style.setProperty('--c', color!);
          const who = el('span', name);
          if (leads) who.append(sign(CROWN));
          li.append(el('b', place), who, el('i', n));
          return li;
        }),
    );
  });

  /** Another round, or none: nothing of the old one is left. */
  private begins(bout: Bout | null): void {
    this.of = bout;
    this.tags = [];
    $('#tags').replaceChildren();
    this.score.hidden = this.haul.hidden = !bout;
    this.score.classList.toggle('solo', Boolean(bout && !bout.teams));
    // the list of where everyone is for themselves is not there where there are two sides
    this.best('');
    this.aim.toggleAttribute('hidden', true);
    this.aims = false;
    this.first = -1;
    if (!bout) return;
    const { game } = this;
    this.tags = game.vehicles.map((v) => {
      if (v === game.me) return null;
      const color = bout.teams ? TEAMS[v.team]!.color : GARAGE[v.name].color;
      const foe = game.feud?.foe === v;
      const name = v.driven || foe ? game.called(v) : '';
      return new Tag(name, color, v.team === game.me.team, this.leads(v), foe);
    });
    $('#tags').append(...this.tags.flatMap((t) => (t ? [t.box] : [])));
  }

  /** `all`: also what need not be as new as the picture. */
  draw(w: number, h: number, all: boolean): void {
    const { bout, me } = this.game;
    if (bout !== this.of) this.begins(bout);
    if (!bout) return;
    // the clock stands still in the last run: it says how long that goes on
    this.time(bout.finish.run < 0 ? minutes(bout.left) : `+${Math.ceil(bout.finish.run)}`);
    this.late(bout.late);
    this.twists(bout.twists.name);
    if (bout.twists.on) this.twist.style.setProperty('--left', bout.twists.part.toFixed(2));
    // each for themselves what held stays theirs while they are gone, and what they had when it was over
    const n = me.alive || !bout.teams ? (me.load?.n ?? 0) : 0;
    this.own(bout.over && !bout.teams ? bout.score(me.team) : n);
    if (bout.teams) this.halves(bout, me.team);
    else if (all) this.best(this.ladder(bout));
    const { says, is } = atStake(this.game, bout, nth);
    this.says(says);
    this.gets(`${(toNext(bout, n) * 100).toFixed(1)}%`);
    this.stake(is);
    this.names(w, h);
    this.locks(w, h);
    this.counts.draw(w, h, this.tops.low);
  }

  /** What both sides have, one's own first, and which of them is ahead. */
  private halves(bout: Bout, team: number): void {
    const [a, b] = [bout.score(team), bout.score(1 - team)];
    const by = (a - b) / Math.max(LEADS.from, a + b) / LEADS.by;
    const k = Math.round(Math.max(-1, Math.min(1, by)) * 50) / 50;
    if (Math.abs(a - b) > Math.max(LEADS.least, (a + b) * LEADS.part)) this.first = a > b ? 0 : 1;
    this.sides.forEach((s, i) => {
      s.is(i ? 1 - team : team);
      s.has(i ? b : a);
      s.ahead(i ? -k : k);
      s.crown(i === this.first);
    });
  }

  /** Whether somebody has more points in the cup than all the others: that is whom to rob. */
  private leads(v: Vehicle): boolean {
    const { bout, heat } = this.game;
    return bout?.teams === false && heat?.field[0] === v.name;
  }

  /** The first few, and whoever is here. Those who have as much as one another share a place: nobody
   * is last before it has begun. */
  private ladder(bout: Bout): string {
    const { game } = this;
    const { order } = bout;
    return order
      .map((k, i) => ({ v: game.vehicles[k]!, k, i }))
      .filter(({ v, i }) => i < BEST || v === game.me)
      .map(({ v, k }) =>
        [
          1 + order.findIndex((o) => bout.score(o) === bout.score(k)),
          game.called(v),
          bout.score(k),
          GARAGE[v.name].color,
          v === game.me ? 1 : '',
          this.leads(v) ? 1 : '',
        ].join('\t'),
      )
      .join('\n');
  }

  private names(w: number, h: number): void {
    const { game } = this;
    const { me } = game;
    const { low } = this.tops;
    const near = this.tags.flatMap((tag, i) => {
      const v = game.vehicles[i]!;
      return tag ? [{ tag, v, far: Math.hypot(v.x - me.x, v.y - me.y) }] : [];
    });
    const there: (readonly [x: number, y: number])[] = [];
    for (const { tag, v, far } of near.sort((a, b) => a.far - b.far)) {
      const n = v.load?.n ?? 0;
      const price = game.bout!.stakes.price(game.who(v));
      tag.wanted(price);
      // where one's friends are one sees from anywhere, and where whoever leads is, and one's foe
      const told = v.driven || tag.leads || tag.foe || price > 0;
      if (!v.alive || (far > SEES.far && n < SEES.rich && !told)) {
        tag.hide();
        continue;
      }
      const { high } = v.spec.hull;
      const up = Math.max(high + 9, (v.load?.box[3] ?? 0) + 9, game.finery.top(v) + 5);
      const [u, t] = game.view.spot(v.x, v.y, v.z + up);
      const [x, y] = [u * w, Math.max(t * h, SIZES.top)];
      const { room } = tag;
      const clear =
        (y - APART.y * room > low || Math.abs(x - w / 2) > APART.words * room) &&
        !this.tops.over(x, y, TAKES.wide * room, TAKES.high * room) &&
        !there.some(
          ([a, b]) => Math.abs(x - a) < APART.x * room && Math.abs(y - b) < APART.y * room,
        );
      if (u < -0.02 || u > 1.02 || t < 0.02 || t > 1 || !clear) tag.hide();
      else {
        const k = Math.max(0, 1 - far / SIZES.by);
        tag.put(x, y, SIZES.far + (SIZES.near - SIZES.far) * k, n);
        there.push([x, y]);
      }
    }
  }

  /** Whoever a rocket or a glove would go for has corners round it. */
  private locks(w: number, h: number): void {
    const { game, aim } = this;
    const { me } = game;
    const to = me.alive && !game.waiting && !game.bout!.over ? me.prey : null;
    const at = to?.alive ? game.view.spot(to.x, to.y, to.z + to.spec.mid) : null;
    const seen = at !== null && at[0] > 0 && at[0] < 1 && at[1] > 0 && at[1] < 1;
    if (seen !== this.aims) aim.toggleAttribute('hidden', !(this.aims = seen));
    if (!seen || !to) return;
    const far = Math.hypot(to.x - me.x, to.y - me.y);
    const size = Math.max(0.45, Math.min(1.5, 260 / (far + 90)));
    (aim as SVGElement).style.transform =
      `translate(${(at[0] * w).toFixed(1)}px, ${(at[1] * h).toFixed(1)}px) scale(${size.toFixed(2)})`;
  }
}
