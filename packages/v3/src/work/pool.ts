import { HERE } from './here';
import { given, work, type Done, type Job } from './jobs';

interface Waiting {
  readonly job: Job;
  /** The smallest goes first; one under 0 is missed already. */
  readonly rank: () => number;
  readonly then: (done: never) => void;
  /** Hears that it will not be done. */
  readonly dropped: (() => void) | undefined;
  /** Whoever asks may have to do it after all: a builder gets a copy of what is in it. */
  readonly copied: boolean;
}

/** How many jobs a builder has at a time: one in hand and one to go on with, so that none stands
 * idle while the page draws; more of what is missed already, or a phone that draws few pictures a
 * second would give out as few jobs. */
const HANDS = { usual: 2, missed: 6 } as const;
/** A job that takes long counts for so many, or one builder would sit on a heap of them while the
 * others have nothing left to do. */
const LONG = 3;
const LONGS: ReadonlySet<Job['kind']> = new Set([
  ...(['thing', 'vehicle', 'painted', 'plain', 'beyond'] as const),
]);
const handsFor = ({ kind }: Job): number => (LONGS.has(kind) ? LONG : 1);
/** They are waited for so long at most, in ms: one that never comes must not keep a page shut. */
const LATEST = 3000;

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
  /** Once every builder is there (or late). One that was just sent for only hears of its first jobs
   * when the page has nothing to do for a moment, so whoever has much to do waits for this first. */
  readonly there: Promise<void>;

  constructor(crew: readonly Worker[] = []) {
    let missing = crew.length;
    let all = (): void => undefined;
    this.there = missing ? new Promise((ready) => (all = ready)) : Promise.resolve();
    if (missing) setTimeout(all, LATEST);
    for (const w of crew) {
      const b = { w, busy: 0 };
      w.onmessage = ({ data }: MessageEvent<typeof HERE | { id: number; done: never }>) => {
        if (data === HERE) {
          if (!--missing) all();
          return;
        }
        const it = this.out.get(data.id)!;
        this.out.delete(data.id);
        b.busy -= handsFor(it.job);
        it.then(data.done);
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
    dropped?: () => void,
    copied = false,
  ): void {
    if (!this.builders.length) {
      then(work(job));
      return;
    }
    this.waiting.push({ job, rank, then: then as (done: never) => void, dropped, copied });
    this.deal();
  }

  /** Hand out all that is missed already, as the page has something long to do now and gives out
   * nothing meanwhile. */
  floods(): void {
    if (this.many) this.deal(Infinity);
  }

  /** Give the builders that have room for it the jobs that press most. */
  private deal(missed: number = HANDS.missed): void {
    const { waiting } = this;
    while (waiting.length) {
      const b = this.builders.reduce((a, o) => (o.busy < a.busy ? o : a));
      if (b.busy >= missed) return;
      let best = 0;
      let low = Infinity;
      for (let i = waiting.length - 1; i >= 0; i--) {
        const r = waiting[i]!.rank();
        if (r === Infinity) {
          const [gone] = waiting.splice(i, 1);
          gone!.dropped?.();
          if (best > i) best--;
        } else if (r <= low) [best, low] = [i, r];
      }
      if (!waiting.length || (b.busy >= HANDS.usual && low >= 0)) return;
      const [w] = waiting.splice(best, 1);
      const id = this.next++;
      this.out.set(id, w!);
      b.busy += handsFor(w!.job);
      b.w.postMessage({ id, job: w!.job }, w!.copied ? [] : given(w!.job));
    }
  }
}

const zero = (): number => 0;
