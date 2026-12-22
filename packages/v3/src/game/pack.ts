/**
 * What keeps a race a pack, so that there is always somebody to shoot at. Each of the others has a
 * place it would like to have, so far ahead of the driver or behind; it changes as the race goes
 * on, so that they pass each other too. One that is ahead of its place eases off, one that is
 * behind it finds a little more. How much that is has its limits: a driver who drives well gets to
 * the front all the same and one who does not falls back, but nobody is ever alone for long.
 */

/** How far apart the first and the last of them would like to be, half of it, in blocks, and how far
 * ahead of the driver their middle: what is ahead is what one can shoot at. */
const SPREAD = 210;
const AHEAD = 80;
/** How much of that comes and goes, and how fast. */
const DRIFT = { share: 0.5, speed: 0.12 } as const;

/** How far ahead of the driver the `i`th of `n` others would like to be at a time in the race. */
export function berth(i: number, n: number, t: number): number {
  const by = n > 1 ? 1 - (2 * i) / (n - 1) : 0;
  const now = by * (1 - DRIFT.share) + Math.sin(t * DRIFT.speed + i * 2.4) * DRIFT.share;
  return AHEAD + SPREAD * now;
}

/**
 * Which part of its speed one goes at that is `lead` blocks ahead of the driver (behind: below 0)
 * and would like to be `want`; `seen`: the driver looks at it, so it does nothing strange.
 */
export function pace(lead: number, want: number, seen: boolean): number {
  const off = lead - want;
  const p = off > 0 ? 1 - Math.min(0.5, off / 1300) : 1 + Math.min(0.42, -off / 1200);
  return seen ? Math.max(0.86, Math.min(1.24, p)) : p;
}
