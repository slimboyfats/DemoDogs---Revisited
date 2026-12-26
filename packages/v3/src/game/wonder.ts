import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import type { Solid } from '../world/solid';
import type { Bout } from './bout';
import { Cannon } from './cannon';
import { Catfish } from './catfish';
import type { Game } from './game';
import type { Deed } from './prizes';
import { Rocket } from './rocket';
import { Towers } from './towers';
import type { Vehicle } from './vehicle';
import { Wheel } from './wheel';

/** What there is to be had of the great thing of an arena, for those whom nobody drives: where one has
 * to go for that, how many cubes that is about, and whether it is on its way already, so that one only
 * has to be there. */
export interface Offer {
  readonly x: number;
  readonly y: number;
  readonly cubes: number;
  readonly lit: boolean;
}

/** Something great comes at somebody: from where, and in how many seconds it is there. */
export interface Coming {
  readonly x: number;
  readonly y: number;
  readonly in: number;
  /** No jump gets one over it. */
  readonly stays?: boolean;
  /** It is so high that it gets one up on a road of one's own as well. */
  readonly tall?: boolean;
}

/** What the map shows of it: where, how big, whose it is in the order of the game's vehicles or -1,
 * and what it does there: it `waits` to be set off, `stands` there as one of many, will go `next`, or
 * is `loose`; or there is `gold` in it. */
export interface Mark {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly whose: number;
  readonly does: 'waits' | 'stands' | 'next' | 'loose' | 'gold';
  /** The map says already where it is, by what it is after. */
  readonly told?: boolean;
}

/** Something that goes along with it and that a thumb may mean: where, and how fast it goes. */
export interface Moving {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
}

/** So many cubes that are to be had of it, told over a place, or beside it where there are words there
 * already: so far it reaches to its sides. */
export interface Hoard {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
  readonly n: number;
}

/** Which way out; and whether one is on the look-out, as it is oneself whom it is after. */
export interface WayOut {
  readonly a: number;
  readonly knows?: boolean;
}

/**
 * The one great thing that an arena has and that is there nowhere else: whoever rams it sets it off,
 * and what then happens everybody sees. Some time later it is there again.
 */
export interface Wonder {
  /** What whoever drives is told of it: first what it is there for. */
  readonly tips: readonly string[];
  /** What one has done with it once one knows that. */
  readonly deed: Deed;
  /** The great things there are, if it stands for more than one. */
  readonly parts?: readonly Wonder[];
  /** What whoever drives here had better do right now, if they have to do with it. */
  readonly urges?: string | null;
  /** Where all of it comes down, for as long as there is something to be had there. */
  readonly rain: { readonly x: number; readonly y: number } | null;
  /** While it is better kept out of the way of: for whose dome it is bound, or -1; else null. */
  readonly bound: number | null;
  marks(): Iterable<Mark>;
  offers(v: Vehicle): Offer | null;
  /** Whether what it offered at a place is still to be had there. */
  still(x: number, y: number): boolean;
  /** Whether a place is its own, also while it is gone: nothing else comes down there. */
  keeps?(x: number, y: number): boolean;
  /** Whether it comes right at somebody. */
  comes(v: Vehicle): Coming | null;
  /** Which way one had better go now to be out of its way, or right at it; null if it is not in it. */
  dodges(v: Vehicle, brave: boolean): WayOut | null;
  /** Whether so much is going on with it that nothing else is to begin now. */
  readonly going?: boolean;
  /** Whether everybody is called to it just now, and not only whoever is in its way or set it off: where
   * rounds are easy to follow that comes one at a time (stage.ts). */
  readonly calls?: boolean;
  /** What of it goes on from step to step: it has an x, a y and so on of its own. */
  readonly movers?: readonly object[];
  /** What of it one may go for. */
  moving?(): Iterable<Moving>;
  /** What there is in it for whoever gets at it, and over which place that is told. */
  readonly hoard?: Hoard | null;
  /** Whether it is up there, and a leap right now takes one to it. */
  overhead?(v: Vehicle): boolean;
  /** Whether it is in the way from one place to another. */
  bars(from: Vec3, to: Vec3): boolean;
  /** A vehicle drives into something great, that fast: whether that set it off. (What it was, `s`, is
   * the other one's where an arena has two.) */
  rammed(v: Vehicle, speed: number, s: Solid): boolean;
  /** Something burst beside it that somebody sent there. */
  hit(by: Vehicle | null, s: Solid): void;
  /** There was a blast, so big, that somebody set off. */
  blown?(x: number, y: number, z: number, r: number, by: Vehicle | null): void;
  step(dt: number): void;
  draw(r: Renderer): void;
  /** A few numbers that say how it is with it: the same on every phone. */
  print(): Iterable<number>;
}

/** The one that an arena has, by what stands in the middle of it, if anything does. */
export function wonderIn(game: Game, bout: Bout): Wonder | null {
  let is: Solid | null = null;
  game.world.near(0, 0, 200, (s) => {
    if (s.model.kind.launches) is = s;
  });
  const s = is as Solid | null;
  // (its bait is taken away where there is a golden bone, and it is there all the same)
  if (!s) return game.world.has('bait-poles') ? new Catfish(game, bout, null) : null;
  if (s.model.kind.launches === 'shot') {
    if (game.changing) return new Cannon(game, bout, s);
    game.world.remove(s);
    return null;
  }
  if (s.model.kind.launches === 'bait') return new Catfish(game, bout, s);
  if (s.model.kind.launches === 'row') return new Towers(game, bout);
  return s.model.name === 'ship' ? new Rocket(game, bout, s) : new Wheel(game, bout, s);
}
