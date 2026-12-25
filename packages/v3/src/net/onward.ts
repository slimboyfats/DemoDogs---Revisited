import { DT, type Game } from '../game/game';
import type { Controls } from '../game/vehicle';
import type { Match } from './match';

/** One picture on in a race that others are in on their phones: so many steps are due, and this is
 * what the hands here do. What they do is seen at once, whenever it counts. Gives back how many were taken. */
export function onward(match: Match, game: Game, due: number, hands: Controls): number {
  const means = game.ahead.means(hands);
  const n = match.run(due, means);
  game.ahead.looks(match.lost ? [] : match.coming(means), due * DT);
  return n;
}
