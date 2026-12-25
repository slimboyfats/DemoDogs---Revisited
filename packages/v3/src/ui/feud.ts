import type { Bout } from '../game/bout';
import { POINTS, type Points, type Turn } from '../game/feud';
import { GARAGE, MAKES, type Make } from '../game/garage';
import type { Game } from '../game/game';
import type { Hat } from '../game/prizes';
import { points, signs, type Scored, type Tally } from '../game/tally';
import type { Sign } from '../models/signs';
import type { Seat } from '../net/match';
import { $, el } from './dom';
import type { Word } from './dressing';
import { Face } from './faces';
import { nameOf } from './lobby';
import type { AtStake } from './stakes';

/**
 * What there is to be read of a match over several rounds, that of whoever plays alone with the dog
 * that has it in for them (game/feud.ts) and that of friends with one another (game/tally.ts): how it
 * stands as a round begins, how much one is short of the other before that ends, and on the board who
 * has the point.
 */

/** From so many seconds left on it is told how much one is short of it, if that is no more than so
 * many blocks. */
const NEAR = { left: 45, blocks: 900 } as const;

const dog = (m: Make): string => GARAGE[m].dog;

/** What is told as a round begins, beside the count. */
function word(
  other: Pick<Side, 'make' | 'name' | 'has'>,
  [mine, theirs]: Points,
  first: string,
  says: { readonly both: string; readonly near: string; readonly far: string },
): Word {
  const [near, far] = [mine === POINTS - 1, theirs === POINTS - 1];
  return {
    head: mine + theirs ? `YOU ${mine} : ${theirs} ${other.name}` : first,
    says: near && far ? says.both : near ? says.near : far ? says.far : `First to ${POINTS} wins!`,
    picture: () => {
      const f = new Face(other.make, other.has);
      f.draw('looks');
      return f.box;
    },
    // milliseconds: until the count is nearly down
    long: 2400,
  };
}

/** How it stands with the dog that has it in for them. */
export function dare({ feud, grudges }: Game): Word | null {
  if (!feud || !grudges) return null;
  const make = feud.foe.name as Make;
  const name = dog(make);
  return word({ make, name, has: 'horns' }, grudges.stands(make), `${name} IS AFTER YOU`, {
    both: 'This one decides!',
    near: 'Beat it once more!',
    far: 'It needs one more!',
  });
}

/** And among friends: with whoever of the others has the most points. `crew[own]` is the one here. */
export function dareAmong(crew: readonly Seat[], was: Tally, own: number): Word | null {
  const has = points(was, crew);
  const all = crew.map((_, i) => i).filter((i) => i !== own);
  const best = all.sort((a, b) => has[b]! - has[a]!)[0];
  if (best === undefined) return null;
  const { make } = crew[best]!;
  const name = nameOf(crew[best]!);
  const sign = signs(was, crew).get(make) ?? null;
  return word({ make, name, has: sign }, [has[own]!, has[best]!], `YOU AGAINST ${name}`, {
    both: all.length > 1 ? 'One more wins!' : 'This one decides!',
    near: 'One more and you win!',
    far: `${name} needs one more!`,
  });
}

/** How it stands with that dog on the first screen, in a few words. */
export const dares = (game: Game): string => dare(game)?.head ?? '';

/** Whom it is between for the one here: the dog that has it in for them, or whoever of their friends
 * has the most by now; by their number, -1: nobody. */
function against({ feud, vehicles, me }: Game, bout: Bout): number {
  if (feud) return feud.who;
  const friends = vehicles.flatMap((v, i) => (v.driven && v !== me ? [i] : []));
  return friends.sort((a, b) => bout.share(b) - bout.share(a))[0] ?? -1;
}

/** What whoever drives here can still do in the last of a round to have more than that one, if it is
 * not out of reach: so many blocks more, or in teams only to bring home what they carry. */
export function short(game: Game, bout: Bout): AtStake | null {
  const { vehicles, me } = game;
  if (bout.left > NEAR.left) return null;
  const foe = against(game, bout);
  if (foe < 0) return null;
  const less = bout.share(foe) - bout.share(vehicles.indexOf(me));
  if (less < 0 || less > NEAR.blocks) return null;
  const beats = `BEATS ${game.called(vehicles[foe]!)}`;
  if (bout.teams && (me.load?.n ?? 0) * bout.times > less)
    return { says: `GO HOME: ${beats}`, is: 'gold' };
  return { says: `${less + 1} MORE: ${beats}`, is: '' };
}

/** One of those who are in it, on the board. */
export interface Side {
  readonly make: Make;
  readonly name: string;
  /** Their points before the round and after it. */
  readonly was: number;
  readonly now: number;
  readonly has: Hat | Sign | null;
}

/** All that is told of it there. */
export interface Told {
  /** The one here first, if they were in it. */
  readonly sides: readonly Side[];
  readonly says: string;
  /** What it is worth to go on for: what stands on the button. */
  readonly goes: string;
  /** Whether somebody has won it; and if that was over one of the dogs, whom of all of them they have
   * beaten. */
  readonly over: boolean;
  readonly beaten?: readonly Make[];
}

const goes = (now: readonly number[]): string =>
  now.filter((n) => n === POINTS - 1).length > 1 ? 'SETTLE IT!' : 'ONCE MORE';

