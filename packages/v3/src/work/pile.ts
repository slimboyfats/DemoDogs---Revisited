import { spent } from '../engine/spent';
import { goesThere, type Cellar } from './cellar';
import { owned, type Done, type Job } from './jobs';

/** So long, in ms, there is nothing to do before a builder begins with it. */
const IDLE = 300;
/** What takes more bytes than so many does not wait here, and is made once more some day. Those are few, big
 * and plain, as a grandstand is: in the stadium half of all there is to hold, and a sixth of the work. */
const BIG = 1e6;

type Made = Done[Job['kind']];

/**
 * What a builder made for somebody who waited for it, until there is nothing else to do: then it goes to
 * the cellar for the next time, as it would have to be made once more for that. One thing goes after
 * another, so whoever comes with a job meanwhile waits for no more than one of them.
 */
export class Pile {
  private readonly all: { readonly job: Job; readonly made: Made }[] = [];
  private idle: ReturnType<typeof setTimeout> | undefined;
  /** Whether there is nothing else to do. */
  private free = false;

  constructor(
    private readonly cellar: Cellar,
    private readonly wait = IDLE,
  ) {}

  /** That was made, and is about to be sent away. */
  adds(job: Job, made: Made): void {
    if (!this.cellar.open || !goesThere(job)) return;
    const takes = owned(made).reduce((n, l) => n + l.byteLength, 0);
    if (takes < BIG) this.all.push({ job, made: structuredClone(made) });
  }

  /** There is something to do. */
  stops(): void {
    this.free = false;
    clearTimeout(this.idle);
  }

  /** There is nothing to do for now. */
  waits(): void {
    this.stops();
    if (this.all.length) this.idle = setTimeout(() => void this.goes(), this.wait);
  }

  /** Put it away, until there is something else to do. */
  async goes(): Promise<void> {
    this.free = true;
    while (this.free) {
      const it = this.all.shift();
      if (!it) return;
      await this.cellar.keeps(it.job, () => it.made);
      // (if that was there already, or found no room)
      spent(...owned(it.made));
    }
  }
}
