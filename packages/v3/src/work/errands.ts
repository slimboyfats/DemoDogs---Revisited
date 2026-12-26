import { spent } from '../engine/spent';
import { given, work, type Done, type Job } from './jobs';
import type { Pool } from './pool';

/** A thing of so many cells, a grandstand, takes a builder longer than all else there is: what becomes
 * of one counts so much later for every so many, or the page would have to do it itself. */
const BIG = 500_000;

/** They go before all else that builders do: somebody looks at what is to come of a blow. */
const FIRST = (): number => -Infinity;

const cellsOf = (job: Job): number => ('size' in job ? job.size[0] * job.size[1] * job.size[2] : 0);

interface Errand {
  /** The step it counts at. */
  readonly due: number;
  readonly job: Job;
  done: Done[Job['kind']] | null;
  readonly then: (done: never) => void;
}

/**
 * The heavy work that the rules wait for: what came away from a thing that was hit, what pieces a
 * house goes to. Alone it counts as soon as a builder is done with it. With others on other phones
 * it has to count at the very same step on all of them, or each would see another race: so many steps
 * after it was asked for, however long ago it was done.
 */
export class Errands {
  /** After how many steps it counts; 0: as soon as it is done. */
  after = 0;
  private now = 0;
  private readonly all: Errand[] = [];

  constructor(private readonly pool: Pool) {}

  /** Have it done. `then` hears what came of it when that counts, `soon` when it is done, for what is
   * only to be looked at. */
  do<J extends Job>(
    job: J,
    then: (done: Done[J['kind']]) => void,
    soon?: (done: Done[J['kind']]) => void,
  ): void {
    if (!this.after) {
      const both = (done: Done[J['kind']]): void => {
        soon?.(done);
        then(done);
      };
      this.pool.do(job, both, FIRST);
      return;
    }
    const e: Errand = {
      due: this.now + this.after * (1 + Math.floor(cellsOf(job) / BIG)),
      job,
      done: null,
      then: then as (done: never) => void,
    };
    // (they are in the order they count in)
    let at = this.all.length;
    while (at && this.all[at - 1]!.due > e.due) at--;
    this.all.splice(at, 0, e);
    const came = (d: Done[J['kind']]): void => {
      e.done = d;
      soon?.(d);
    };
    this.pool.do(job, came, FIRST, undefined, true);
  }

  /** Whether everything is done that counts at the next step. */
  get ready(): boolean {
    for (const { due, done } of this.all) {
      if (due > this.now + 1) return true;
      if (!done) return false;
    }
    return true;
  }

  /** One step on: what is due counts now, done on the spot if no builder has got to it yet. */
  step(): void {
    this.now++;
    while (this.all.length && this.all[0]!.due <= this.now) {
      const { job, done, then } = this.all.shift()!;
      then((done ?? work(job)) as never);
      // (one that no builder is done with may still have to go to one)
      if (done) spent(...given(job));
    }
  }

  clear(): void {
    this.all.length = this.now = 0;
  }
}
