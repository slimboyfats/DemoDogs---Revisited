import { work, type Done, type Job } from './jobs';

interface Waiting {
  readonly job: Job;
  /** The smallest goes first. */
  readonly rank: () => number;
  readonly then: (done: never) => void;
}

/**
 * Hands jobs to the builders, the most pressing first. A job that nobody wants any more by the
 * time a builder is free (its rank is Infinity) is dropped. Without builders (a test, a page that
 * may not have any) each job is done on the spot.
 */
export class Pool {
  private readonly builders: { w: Worker; busy: number }[] = [];
  private readonly waiting: Waiting[] = [];
  private readonly out = new Map<number, Waiting>();
  private next = 1;

  constructor(make?: () => Worker, count = 0) {
    for (let i = 0; i < count && make; i++) {
      const b = { w: make(), busy: 0 };
      b.w.onmessage = ({ data }: MessageEvent<{ id: number; done: never }>) => {
        const job = this.out.get(data.id)!;
        this.out.delete(data.id);
        b.busy--;
        job.then(data.done);
        this.deal();
      };
      this.builders.push(b);
    }
  }

  /** Whether there are builders at all. */
  get many(): boolean {
    return this.builders.length > 0;
  }

  /** How many jobs are waiting or being done. */
  get load(): number {
    return this.waiting.length + this.out.size;
  }

  do<J extends Job>(
    job: J,
    then: (done: Done[J['kind']]) => void,
    rank: () => number = zero,
  ): void {
    if (!this.builders.length) {
      then(work(job));
      return;
    }
    this.waiting.push({ job, rank, then: then as (done: never) => void });
    this.deal();
  }

  /** Give every builder that is free the job that presses most. */
  private deal(): void {
    for (const b of this.builders) {
      // one in hand and one to go on with, so that none stands idle while the page draws
      while (b.busy < 2 && this.waiting.length) {
        let best = 0;
        let low = Infinity;
        for (let i = this.waiting.length - 1; i >= 0; i--) {
          const r = this.waiting[i]!.rank();
          if (r === Infinity) {
            this.waiting.splice(i, 1);
            if (best > i) best--;
          } else if (r <= low) [best, low] = [i, r];
        }
        const [w] = this.waiting.splice(best, 1);
        if (!w) break;
        const id = this.next++;
        this.out.set(id, w);
        b.busy++;
        b.w.postMessage({ id, job: w.job });
      }
    }
  }
}

const zero = (): number => 0;
