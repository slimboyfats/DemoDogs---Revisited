import type { Dome } from '../engine/domes';
import type { Vec3 } from '../engine/math';

/** The two sides: what they are called, what colour they are on the page, and that of their domes. */
export const TEAMS = [
  { name: 'BLUE', color: '#2f7df0', dome: [0.06, 0.34, 0.95], trim: [1, 1, 1] },
  { name: 'ORANGE', color: '#ff8a1c', dome: [1, 0.42, 0], trim: [0.07, 0.05, 0.05] },
] as const;
/** How much of a dome is left where it stands before one's own vehicle, and within how many blocks of
 * its wall that begins. */
const THIN = { least: 0.3, by: 70 } as const;

interface Place {
  readonly x: number;
  readonly y: number;
}

/** The dome over the home of side `k`, as it is while nothing happens to it: `me` is where one's own
 * vehicle is and `eye` from where that is looked at. */
export function domeOver(k: number, h: Place & { readonly r: number }, me: Place, eye: Vec3): Dome {
  const to = (x: number, y: number): number => Math.hypot(x - h.x, y - h.y);
  const near = Math.min(to(me.x, me.y), to(eye[0], eye[1])) - h.r;
  const { dome, trim } = TEAMS[k]!;
  const { x, y, r } = h;
  const thin = THIN.least + (1 - THIN.least) * Math.max(0, Math.min(1, near / THIN.by));
  return { x, y, z: 0, r, color: dome, trim, flares: 0, thin, knocks: [] };
}
