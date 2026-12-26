import type { Bout } from '../game/bout';
import type { Game } from '../game/game';
import { HAULS, type Tale } from '../game/stakes';
import { short } from './feud';

/** From how many on what one carries can be what turns a round. */
const TURNS = 60;
/** Once the others have so many at home, it is worth telling that one can get past them. */
const AHEAD = 300;
/** So few blocks to the next place are told of. */
const NEAR = 400;

/** What is at stake for whoever drives here just now, in a few words, and whether that is to be seen
 * as something great or as something bad. */
export interface AtStake {
  readonly says: string;
  readonly is: '' | 'full' | 'gold';
}
const NOTHING: AtStake = { says: '', is: '' };

/** What there is to be read under what one carries: how long until a price on one's head is one's
 * own, what it is worth to go home now, or how far it is to the next place. */
export function atStake(game: Game, bout: Bout, nth: (n: number) => string): AtStake {
  const { me } = game;
  if (bout.over || !me.alive) return NOTHING;
  const { wanted } = bout.stakes;
  if (wanted && game.vehicles[wanted.who] === me)
    return { says: `WANTED! GET AWAY: ${Math.ceil(wanted.left)}`, is: 'full' };
  const mine = bout.score(me.team);
  const foe = short(game, bout);
  // the arrow shows the way home by then, and the crown who leads
  if (bout.teams && game.calms) return NOTHING;
  if (!bout.teams) {
    if (foe) return foe;
    const { order } = bout;
    const place = 1 + order.findIndex((k) => bout.score(k) === mine);
    if (place === 1) return NOTHING;
    const less = bout.score(order[place - 2]!) - mine;
    return less < NEAR ? { says: `${less + 1} MORE: ${nth(place - 1)}`, is: '' } : NOTHING;
  }
  if (bout.housed(me, me.x, me.y)) return NOTHING;
  const n = me.load?.n ?? 0;
  const more = bout.stakes.pays(n);
  const theirs = bout.score(1 - me.team);
  const behind = theirs - mine;
  if (n >= TURNS && theirs >= AHEAD && behind > 0 && n * bout.times + more > behind)
    return { says: 'GO HOME: TAKE THE LEAD!', is: 'gold' };
  if (foe) return foe;
  return more
    ? { says: `BIG HAUL: +${more} AT HOME`, is: more === HAULS.at(-1)!.pays ? 'full' : 'gold' }
    : NOTHING;
}

/** How far one is on the way to the next lot that pays more at home, or where there are none to
 * whoever is ahead of one, 0 to 1. */
export function toNext(bout: Bout, n: number): number {
  if (!bout.teams) {
    const next = bout.order.findLast((k) => bout.score(k) > n);
    return next === undefined ? 1 : n / bout.score(next);
  }
  const i = HAULS.findIndex((h) => n < h.from);
  if (i < 0) return 1;
  const from = i ? HAULS[i - 1]!.from : 0;
  return (n - from) / (HAULS[i]!.from - from);
}

/** From so many on they are worth telling of. */
const WORTH = { haul: 100, hit: 30 } as const;

/** What somebody was the best at, by what each of them did of it, and from how much on. */
const TITLES: readonly {
  readonly says: string;
  readonly of: (bout: Bout, who: number, tale: Tale) => number;
  readonly least: number;
}[] = [
  { says: 'TOP ROBBER', of: (b, i) => b.steals[i]!, least: 100 },
  { says: 'BIGGEST HAUL', of: (_, __, t) => t.haul, least: 200 },
  { says: 'BOUNTY KING', of: (_, __, t) => t.prices, least: 1 },
  { says: 'HARDEST HIT', of: (_, __, t) => t.hit, least: 80 },
  { says: 'TOP DIGGER', of: (b, i) => b.gets[i]! - b.steals[i]!, least: 200 },
];

/** What each was the best at, one thing for each at the most, by their places in the list: and for
 * whoever drives here, if it is none of that, what the most was that they brought home at one go or had off somebody. */
export function titles(bout: Bout, own: number): readonly string[] {
  const { tales } = bout.stakes;
  const all = tales.map(() => '');
  for (const { says, of, least } of TITLES) {
    let who = -1;
    let most = least - 1;
    for (const [i, t] of tales.entries()) {
      const n = of(bout, i, t);
      if (n > most) [who, most] = [i, n];
    }
    if (who >= 0 && !all[who]) all[who] = says;
  }
  const { haul, hit } = tales[own]!;
  if (haul >= WORTH.haul) all[own] ||= `BEST HAUL ${haul}`;
  if (hit >= WORTH.hit) all[own] ||= `BEST HIT ${hit}`;
  return all;
}

/** Whom one has a bone to pick with the next time: whoever had the most off one, and what one had
 * off them. */
export function grudge(game: Game, bout: Bout): string {
  const { tales } = bout.stakes;
  const own = game.vehicles.indexOf(game.me);
  let who = -1;
  let most = 60;
  for (const [i, t] of tales.entries()) if (t.from[own]! > most) [who, most] = [i, t.from[own]!];
  if (who < 0) return '';
  const back = tales[own]!.from[who]!;
  const name = game.called(game.vehicles[who]!);
  if (back >= most) return `${name} robbed you of ${most}. You took ${back} back!`;
  return `${name} robbed you of ${most}: get them next time.`;
}
