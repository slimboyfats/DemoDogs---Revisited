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

/** Nose and way of one come round to that direction, by so much at the most, in radians. */
export function veers(v: Vehicle, to: number, most: number): void {
  const by = Math.max(-most, Math.min(most, turn(v.a, to)));
  const [c, s] = [Math.cos(by), Math.sin(by)];
  v.a += by;
  [v.vx, v.vy] = [v.vx * c - v.vy * s, v.vx * s + v.vy * c];
}

/** How many cubes there are in what stands right before one that goes through all of it: a lane so long, and
 * so wide to both sides. */
export function before(game: Game, v: Vehicle, long: number, wide: number): number {
  const { arena, scrap } = game.bout!;
  const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
  let n = 0;
  game.world.near(v.x + (c * long) / 2, v.y + (s * long) / 2, long / 2, (o) => {
    const { hold, launches } = o.model.kind;
    const off = Math.abs((o.y - v.y) * c - (o.x - v.x) * s);
    // what stands at home is nobody's to break, nor is there anything behind the edge
    if (hold === 'none' || launches || off > wide || arena.inside(o.x, o.y) < 0) return;
    if (!arena.homes.some((h) => Math.hypot(h.x - o.x, h.y - o.y) < h.r)) n += scrap.worth(o);
  });
  return n;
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
