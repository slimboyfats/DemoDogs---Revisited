import { nextOf } from '../game/cup';
import { Days } from '../world/moods';
import { ARENA_NAMES, groundOf, worldOf, type WorldName } from '../world/worlds';
import type { Kept } from './keep';

/** Each arena at each of its hours as one sees it first, with nothing on it yet, in 52 points by 20: all of
 * them together weigh less than one sign on a button. */
const LANDS = import.meta.glob<string>('./lands/*.webp', {
  eager: true,
  query: '?inline',
  import: 'default',
});

/**
 * What there is to be seen of an arena before there is any picture of it: the place itself, soft, as if one's
 * eyes had to get used to the light. It is there from the first moment on, long before any script is, and what
 * there is to do lies over it; then the picture comes out of it. So nobody ever looks at a dark screen with a
 * bar on it.
 */
export const landOf = (name: WorldName, hour: string): string | undefined =>
  LANDS[`./lands/${groundOf(name)}-${hour}.webp`];

/** The one there will be when the page is opened the next time, by what is kept: it is asked for before there
 * is anybody to work it out (index.html). */
export function landNext({ cup, cups, arena, been }: Kept): string | undefined {
  const begun = cup ? cups[cup] : undefined;
  const name = (begun && nextOf(begun)) ?? ARENA_NAMES.find((n) => n === arena) ?? 'arena';
  const { hours } = worldOf(name);
  return hours && landOf(name, new Days(been).next(name, hours).name);
}
