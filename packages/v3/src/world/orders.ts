/** What there is to do in a world nobody races in: one thing after another, to its end. */
export interface Task {
  /** What is said at the top of the screen for as long as it is to be done, and once it is. */
  readonly says: string;
  readonly done: string;
  /** What all those things and cats are called (`Spot.tag`) that have to go, and what they are in a
   * word. */
  readonly tag: string;
  readonly what: string;
}

export interface Orders {
  /** Where along the road one sets out, and where crates hang over it, the last of them where it
   * ends. */
  readonly start: number;
  readonly crates: readonly number[];
  readonly tasks: readonly Task[];
  /** Whoever is done within so many seconds gets a bone for it. */
  readonly quick: number;
}
