import type { Game } from './game';
import type { Vehicle } from './vehicle';

/** What happens right beside whoever plays here matters as much as what they do themselves, however it
 * came about, and up to `far` off less and less so. Beyond that: what somebody on their side does, or
 * what is done to one, and what goes on between all others. Less of these two: calmer to look at. */
const MATTERS = { near: 150, far: 420, mates: 0.62, others: 0.4 } as const;

/**
 * How much something matters to whoever plays here, 0 to 1: at a place, by somebody, to somebody.
 * What is their own business is to be seen and heard over all else, so whatever is only looks or
 * sound goes by this: how big a ball of fire is, how loud a crash, how much the picture shakes.
 * No rule may ask it, as it is another one on each phone.
 */
export function matters(
  game: Game,
  x: number,
  y: number,
  by: Vehicle | null = null,
  to: Vehicle | null = null,
): number {
  const { me } = game;
  if (!game.bout || !game.calms || by === me || to === me) return 1;
  const ours = [by, to].some((v) => v !== null && !game.foes(v, me));
  const least = ours ? MATTERS.mates : MATTERS.others;
  const off = (Math.hypot(x - me.x, y - me.y) - MATTERS.near) / (MATTERS.far - MATTERS.near);
  return 1 - (1 - least) * Math.max(0, Math.min(1, off));
}

/** How loud a mate is about what it does all the while, its steps and each new boost: it is at one's side
 * for most of a round (wings.ts), where one sees that. With a rival's it is how one hears who comes. */
const MATES = 0.35;

/** How loud somebody is heard by whoever plays here as they drive along, 0 to 1. */
export function drones(game: Game, v: Vehicle): number {
  const { me } = game;
  return game.bout && game.calms && v !== me && !game.foes(v, me) ? MATES : 1;
}
