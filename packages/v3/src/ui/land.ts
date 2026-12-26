import { nextOf } from '../game/cup';
import { Days } from '../world/moods';
import { ARENA_NAMES, groundOf, worldOf, type WorldName } from '../world/worlds';
import type { Kept } from './keep';

/**
 * What there is to be seen of an arena before there is any picture of it: the place itself, soft, as if one's
 * eyes had to get used to the light. It is there from the first moment on, long before any script is, and what
 * there is to do lies over it; then the picture comes out of it. So nobody ever looks at a dark screen with a
 * bar on it. Each arena has one for each of its hours, and this is what that is called (land.css).
 */
export const landOf = (name: WorldName, hour: string): string => `${groundOf(name)}-${hour}`;

/** The one there will be when the page is opened the next time, by what is kept: it is asked for before there
 * is anybody to work that out (index.html). */
export function landNext({ cup, cups, arena, been }: Kept): string | undefined {
  const begun = cup ? cups[cup] : undefined;
  const name = (begun && nextOf(begun)) ?? ARENA_NAMES.find((n) => n === arena) ?? 'arena';
  const { hours } = worldOf(name);
  return hours && landOf(name, new Days(been).next(name, hours).name);
}
