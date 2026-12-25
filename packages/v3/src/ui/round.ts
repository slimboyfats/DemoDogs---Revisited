import { TEAMS, type Bout } from '../game/bout';
import { GARAGE } from '../game/garage';
import { nth, type Game } from '../game/game';
import type { Vehicle } from '../game/vehicle';
import type { Spot } from '../game/view';
import type { Clear } from './clear';
import { $, again, CROWN, cube, el, says, shows, sign } from './dom';
import { tint, WHITE, type Ink } from './ink';
import { atStake, toNext } from './stakes';
import { Counts } from './sums';
import { Tag } from './tag';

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
/** What is round whoever a rocket or a glove would go for: four corners, how far out they are and how
 * long and thick, with a light edge about it; how much smaller it gets, and how often a second, or one
 * would not see it over all that goes on. */
const AIM = { out: 31.2, long: 16.8, thick: 6, edge: 2.4, beats: 0.14, every: 0.87 } as const;
const [red, white] = [tint('#ff2f3f'), tint(WHITE)];

const minutes = (s: number): string => {
  const t = Math.ceil(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
/** With a comma after each three figures. Asked for that way of writing, the browser first has to read
 * all it knows about numbers, right in the first picture of a round. */
const thousands = (n: number): string => String(n).replace(/\B(?=(\d{3})+$)/g, ',');

/** One of the two halves of the board over the picture: what a side has. */
class Side {
  readonly box = el('b');

  readonly is = shows<number>((team) => {
    this.box.style.setProperty('--c', TEAMS[team]!.color);
  });

  readonly has = shows<number>((now, before = 0) => {
    says(this.box, thousands(now));
    // it comes in cube after cube: a flash now and then says as much, and a dark one that some go
    const t = performance.now();
    // (all of it goes only as another round begins)
    if (now === before || !now || t < this.next) return;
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

/** Who is told of before whom, as it is told, and drawn the other way round. */
const before = (a: Tagged, b: Tagged): number => a.rank - b.rank;

/** Whose it is, by the place in the list, as whoever is back after being blown up is there in another
 * vehicle; and which one that is now, and how far off. */
interface Tagged {
  readonly tag: Tag;
  readonly who: number;
  v: Vehicle;
  far: number;
  /** Whoever has a price on their head comes before all others, and then whoever is nearest. */
  rank: number;
  /** Where on the page it stands, how big, and what they have. */
  x: number;
  y: number;
  size: number;
  n: number;
}

/**
 * What lies over the picture of a round in an arena: what both sides have and how long it goes on,
 * what one carries oneself, what the others carry over each of them, and whom what came out of a
 * crate would go for.
 */
export class Round {
  private readonly score = $('#score');
  private readonly haul = $('#haul');
  private readonly sides = [new Side(), new Side()] as const;
  private readonly clock = el('span');
  /** What goes on just now that does not in every round, and for how much longer. */
  private readonly twist = el('em');
  /** The line under what one carries: how much more there is room for. */
  private readonly room = el('u');
  private readonly counts: Counts;
  /** One for each of them but the one here, those who are told of before others first. */
  private tags: Tagged[] = [];
  /** Where on the page there are some by now, one after another: across it, and down it. */
  private readonly there: number[] = [];
  /** Which of the two halves has the crown. */
  private first = -1;
  /** Which round they are of. */
  private of: Bout | null = null;

  constructor(
    private readonly game: Game,
    private readonly tops: Clear,
    private readonly ink: Ink,
  ) {
    const [ours, theirs] = this.sides;
    this.score.append(ours.box, this.clock, theirs.box, this.twist);
    this.haul.querySelector('.count')!.prepend(cube());
    this.haul.append(this.room);
    this.counts = new Counts(game, ink);
  }

  private readonly time = shows<string>((now) => {
    says(this.clock, now);
  });
  private readonly twists = shows<string>((now) => {
    says(this.twist, now);
    this.twist.hidden = !now;
  });
  private readonly runs = shows<string>((now) => {
    this.twist.style.setProperty('--left', now);
  });
  private readonly late = shows<boolean>((now) => {
    this.clock.classList.toggle('late', now);
  });
  private readonly own = shows<number>((now, before = 0) => {
    const box = this.haul.querySelector<HTMLElement>('.count')!;
    says(box.querySelector('b')!, String(now));
    // it swells once and is done with that before it does so again, however fast they come
    const t = performance.now();
    if (now <= before + 5 || t < this.swells) return;
    this.swells = t + 460;
    again(box, 'up');
  });
  private swells = 0;
  private readonly gets = shows<string>((now) => {
    this.room.style.setProperty('--load', now);
  });
  private readonly tells = shows<string>((now) => {
    const chip = this.haul.querySelector<HTMLElement>('.chip')!;
    says(chip, now);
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
    this.score.hidden = this.haul.hidden = !bout;
    this.score.classList.toggle('solo', Boolean(bout && !bout.teams));
    // the list of where everyone is for themselves is not there where there are two sides
    this.best('');
    this.first = -1;
    // what moved last would do so once more as it is shown again
    for (const e of document.querySelectorAll('#score b, #haul .count'))
      e.classList.remove('up', 'down', 'takes');
    if (!bout) return;
    const { game, ink } = this;
    this.tags = game.vehicles.flatMap((v, who) => {
      if (v === game.me) return [];
      const color = bout.teams ? TEAMS[v.team]!.color : GARAGE[v.name].color;
      const foe = game.feud?.foe === v;
      const name = v.driven || foe ? game.called(v) : '';
      const tag = new Tag(ink, name, color, v.team === game.me.team, this.leads(v), foe);
      return [{ tag, who, v, far: 0, rank: 0, x: 0, y: 0, size: 0, n: 0 }];
    });
    this.counts.knows(game.vehicles.map((v) => game.called(v)));
  }

  /** `all`: also what need not be as new as the picture. */
  draw(w: number, h: number, spot: Spot, all: boolean): void {
    const { bout } = this.game;
    const anew = bout !== this.of;
    if (anew) this.begins(bout);
    if (!bout) return;
    if (all || anew) this.stands(bout);
    this.names(w, h, spot);
    this.counts.draw(w, h, this.tops.low, spot, all);
    this.locks(w, h, spot);
  }

  /** How the round stands, in figures and words. */
  private stands(bout: Bout): void {
    const { me } = this.game;
    // the clock stands still in the last run: it says how long that goes on
    this.time(bout.finish.run < 0 ? minutes(bout.left) : `+${Math.ceil(bout.finish.run)}`);
    this.late(bout.late);
    this.twists(bout.twists.name);
    if (bout.twists.on) this.runs(bout.twists.part.toFixed(2));
    // each for themselves what held stays theirs while they are gone, and what they had when it was over
    const n = me.alive || !bout.teams ? (me.load?.n ?? 0) : 0;
    this.own(bout.over && !bout.teams ? bout.score(me.team) : n);
    if (bout.teams) this.halves(bout, me.team);
    else this.best(this.ladder(bout));
    const { says: tells, is } = atStake(this.game, bout, nth);
    this.tells(tells);
    // the line is a hundred points long
    this.gets(`${Math.round(toNext(bout, n) * 200) / 2}%`);
    this.stake(is);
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

  /** Whether there is one there already, so near to a place that neither could be read. */
  private crowds(x: number, y: number, room: number): boolean {
    const { there } = this;
    for (let i = 0; i < there.length; i += 2)
      if (Math.abs(x - there[i]!) < APART.x * room && Math.abs(y - there[i + 1]!) < APART.y * room)
        return true;
    return false;
  }

  private names(w: number, h: number, spot: Spot): void {
    const { game, tags, there } = this;
    const { me } = game;
    const { stakes } = game.bout!;
    const { low } = this.tops;
    for (const t of tags) {
      t.v = game.vehicles[t.who]!;
      t.far = Math.hypot(t.v.x - me.x, t.v.y - me.y);
      t.rank = stakes.price(t.who) ? -1 : t.far;
    }
    tags.sort(before);
    there.length = 0;
    for (const it of tags) {
      const { tag, who, v, far } = it;
      const n = v.load?.n ?? 0;
      const price = stakes.price(who);
      tag.wanted(price);
      // where one's friends are one sees from anywhere, and where whoever leads is, and one's foe
      const told = v.driven || tag.leads || tag.foe || price > 0;
      if (!v.alive || (far > SEES.far && n < SEES.rich && !told)) {
        tag.hide();
        continue;
      }
      const { high } = v.spec.hull;
      const up = Math.max(high + 9, (v.load?.box[3] ?? 0) + 9, game.finery.top(v) + 5);
      const [u, t] = spot(v.x, v.y, v.z + up);
      const [x, y] = [u * w, Math.max(t * h, SIZES.top)];
      // one that was not there has to have more room about it
      const room = tag.seen ? 1 : APART.again;
      const clear =
        (y - APART.y * room > low || Math.abs(x - w / 2) > APART.words * room) &&
        !this.tops.over(x, y, TAKES.wide * room, TAKES.high * room) &&
        !this.crowds(x, y, room);
      if (u < -0.02 || u > 1.02 || t < 0.02 || t > 1 || !clear) {
        tag.hide();
        continue;
      }
      tag.seen = true;
      [it.x, it.y] = [x, y];
      it.size = SIZES.far + (SIZES.near - SIZES.far) * Math.max(0, 1 - far / SIZES.by);
      it.n = n < SEES.least ? 0 : n;
      there.push(x, y);
    }
    for (let i = tags.length - 1; i >= 0; i--) {
      const { tag, x, y, size, n } = tags[i]!;
      if (tag.seen) tag.put(x, y, size, n);
    }
  }

  /** Whoever a rocket or a glove would go for has corners round it. */
  private locks(w: number, h: number, spot: Spot): void {
    const { game, ink } = this;
    const { me } = game;
    const to = me.alive && !game.waiting && !game.bout!.over ? me.prey : null;
    if (!to?.alive) return;
    const [u, t] = spot(to.x, to.y, to.z + to.spec.mid);
    if (u <= 0 || u >= 1 || t <= 0 || t >= 1) return;
    const far = Math.hypot(to.x - me.x, to.y - me.y);
    const size = Math.max(0.45, Math.min(1.5, 260 / (far + 90)));
    const { signs, time } = ink;
    const beats = 1 - (AIM.beats / 2) * (1 - Math.cos(time * AIM.every * Math.PI * 2));
    signs.at(u * w, t * h, size * beats);
    const { out, long, thick, edge } = AIM;
    for (const [more, color] of [
      [edge, white],
      [0, red],
    ] as const) {
      const [wide, half] = [long + thick / 2 + more, thick / 2 + more];
      for (const x of [-1, 1])
        for (const y of [-1, 1]) {
          // from its corner inwards, across and down
          const [x0, y0] = [x * (out + half), y * (out + half)];
          const [x1, y1] = [x0 - x * wide, y0 - y * wide];
          const [x2, y2] = [x0 - x * half * 2, y0 - y * half * 2];
          signs.box(Math.min(x0, x1), Math.min(y0, y2), wide, half * 2, 0, color);
          signs.box(Math.min(x0, x2), Math.min(y0, y1), half * 2, wide, 0, color);
        }
    }
  }
}
