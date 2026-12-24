/**
 * What it is like off the ground in a world: how hard it pulls, and what that means for whatever is
 * thrown up there and for those who jump.
 */
export interface Air {
  /** What pulls things down, in blocks a second a second. */
  readonly fall: number;
  /** How fast a jump goes up, and what the boost holds against the fall once one is there. */
  readonly up: number;
  readonly holds: number;
  /** What pressing the button once more does up there: another jump, or straight down like a stone. */
  readonly slams: boolean;
  /** What part of its speed a cube goes up with, and how much of its speed along the air takes from it
   * in a second: where it is up there for so long it would be gone for good. */
  readonly tall: number;
  readonly drag: number;
  /** How fast the blows of others throw one up at the most, however many of them come at once; and how
   * fast along the ground a hard one leaves whoever drives, who can do nothing until they are down. */
  readonly most: number;
  readonly along: number;
  /** How many times as soon one has to jump to be over something as it comes by below. */
  readonly slow: number;
}

/** As everywhere: it pulls harder than on earth, or blocks this small would seem to float. */
export const EARTH: Air = {
  fall: 300,
  up: 205,
  holds: 190,
  slams: false,
  tall: 1,
  drag: 0,
  most: 235,
  along: 260,
  slow: 1,
};
/** On the moon a jump goes over half of the arena, and what flies takes its time to come down. */
export const MOON: Air = {
  fall: 80,
  up: 165,
  holds: 50,
  slams: true,
  tall: 0.75,
  drag: 1.1,
  most: 175,
  along: 150,
  slow: 1.8,
};
