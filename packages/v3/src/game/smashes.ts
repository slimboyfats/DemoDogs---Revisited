import { bang } from '../fx/arena';
import type { Game } from './game';
import type { Planet } from './planet';

/** What part of what a side has at home something great knocks out of there, how many cubes that are
 * at the most, and what it says to that. */
export interface Knock {
  readonly part: number;
  readonly most: number;
  readonly says?: string;
}
/** So much of that if nobody drives whoever sent it and somebody does over there; and with fewer than
 * `least` to be had there is nothing in there yet. */
const GENTLE = 0.6;
const LEAST = 40;

/** Something as heavy as a house goes right through what a side has brought home, that way and that
 * fast, and what it knocks out of there is `who`'s that sent it, in the order of the game's vehicles.
 * Gives back how many cubes that were. */
export function smashes(
  game: Game,
  p: Planet,
  who: number,
  vx: number,
  vy: number,
  { part, most, says = 'PLANET SMASHED!' }: Knock,
): number {
  const { me, fx, vehicles } = game;
  const by = vehicles[who];
  const theirs = vehicles.some((v) => v.driven && v.team === p.k);
  const much = Math.min(most, p.n * part) * (by && !by.driven && theirs ? GENTLE : 1);
  const n = much < LEAST ? 0 : game.bout!.scrap.bowls(p, vx, vy, Math.floor(much), who);
  if (!n) return 0;
  const { x, y, high } = p;
  if (fx.seen(x, y)) {
    bang(fx, x, y, high, 2.4);
    bang(fx, x, y, high + 20, 1.4);
  }
  fx.jolt(x, y, 8);
  game.noise('blast', x, y);
  game.noise('spill', x, y);
  if (by === me) {
    game.felt = 1;
    if (Math.hypot(me.x - x, me.y - y) < 900) game.behold(0.5);
    game.noise('jackpot', me.x, me.y);
  }
  const [text, tone] =
    p.k === me.team
      ? (['YOUR PLANET IS SMASHED!', 'bad'] as const)
      : ([`${says} ${n}`, 'good'] as const);
  game.news.push({ text, big: true, tone });
  return n;
}
