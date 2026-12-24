import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import type { Bout } from './bout';
import type { Game } from './game';
import { Rocket } from './rocket';
import type { Vehicle } from './vehicle';
import { Wheel } from './wheel';

/** What there is to be had of the great thing in the middle of an arena, for those whom nobody drives:
 * where one has to go for that, how many cubes that is about, and whether it is on its way already, so
 * that one only has to be there. */
export interface Offer {
  readonly x: number;
  readonly y: number;
  readonly cubes: number;
  readonly lit: boolean;
}

/** Something great that rolls about: where it is, which way it goes and how fast, whose it is, in the
 * order of the game's vehicles, and for whose dome it is bound; -1 for nobody's. */
export interface Loose {
  readonly x: number;
  readonly y: number;
  readonly a: number;
  readonly speed: number;
  readonly whose: number;
  readonly to: number;
}

/**
 * The one great thing that stands in the middle of an arena and is there nowhere else: whoever rams it
 * sets it off, and what then happens everybody sees. Some time later there is another.
 */
export interface Wonder {
  /** What whoever drives is told of it. */
  readonly tips: readonly string[];
  /** Whether it stands there, to be set off. */
  readonly ready: boolean;
  /** Where all of it comes down, for as long as there is something to be had there. */
  readonly rain: { readonly x: number; readonly y: number } | null;
  /** It rolls about now, and is better kept out of the way of. */
  readonly loose: Loose | null;
  offers(v: Vehicle): Offer | null;
  /** Whether it rolls right at somebody: in how many seconds it is there. */
  comes(v: Vehicle): number | null;
  /** Which way one had better go now to be out of its way, or right at it; null if it is not in it. */
  dodges(v: Vehicle, brave: boolean): { readonly a: number; readonly flat: boolean } | null;
  /** Whether it is in the way from one place to another. */
  bars(from: Vec3, to: Vec3): boolean;
  /** A vehicle drives into it, that fast: whether that set it off. */
  rammed(v: Vehicle, speed: number): boolean;
  /** Something burst beside it that somebody sent there. */
  hit(by: Vehicle | null): void;
  step(dt: number): void;
  draw(r: Renderer): void;
  /** A few numbers that say how it is with it: the same on every phone. */
  print(): Iterable<number>;
}

/** The one that stands in the middle of an arena, if there is one. */
export function wonderIn(game: Game, bout: Bout): Wonder | null {
  let is: Wonder | null = null;
  game.world.near(0, 0, 200, (s) => {
    if (s.model.kind.launches)
      is = s.model.name === 'ship' ? new Rocket(game, bout, s) : new Wheel(game, bout, s);
  });
  return is;
}
