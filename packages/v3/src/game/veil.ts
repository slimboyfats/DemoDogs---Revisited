import type { Solid } from '../world/solid';
import { HALF } from '../world/track';
import type { Game } from './game';
import { TILT } from './view';

/** How far the way to the eye goes down the picture for each block it goes up. */
const DOWN = 1 / Math.tan(TILT);
/** How high up something may still be in the way, and where across the vehicle that is asked. */
const HIGH = 130;
const ACROSS = [-13, 0, 13] as const;
/** How wide the hole gets; the seconds one is out of sight before it opens, and for which it stays
 * open after; and how fast it goes, a part of what is left of the way each second. */
const HOLE = { wide: 52, after: 0.08, stays: 0.3, fast: 11 } as const;

/**
 * Nobody loses sight of their own vehicle. Once something stands between it and the eye, a house
 * that is driven through or a tree, a hole is cut into the picture of that. Only to be looked at.
 */
export class Veil {
  /** How wide the hole is now. */
  r = 0;
  private hid = 0;
  private until = -1;

  constructor(private readonly game: Game) {}

  clear(): void {
    this.r = this.hid = 0;
    this.until = -1;
  }

  step(dt: number): void {
    const { time } = this.game;
    this.hid = this.hidden() ? this.hid + dt : 0;
    if (this.hid > HOLE.after) this.until = time + HOLE.stays;
    this.r += ((time < this.until ? HOLE.wide : 0) - this.r) * Math.min(1, dt * HOLE.fast);
  }

  /** Whether most of the driver's vehicle is behind something. On the road that is an arch, and one
   * is out from under it in no time. */
  private hidden(): boolean {
    const { me, world, pieces, waiting } = this.game;
    if (waiting || !me.alive || (me.near && Math.abs(me.spot.d) < HALF)) return false;
    const { x, y } = me;
    const z = me.z + me.spec.mid + 3;
    let ways = 0;
    const ask = (s: Solid): void => {
      ACROSS.forEach((d, i) => {
        if (ways & (1 << i)) return;
        if (s.way(x + d, y, z, x + d, y - HIGH * DOWN, z + HIGH)) ways |= 1 << i;
      });
    };
    world.near(x, y - (HIGH * DOWN) / 2, (HIGH * DOWN) / 2, (s) => {
      const { hold, glass } = s.model.kind;
      if (!glass && (hold === 'fixed' || hold === 'soft')) ask(s);
    });
    for (const p of pieces.all) if (!p.gone && p.reach > 24) ask(p);
    return (ways & (ways - 1)) !== 0;
  }
}
