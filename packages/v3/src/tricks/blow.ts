import { bang } from '../fx/arena';
import type { Hit } from '../game/bout';
import type { Game } from '../game/game';
import type { Vehicle } from '../game/vehicle';

/** What a trick does to whoever it finds: what comes off them, how fast that sends them off and up, and
 * what their frame has of it. */
export interface Blow extends Hit {
  readonly off: number;
  readonly up: number;
  readonly harm: number;
}

/** How long time stands still for whoever lands one, or has one. */
const STALLS = 0.06;

/** Whether somebody can be got at by another: against them, and neither just back nor at home, nor in a
 * bubble; nor in a cannon or on a ship. */
export function open(game: Game, by: Vehicle, v: Vehicle): boolean {
  const { bout } = game;
  if (!v.alive || v.taken || v.safe > 0 || !game.foes(by, v)) return false;
  return !bout!.housed(v, v.x, v.y) && !bout!.tricks.shields(v);
}

/**
 * Somebody is struck by another's trick and flies off that way, that fast and no faster however they went
 * before. Blocks come off them and are whoever's who did it, and everybody sees where it was: a trick is a big
 * thing. `k`: how much of it they get. Gives back whether there was anybody to strike.
 */
export function blow(game: Game, by: Vehicle, v: Vehicle, how: Blow, way: number, k = 1): boolean {
  if (!open(game, by, v)) return false;
  const { mass } = v.spec;
  const heavy = Math.sqrt(mass);
  const [c, s] = [Math.cos(way), Math.sin(way)];
  const [x, y, z] = [v.x - c * 14, v.y - s * 14, v.z + 12];
  game.bout!.hits(v, by, how, x, y, z, k);
  const hard = (how.off / heavy - v.vx * c - v.vy * s) * mass;
  v.knock(v.x, v.y, c * hard, s * hard);
  v.toss(how.up / heavy, (game.roll() - 0.5) * 4, (game.roll() - 0.5) * 5);
  const mine = v === game.me || by === game.me;
  if (game.fx.seen(x, y)) bang(game.fx, x, y, z, 0.7 + 0.4 * k);
  game.noise('punch', x, y, mine ? 1 : 0.6);
  game.fx.jolt(x, y, 5);
  if (mine) {
    game.felt = 1;
    game.stalls(STALLS);
  }
  game.harm(v, how.harm, by);
  return true;
}
