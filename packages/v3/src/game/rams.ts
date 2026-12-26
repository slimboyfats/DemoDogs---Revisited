import type { Vehicle } from './vehicle';

/** One drives right at somebody: themselves that fast, nearer to them by so much a second, and on a way that
 * goes past the middle of them by no more than this. */
const RAMS = { fast: 200, nearer: 240, by: 50 } as const;

/** In how many seconds `o` is there, if it drives right at `v` as things are; else null. The dog of whoever
 * plays here barks at that (ears.ts), and to have jumped over it pays (dodges.ts). */
export function rams(o: Vehicle, v: Vehicle): number | null {
  if (o.speed < RAMS.fast) return null;
  const [dx, dy] = [v.x - o.x, v.y - o.y];
  const far = Math.hypot(dx, dy) || 1;
  const [vx, vy] = [o.vx - v.vx, o.vy - v.vy];
  const nearer = (vx * dx + vy * dy) / far;
  if (nearer < RAMS.nearer) return null;
  if (Math.abs(vx * dy - vy * dx) > RAMS.by * Math.hypot(vx, vy)) return null;
  return Math.max(0, far - o.spec.hull.long - v.spec.hull.long) / nearer;
}
