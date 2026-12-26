import { M } from '../engine/materials';
import type { Renderer } from '../engine/renderer';
import { dice } from '../models/kit';
import { benches } from '../models/stadium';
import type { Laid } from './yard';

/** One in so many of those who watch from a stand has a camera with them, and so many on each tier; so
 * high over their seat they hold it up, as those on a tier are bigger. */
const CAMERAS = { stand: 0.09, tier: 2, up: 24, high: 34 } as const;
/** How long a flash is seen for, and what part of the cameras go off at any time: when nothing goes on,
 * and how many more when everybody is beside themselves. */
const LASTS = 0.13;
const FEW = 0.005;
const MANY = 0.05;
/** How big a flash is, for each block it is off, and at the least and the most; and the light about
 * it beside that. */
const SIZE = { by: 0.009, least: 4, most: 24, about: 2.4 } as const;

/** Somebody among those who watch takes a picture now and then, and all of them do when there is
 * something to be seen: a spark here and there on the stands. Worked out from the clock alone. */
export class Flashes {
  /** Where the cameras are, three numbers to one, once there is anything to be seen of them. */
  private at: Float32Array | null = null;

  constructor(private readonly laid: Laid) {}

  private cameras(): Float32Array {
    const { crowd, scenery = [] } = this.laid;
    const tiers = scenery.flatMap((s) => {
      const on = s.bare ? null : benches(s.name);
      return on ? [{ s, on }] : [];
    });
    const spots: number[] = [];
    const below = Math.round(crowd.length * CAMERAS.stand);
    const all = below + tiers.length * CAMERAS.tier;
    for (let i = 0; i < all; i++) {
      const roll = (k: number): number => dice(i, k, 77);
      if (i >= below) {
        const { s, on } = tiers[(i - below) % tiers.length]!;
        const [u, v, z] = on(roll(1), roll(2));
        const [c, n] = [Math.cos(s.a), Math.sin(s.a)];
        spots.push(s.x + u * c - v * n, s.y + u * n + v * c, s.z + z + CAMERAS.high);
      } else {
        const { x, y, z } = crowd[Math.floor(roll(0) * crowd.length)]!;
        spots.push(x, y, z + CAMERAS.up);
      }
    }
    return Float32Array.from(spots);
  }

  /** Those there are at the time `t`, `cheer` (0 to 1) saying how much there is to be seen, for an eye
   * at a place. */
  draw(
    r: Pick<Renderer, 'sees' | 'halos'>,
    t: number,
    cheer: number,
    ex: number,
    ey: number,
  ): void {
    const at = (this.at ??= this.cameras());
    const all = at.length / 3;
    if (!all) return;
    const n = Math.ceil(all * (FEW + MANY * cheer));
    for (let i = 0; i < n; i++) {
      // each has a beat of its own
      const on = t / LASTS + dice(i, 1, 78);
      const slot = Math.floor(on);
      const k = Math.floor(dice(slot, i, 79) * all) * 3;
      const x = at[k]!;
      const y = at[k + 1]!;
      const z = at[k + 2]!;
      if (!r.sees(x, y, z, SIZE.most)) continue;
      const far = Math.hypot(x - ex, y - ey);
      const size = Math.min(SIZE.most, Math.max(SIZE.least, far * SIZE.by));
      // it is there all at once and then shrinks
      const left = 1 - (on - slot);
      r.halos.add(x, y, z, size * (0.35 + 0.65 * left), 1, 0, M.white, 1);
      r.halos.add(x, y, z, size * SIZE.about, 0, 0, M.white, 0.7 * left);
    }
  }
}
