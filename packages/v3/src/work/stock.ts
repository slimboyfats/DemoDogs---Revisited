import { Layout } from '../world/layout';
import { worldOf, type WorldName } from '../world/worlds';
import type { Job } from './jobs';
import type { Pool } from './pool';
import { jobOf, needs } from './shelf';
import { made, stocked, stocks } from './stocked';

/**
 * While somebody picks a vehicle or reads how a round went, one of the builders lays in what the
 * arenas are built of (cellar.ts): the one that is there first, then all the others, a thing at a
 * time. So whatever arena one goes to next, it is there in half the time.
 */

/** All that has to be made for a world, one job after another. */
export function jobsFor(world: WorldName): readonly Job[] {
  const { arena } = worldOf(world);
  const far = arena?.sees !== undefined;
  const all = needs(new Layout(world)).map((name) => jobOf(name, far));
  return arena?.beyond ? [...all, { kind: 'beyond', world }] : all;
}

export class Stocker {
  private readonly left: WorldName[];
  /** Which job of the first of those is next. */
  private n = 0;
  private busy = false;

  constructor(
    private readonly pool: Pool,
    worlds: readonly WorldName[],
  ) {
    const there = stocked();
    pool.looks = there.length > 0;
    this.left = made && pool.many ? worlds.filter((w) => !there.includes(w)) : [];
  }

  /** One more thing, if there is nothing else to do; to be called for as long as nobody plays. */
  goes(free: () => boolean): void {
    const { pool, left } = this;
    const [world] = left;
    if (!world || this.busy || pool.load || !free()) return;
    this.busy = true;
    pool.do({ kind: 'stock', world, n: this.n }, ({ many, kept }) => {
      this.busy = false;
      if (!kept) left.length = 0;
      else if (++this.n >= many) {
        this.n = 0;
        left.shift();
        pool.looks = true;
        if (!stocks(world)) left.length = 0;
      }
      this.goes(free);
    });
  }
}
