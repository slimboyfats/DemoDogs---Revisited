/**
 * The game unpacks itself. Whoever never played it has all of it at once before them otherwise: loose
 * blocks, two domes, a bone, a trick, weapons, a cannon, and none of it was asked for. So the first round
 * is about nothing but what all of it is about, smashing and bringing home, and each one after it brings
 * one new thing, in a present that stands before one's nose (present.ts). Only for whoever plays alone:
 * friends have to have one and the same round. The rules ask `Game.lacks`, and nothing else is another
 * game for it.
 */

/** What there is to a round besides, in the order in which it comes: what one talks about first, and what
 * one can do nothing without knowing it, or finds by oneself anyway, last. */
export const NEWS = ['bone', 'leash', 'road', 'trick', 'arms', 'throw', 'change'] as const;
export type New = (typeof NEWS)[number];

/** What a round is like besides what there is to it. */
interface Eased {
  /** How long it goes on, 1 being as long as they do; and how good the others are, beside what is set. */
  readonly brief: number;
  readonly rivals: number;
  /** How many blocks more their side may be ahead before the others mind (`Evens`): more, and it is won by
   * whoever does nothing for it. */
  readonly gives: number;
  /** How hard whoever drives has to run into one of the others for blocks to come off, 1 being as hard as
   * ever: whoever does that for the first time comes slowly and askew, and nothing would come of it. */
  readonly knocks: number;
  /** Whether it is the very first one: before it one sees what all of it is about (lures.ts), and one of the
   * others is there to be smashed (dawdles.ts). */
  readonly first: boolean;
}
/** The first rounds, one after another. The very first is to be won, and over before one has had enough
 * of it. */
const EASY: readonly Eased[] = [
  { brief: 0.62, rivals: 0.8, gives: 1700, knocks: 0.25, first: true },
  { brief: 0.75, rivals: 0.88, gives: 1100, knocks: 0.6, first: false },
  { brief: 0.88, rivals: 0.94, gives: 600, knocks: 0.8, first: false },
];
/** And all the others. */
const USUAL: Eased = { brief: 1, rivals: 1, gives: 0, knocks: 1, first: false };

/** From how many rounds on everything is unpacked: that many it takes, the first one among them. */
export const UNPACKED = NEWS.length + 1;
/** More than it will ever take. Whoever has unpacked all there was has all there is, also what the game gets
 * after that: they are not somebody new because of it. */
export const ALL = 99;

/** What somebody has unpacked who has played so many rounds to their end. */
export interface Unpacked extends Eased {
  /** What is not there yet, and what is in the present of this round, null: there is none. */
  readonly lacks: ReadonlySet<New>;
  readonly wraps: New | null;
  /** Whether nothing is left to unpack: only then is there anything besides, prizes and a dog that has it in
   * for them. */
  readonly whole: boolean;
}

export function unpacked(rounds: number): Unpacked {
  return {
    lacks: new Set(NEWS.slice(Math.max(0, rounds))),
    wraps: (rounds < UNPACKED && NEWS[rounds - 1]) || null,
    whole: rounds >= UNPACKED,
    ...(EASY[rounds] ?? USUAL),
  };
}

/** What there is for whoever has unpacked all of it. */
export const EVERYTHING: Unpacked = unpacked(UNPACKED);
