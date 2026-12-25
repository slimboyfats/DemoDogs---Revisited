import type { Game } from '../game/game';
import type { Vehicle } from '../game/vehicle';
import { turn } from '../world/course';
import { open } from './blow';

/** Whom a trick goes for: no further off, and no further beside its nose or the way a thumb points. */
export interface Reach {
  readonly far: number;
  readonly off: number;
}

/** A place that moves: somebody, or what the others have at home. */
export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
}

/** How much one is worth going for that is there: the less the better. Of two it is the one that is nearer,
 * how far beside the way it is counting for as much again. Infinity if it is out of reach. */
export function weigh(v: Vehicle, way: number, { far: most, off: wide }: Reach, o: Spot): number {
  const [dx, dy] = [o.x - v.x, o.y - v.y];
  const far = Math.hypot(dx, dy);
  const a = Math.atan2(dy, dx);
  const off = Math.min(Math.abs(turn(v.a, a)), Math.abs(turn(way, a)));
  return far > most || off > wide ? Infinity : far * (1 + off);
}

/** Whoever is most nearly there where one points that has a trick: a thumb only has to say about where.
 * `but`: who is of no use to it. */
export function seeks(
  game: Game,
  v: Vehicle,
  way: number,
  reach: Reach,
  but?: (o: Vehicle) => boolean,
): Vehicle | null {
  let least = Infinity;
  let is: Vehicle | null = null;
  for (const o of game.vehicles) {
    if (!open(game, v, o) || but?.(o)) continue;
    const much = weigh(v, way, reach, o);
    if (much < least) [least, is] = [much, o];
  }
  return is;
}

/** Which way that is from one who goes that fast, so as to be where it is by then, and how far. */
export function leads(
  v: Vehicle,
  o: Spot,
  fast: number,
  most = 0.6,
): readonly [a: number, far: number] {
  const t = Math.min(most, Math.hypot(o.x - v.x, o.y - v.y) / fast);
  const [dx, dy] = [o.x + o.vx * t - v.x, o.y + o.vy * t - v.y];
  return [Math.atan2(dy, dx), Math.hypot(dx, dy)];
}
