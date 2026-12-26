import { Layout } from '../world/layout';
import { inView, lotsOf, stripsOf } from '../world/lots';
import { roughly } from '../world/vista';
import { PLACES, worldOf, type WorldName } from '../world/worlds';
import type { Job } from './jobs';
import type { Pool } from './pool';
import { jobOf, needs } from './shelf';
import { made, stocked, stocks } from './stocked';

/**
 * While somebody picks a vehicle or reads how a round went, one of the builders lays in what the
 * arenas are built of (cellar.ts), a thing at a time, so that whatever arena one goes to next is there in
 * half the time. That is work a phone gets warm of, so none of it is done twice, and only what somebody
 * is about to go to is done as fast as it goes.
 */

/** So many of the arenas next to come are laid in at once: the one that is there and the one after it, as
 * each of them is played in two ways. */
const SOON = 4;
/** After each thing for one of the others the builder rests so many times as long as it took: then a phone
 * has a small core do it, which takes a small part of the power for it. */
const RESTS = 4;
/** So long, in ms, there was nothing else to do before any of it begins: by then the builders have put
 * away what was made for whoever waited for it (builder.ts). */
const AFTER = 1200;

/** In which order the arenas are wanted by whoever is in this one: one goes from each to the one after it,
 * and more often than not one plays there as here. */
export function wanted(here: WorldName): readonly WorldName[] {
  const by = worldOf(here).rules ?? 'teams';
  const at = PLACES.findIndex((p) => p[by] === here);
  const all = PLACES.flatMap((_, k) => {
    const { teams, solo } = PLACES[(Math.max(0, at) + k) % PLACES.length]!;
    return by === 'teams' ? [teams, solo] : [solo, teams];
  });
  return at < 0 ? [here, ...all] : all;
}

/** All that has to be made for a world, one job after another. */
export function jobsFor(world: WorldName): readonly Job[] {
  const { arena } = worldOf(world);
  const far = arena?.sees !== undefined;
  const things = needs(new Layout(world)).map((name) => jobOf(name, far));
  if (!far) return things;
  return [
    ...things,
    { kind: 'beyond', world },
    ...lotsOf(world).map((_, n): Job => ({ kind: 'lot', world, n })),
    // (of the one that is there they were put away as they were made, builder.ts)
    ...stripsOf(arena.whole).map((s): Job => ({ kind: 'plain', world, ...s, quick: false })),
  ];
}

/** What one has to have of the ground to look at an arena at all, where a vehicle is picked. */
export function grounds(world: WorldName): readonly Job[] {
  const { arena } = worldOf(world);
  if (!arena?.sees) return [];
  return [
    roughly(world, arena),
    ...inView(world).map(([a, b]): Job => ({ kind: 'square', world, a, b, digs: [] })),
  ];
}

export class Stocker {
  /** How far it is with each of them. */
  private readonly at = new Map<WorldName, number>();
  private busy = false;
  /** Whether there is nothing left to do here, or no way to do it. */
  private done: boolean;
  /** Not before this, by the page's clock. */
  private from = 0;

  constructor(private readonly pool: Pool) {
    for (const world of stocked()) pool.laid.add(world);
    this.done = !made || !pool.many;
  }

  /** One more thing, if there is nothing else to do; to be called for as long as nobody plays. `here`: the
   * arena that is there. */
  goes(free: () => boolean, here: WorldName): void {
    const { pool } = this;
    if (this.done || this.busy) return;
    const now = performance.now();
    if (pool.load || !free()) this.from = Math.max(this.from, now + AFTER);
    if (now < this.from) return;
    const all = wanted(here);
    const nth = all.findIndex((w) => !pool.laid.has(w));
    if (nth < 0) this.done = true;
    else this.lays(all[nth]!, nth < SOON ? 0 : RESTS, () => this.goes(free, here));
  }

  private lays(world: WorldName, rests: number, then: () => void): void {
    const { pool, at } = this;
    const n = at.get(world) ?? 0;
    const from = performance.now();
    this.busy = true;
    pool.do({ kind: 'stock', world, n }, ({ many, kept }) => {
      this.busy = false;
      const now = performance.now();
      this.from = now + (now - from) * rests;
      at.set(world, n + 1);
      if (n + 1 === many) pool.laid.add(world);
      this.done = !kept || (n + 1 === many && !stocks(world));
      then();
    });
  }
}
