import type { Make } from './garage';

/** All there is to do in an arena for one that nobody drives. */
export type Doing =
  | 'home'
  | 'lot'
  | 'thing'
  | 'foe'
  | 'planet'
  | 'crate'
  | 'pad'
  | 'wonder'
  | 'bone';

/** What a dog is like, whom nobody drives, in a few numbers. */
export interface Character {
  /** How much more each of these is worth to it than to others, 1 being as it is. */
  readonly likes: Readonly<Partial<Record<Doing, number>>>;
  /** How much more it is after whoever of the others has the most on. */
  readonly robs?: number;
  /** And after those who come near its own dome, or have just been in what hangs there. */
  readonly guards?: number;
  /** How many times a minute it jumps only because it likes to. */
  readonly hops?: number;
  /** How well it knows where somebody will be by the time it is there: 1 is to the point. */
  readonly aims: number;
}

/**
 * Everybody's own way to play. All of them do all there is to do, and what is worth a lot at the
 * moment any of them goes for; but whoever has played some rounds knows whom to look out for where.
 */
export const CHARACTERS: Readonly<Partial<Record<Make, Character>>> = {
  /** Rex is after whoever has the most. */
  bruiser: { likes: { foe: 1.25, thing: 0.9 }, robs: 1.1, aims: 0.8 },
  /** Biscuit has to have the great thing in the middle. */
  wasp: { likes: { wonder: 4, pad: 1.4, crate: 0.8 }, aims: 0.5 },
  /** Pickle is up in the air whenever there is a reason, or none. */
  skitter: { likes: { thing: 1.2, crate: 1.2, foe: 0.75 }, hops: 11, aims: 0.4 },
  /** Moose hoards, and goes home late with a mountain. */
  mule: { likes: { home: 0.45, lot: 1.5, thing: 1.3, foe: 0.6, planet: 0.7 }, aims: 0.5 },
  /** Pepper lives off what the others have at home. */
  streak: { likes: { planet: 2, foe: 0.7, lot: 0.8 }, aims: 0.7 },
  /** Duke drives through whatever is big. */
  hauler: { likes: { thing: 1.9, crate: 0.7 }, aims: 0.4 },
  /** Nobody gets past the Major into the dome. */
  tank: { likes: { planet: 0.4, foe: 1.1, home: 1.2 }, guards: 2.2, aims: 0.7 },
  /** Rusty will have what is in the crates, and lets it go at somebody. */
  mech: { likes: { crate: 2.2, foe: 1.15 }, hops: 4, aims: 0.75 },
  /** Tiny picks a fight with anybody. */
  bigpaw: { likes: { foe: 1.9, lot: 0.8, home: 0.9 }, aims: 0.55 },
  /** Bubbles wants no trouble, and brings every little bit home at once. */
  puffer: { likes: { thing: 1.5, home: 1.8, foe: 0.45 }, aims: 0.5 },
};

/** Whoever there is nothing to say about. */
export const ANYBODY: Character = { likes: {}, aims: 0.6 };
