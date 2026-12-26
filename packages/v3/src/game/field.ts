import type { Rules } from '../world/pitch';
import { GARAGE, type Make } from './garage';

/**
 * How many there are in a round of an arena. More of them do not have whoever drives do more: they do
 * more to one another, right where one looks. With three a side there are as many on that pitch as
 * there is room for in Rocket League, three against three, where four against four is called Chaos.
 */

/** How many a side has as a rule, and how many where four people play together, who are all on one side,
 * or more than two of the others have room for. One more a side, and for a third of the time three or
 * more others are in the picture; one less, and there is nobody to go for two thirds of it. */
const SIDES = { few: 3, many: 4 } as const;
/** How many there are where everyone is for themselves, if not more people than that play together. */
const ALONE = 6;
/** The most there are at all. */
export const FULL_FIELD = 8;

/** How many are in a round that so many people play together. `asked`: so many are to be in it
 * (`?field=8`), by whoever plays alone. */
export function fieldOf(rules: Rules, people: number, asked: number | null = null): number {
  const { few, many } = SIDES;
  const all = Math.min(FULL_FIELD, Math.max(2, people, asked ?? ALONE));
  if (rules === 'solo') return all;
  // both sides have as many
  if (asked) return all + (all % 2);
  return 2 * (people === many || people > 2 * few ? many : few);
}

/** What the card of an arena says of it. */
export function against(rules: Rules, people = 1): string {
  const all = fieldOf(rules, people);
  return rules === 'solo' ? `1 against ${all - 1}` : `${all / 2} against ${all / 2}`;
}

/** Those nobody drives, in such an order that both sides weigh as much as one another, or as nearly as
 * that goes: whoever has a tank has light ones beside them and heavy ones against them. `side`: on which
 * one is who has that place in a list, the `crew` at the end of it. `foe`: that one is against them. */
export function evened(
  others: readonly Make[],
  crew: readonly Make[],
  side: (i: number) => number,
  foe: Make | null = null,
): Make[] {
  const first = others.length;
  const weighs = (all: readonly Make[]): number => all.reduce((n, m) => n + GARAGE[m].spec.mass, 0);
  const drive = (team: number): number => weighs(crew.filter((_, i) => side(first + i) === team));
  const goal = (weighs(others) + drive(1) - drive(0)) / 2;
  const mates = others.filter((_, i) => side(i) === 0).length;
  let ours: Make[] = [];
  let least = Infinity;
  // every way there is to pick so many of them
  for (let set = 0; set < 1 << first; set++) {
    const some = others.filter((_, i) => (set >> i) & 1);
    if (some.length !== mates || (foe && some.includes(foe))) continue;
    const off = Math.abs(goal - weighs(some));
    if (off < least) [ours, least] = [some, off];
  }
  const theirs = others.filter((m) => !ours.includes(m));
  return others.map((_, i) => (side(i) ? theirs : ours).shift()!);
}
