import type { Giant } from '../game/cats';
import type { Arm } from '../models/pickups';

/** What there is to do in a world nobody races in: one thing after another, to its end. */
export interface Task {
  /** What is said at the top of the screen for as long as it is to be done, and once it is. */
  readonly says: string;
  readonly done: string;
  /** What all those things and cats are called (`Spot.tag`) that have to go, and what they are in a
   * word. */
  readonly tag: string;
  readonly what: string;
  /** What the driver gets for having done it. */
  readonly gives?: Arm;
  /** The house more of them keep coming out of until it is done: what it is called. */
  readonly hatch?: string;
  /** It is about their big one, that is not there before; what is said once it is. */
  readonly comes?: string;
}

export interface Orders {
  /** Where along the road one sets out, and where crates hang over it, the last of them where it
   * ends. */
  readonly start: number;
  readonly crates: readonly number[];
  /** Whether the road goes round and round; if not it ends where one sets out. */
  readonly round?: boolean;
  /** Who it ends with. */
  readonly big: Giant;
  readonly tasks: readonly Task[];
  /** Whoever is done within so many seconds gets a bone for it. */
  readonly quick: number;
}
