import { about, type Area } from './area';
import type { Camera } from './renderer';

/**
 * The shadows of what moves are worked out anew for every picture, on a map as fine as it is small.
 * Seen from behind a vehicle that map begins at the lower edge of the picture, and yet this much
 * nearer to the eye, as shadows thin out towards its rim (`RIM` in shaders.ts); it reaches so far
 * before the place the picture is about for each block the eye is off, and no further than that: out
 * there they are too small for one to miss them.
 */
const MOVING = { under: 38, ahead: 1.6, most: 490 } as const;
/** One over how much of the map its rim is. */
export const RIM = 18;

/** How far behind the place a picture is about the ground at its lower edge is. */
export function foot({ at, away, tilt, lens }: Camera): number {
  const down = Math.min(tilt + lens / 2, Math.PI / 2);
  return Math.cos(tilt) * away - (at[2] + Math.sin(tilt) * away) / Math.tan(down);
}

/** What that map takes in: a square of the world, as big whichever way the eye looks. In the evening
 * the shadow of one's own vehicle is long and may fall right towards the eye, so it has to begin
 * where the picture does. */
export function stirred(cam: Camera): Area {
  const { at, away, heading = 0 } = cam;
  const under = foot(cam) + MOVING.under;
  const ahead = Math.min(away * MOVING.ahead, MOVING.most);
  const [on, half] = [(ahead - under) / 2, (ahead + under) / 2];
  return about(at[0] + Math.sin(heading) * on, at[1] + Math.cos(heading) * on, half);
}
