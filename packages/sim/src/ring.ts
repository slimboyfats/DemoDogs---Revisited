import { DT } from '@demodogs/shared';
import { damage } from './damage';
import { away } from './haunt';
import type { Car } from './entities';
import type { World } from './world';

/**
 * A derby's closing ring (`ModeManifest.ring`): the bowl is big for the few cars left in it, and
 * a fight that has thinned out turns into a search. So from `from` seconds in, a ring the shape
 * of the arena draws in on its middle, down to `least` of its size by `until`, and a running car
 * outside it is hurt every half second until it comes back in. It is worked out from the race's
 * clock alone, so every screen of an online derby agrees and the client draws it from the same
 * two functions.
 */

/** How much of the arena the ring still holds, 1 (all of it) down to the mode's `least`. */
export function ringScale(w: World): number {
  const R = w.mode.ring;
  if (!R || !w.oval || w.sandbox) return 1;
  const k = Math.min(1, Math.max(0, (w.raceTime - R.from) / Math.max(1, R.until - R.from)));
  return 1 - (1 - R.least) * k;
}

/** How far outside the ring (x, y) is: 0 or less inside it, 1 a whole ring's width beyond it. */
export function outsideRing(w: World, x: number, y: number): number {
  const O = w.oval;
  if (!O) return -1;
  return Math.hypot((x - O.cx) / O.rx, (y - O.cy) / O.ry) / ringScale(w) - 1;
}

/** Is car c running and outside the ring (the client says so, and shows it burning)? */
export function ringBurns(w: World, c: Car): boolean {
  return !c.wrecked && !away(c) && ringScale(w) < 1 && outsideRing(w, c.x, c.y) > 0;
}

/** Once a tick in a derby: what is outside the ring is hurt, every half second. */
export function updateRing(w: World): void {
  const R = w.mode.ring;
  if (!R || ringScale(w) >= 1 || w.tick % Math.round(0.5 / DT) !== 0) return;
  for (const c of w.cars) if (ringBurns(w, c)) damage(w, c, R.hurt * 0.5, null, c.x, c.y);
}