/** One line on how it stands with the dog that has it in for them. */
function says({ rival, was, now, begins, over, all, next, robbed }: Turn): string {
  const name = dog(rival);
  const [mine, theirs] = now;
  if (all) return 'You have beaten them all: TOP DOG!';
  if (over > 0) return `${name} is beaten! ${next ? dog(next) : 'Nobody'} is next.`;
  if (over < 0) return `${name} wins. The cone is yours!`;
  if (begins) {
    const why = mine ? 'wants that back' : robbed ? `had ${robbed} off you` : 'is after you';
    return `${name} ${why}. First to ${POINTS} wins!`;
  }
  if (was[0] + was[1] === mine + theirs) return 'As many as one another: no point.';
  if (mine === POINTS - 1)
    return theirs === mine ? 'The next one decides!' : `One more and ${name} is beaten!`;
  if (theirs === POINTS - 1) return `${name} needs one more.`;
  return `First to ${POINTS} wins.`;
}

/** What a round came to between whoever drives `own` and that dog. */
export function between(own: Make, turn: Turn): Told {
  const { rival, was, now, over, beaten, wears } = turn;
  return {
    sides: [
      { make: own, name: 'YOU', was: was[0], now: now[0], has: wears },
      { make: rival, name: dog(rival), was: was[1], now: now[1], has: over > 0 ? 'cone' : 'horns' },
    ],
    says: says(turn),
    goes: over < 0 ? 'REVENGE!' : over ? 'ONCE MORE' : goes(now),
    over: over !== 0,
    ...(over > 0 && { beaten }),
  };
}

/** What it came to between friends: `crew` in the order that was told in, `own` being the one here. */
export function among(
  crew: readonly Pick<Seat, 'make' | 'name'>[],
  { was, now, point, won, last, cone }: Scored,
  own: number,
): Told {
  const called = (i: number): string => (i === own ? 'you' : nameOf(crew[i]!));
  const most = now.map((n, i) => (n === POINTS - 1 ? i : -1)).filter((i) => i >= 0);
  const word =
    won >= 0
      ? `${won === own ? 'You win' : `${called(won)} wins`}! The cone is for ${called(last)}.`
      : point < 0
        ? 'As many as one another: no point.'
        : most.length > 1
          ? 'The next one may decide it!'
          : most.length
            ? `${most[0] === own ? 'You need' : `${called(most[0]!)} needs`} one more.`
            : `First to ${POINTS} wins the match.`;
  const sides = crew.map((s, i) => ({
    make: s.make,
    name: i === own ? 'YOU' : nameOf(s),
    was: was[i]!,
    now: now[i]!,
    has: i === won ? ('crown' as const) : i === cone ? ('cone' as const) : null,
  }));
  return {
    sides: [...sides.slice(own, own + 1), ...sides.filter((_, i) => i !== own)],
    says: word,
    goes: won >= 0 && won !== own ? 'REVENGE!' : won >= 0 ? 'ONCE MORE' : goes(now),
    over: won >= 0,
  };
}

/** The points of one of them, the new one coming in by itself. */
function pips({ was, now }: Side): HTMLElement {
  const box = el('span', '', 'pips');
  for (let i = 0; i < POINTS; i++)
    box.append(el('i', '', i < was ? 'on' : i < now ? 'on new' : ''));
  return box;
}

/** What lies on a board of how it stands between them. */
export class Strip {
  private readonly box: HTMLElement;
  private faces: readonly (readonly [Face, Parameters<Face['draw']>[0]])[] = [];
  private from = 0;

  constructor(on: string) {
    this.box = $(`${on} .feud`);
  }

  /** `told`: what the round came to, null: nothing; `own`: what the one here drives; `waits`: there is
   * something else to be read first. */
  show(told: Told | null, own: Make, waits = false): void {
    const { box } = this;
    box.hidden = !told;
    box.replaceChildren();
    this.faces = [];
    if (!told) return;
    const { sides, says, over, beaten } = told;
    box.classList.toggle('over', over);
    box.classList.toggle('waits', waits);
    const point = sides.some((s) => s.now > s.was);
    const faces = sides.map((s) => new Face(s.make, s.has));
    this.faces = faces.map((f, i) => {
      const { was, now } = sides[i]!;
      return [f, !point ? 'looks' : now > was ? 'cheers' : 'gasps'];
    });
    const one = (s: Side, is: string): HTMLElement => {
      const e = el('span', '', is);
      e.append(el('b', s.name), pips(s));
      return e;
    };
    const [a, b] = sides;
    if (a && b && sides.length === 2) {
      const duel = el('div', '', 'duel');
      const stands = el('em', `${a.now} : ${b.now}`);
      duel.append(faces[0]!.box, one(a, 'us'), stands, one(b, 'them'), faces[1]!.box);
      box.append(duel);
    } else {
      const all = el('div', '', 'crowd');
      sides.forEach((s, i) => {
        const e = one(s, s.make === own ? 'us' : 'them');
        e.prepend(faces[i]!.box);
        all.append(e);
      });
      box.append(all);
    }
    // one sentence after another, so that where there is no room for both each has a line of its own
    const line = el('p');
    for (const one of says.match(/[^.!]+[.!]*/g) ?? []) line.append(el('span', one.trim()), ' ');
    box.append(line);
    if (beaten) box.append(this.pack(own, beaten));
    this.from = performance.now();
    this.draw();
  }

  /** What was to be read first has been. */
  tells(): void {
    this.box.classList.remove('waits');
    this.from = performance.now();
  }

  /** All nine of them: whoever is beaten has a cone on. */
  private pack(own: Make, beaten: readonly Make[]): HTMLElement {
    const row = el('div', '', 'pack');
    for (const m of MAKES) {
      if (m === own) continue;
      const has = beaten.includes(m);
      const f = new Face(m, has ? 'cone' : null);
      f.draw('looks');
      f.box.classList.toggle('on', has);
      row.append(f.box);
    }
    return row;
  }

  /** Once a picture while it is to be seen. */
  draw(): void {
    const t = (performance.now() - this.from) / 1000;
    for (const [f, mood] of this.faces) f.draw(mood, t);
  }
}
