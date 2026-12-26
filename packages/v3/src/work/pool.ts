import { isKept } from './cellar';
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
/** One that takes long and that nobody waits for: whoever is at that gets nothing else meanwhile. */
const WHOLE = 12;
const LONGS: ReadonlySet<Job['kind']> = new Set([
  ...(['thing', 'vehicle', 'painted', 'plain', 'beyond'] as const),
]);
/** What is seen from near by (game/fines.ts) takes longer yet: whoever is at that has enough to do, and all the
 * ground is for the others. */
const LONGEST = 20;
/** What only has to be fetched is next to nothing: the more of that is asked for at a time the better. */
const LIGHT = 1 / 8;
/** From this rank on nobody waits for a job. In a round no more than half of the builders are at long ones
 * of those at a time: a job in hand is not put down for another, and what breaks would have to wait. */
const LEISURE = 5e4;
/** And down there somebody waits who has nothing else to look at: whoever is free is at that at once, also where
 * another one would take less time for it. */
const AT_ONCE = -4e6;
/** They are waited for so long at most, in ms: one that never comes must not keep a page shut. */
const LATEST = 3000;

/** All that a job says, if it is one that may be asked for ahead: '' for any other, as to spell out the
 * blocks of a thing takes longer than to see to them. */
const saying = (job: Job): string =>
  job.kind === 'square' || job.kind === 'plain' ? JSON.stringify(job) : '';

interface Given extends Waiting {
  readonly hands: number;
  by: Builder;
}

interface Builder {
  readonly w: Worker;
  busy: number;
  /** Whether it was heard of. */
  here: boolean;
}

/**
 * Hands jobs to the builders, the most pressing first. A job that nobody wants any more by the
 * time a builder is free (its rank is Infinity) is dropped. Without builders (a test, a page that
 * may not have any) each job is done on the spot.
 */
export class Pool {
  private readonly builders: Builder[] = [];
  /** Who sculpts all that is seen from near by, unless somebody waits for it. A browser gets faster at what it has
   * done before, so whoever has made a vehicle has one of those in little more than half the time, and a hat in a
   * third. */
  private sculptor: Builder | null = null;
  private readonly waiting: Waiting[] = [];
  private readonly out = new Map<number, Given>();
  private next = 1;
  /** Whether a round goes on, in which things break. */
  fights = false;
  /** The worlds of which all was made before and lies on the phone (cellar.ts). */
  readonly laid = new Set<string>();
  /** Once every builder is there (or late). One that was just sent for only hears of its first jobs
   * when the page has nothing to do for a moment, so whoever has much to do waits for this first. */
  readonly there: Promise<void>;

  /** `heard`: which of them are there already, and which never will be. */
  constructor(crew: readonly Worker[] = [], heard: ReadonlyMap<Worker, boolean> = new Map()) {
    const missing = new Set(crew);
    let all = (): void => undefined;
    this.there = missing.size ? new Promise((ready) => (all = ready)) : Promise.resolve();
    if (missing.size) setTimeout(all, LATEST);
    const hears = (w: Worker): void => {
      missing.delete(w);
      if (!missing.size) all();
    };
    for (const w of crew) {
      const b: Builder = { w, busy: 0, here: heard.get(w) ?? false };
      w.onmessage = ({ data }: MessageEvent<typeof HERE | { id: number; done: never }>) => {
        if (data === HERE) {
          b.here = true;
          return hears(w);
        }
        const it = this.out.get(data.id)!;
        this.out.delete(data.id);
        b.busy -= it.hands;
        it.then(data.done);
        this.deal();
      };
      w.onerror = () => {
        if (!missing.has(w)) return;
        this.loses(b);
        hears(w);
      };
      if (heard.get(w) !== false) this.builders.push(b);
      if (heard.has(w)) hears(w);
    }
  }

  /** One that cannot come, as a browser is too old for it: what it was given is for the others, or for
   * the page itself if there is nobody else. */
  private loses(b: Builder): void {
    const { builders, waiting, out } = this;
    builders.splice(builders.indexOf(b), 1);
    if (this.sculptor === b) this.sculptor = null;
    for (const [id, it] of out)
      if (it.by === b) {
        out.delete(id);
        waiting.push(it);
      }
    if (builders.length) this.deal();
    else
      for (const { job, then } of waiting.splice(0)) (then as (done: unknown) => void)(work(job));
  }

  /** Whether some of what is asked for may lie there. */
  get looks(): boolean {
    return this.laid.size > 0;
  }

  /** Whether there are builders at all. */
  get many(): boolean {
    return this.builders.length > 0;
  }

  /** How many jobs are waiting or being done. */
  get load(): number {
    return this.waiting.length + this.out.size;
  }

  /** What is on its way before anybody asked for it. */
  private readonly early = new Map<string, Promise<never>>();

  /** Have these done, that somebody is sure to ask for, before there is anybody to do that: whoever does
   * then has them as soon as they are there. What nobody came for since the last time is forgotten. */
  ahead(jobs: readonly Job[], rank: number): void {
    this.early.clear();
    for (const job of jobs) {
      const comes = new Promise<never>((there) => {
        this.do(job, there as (done: unknown) => void, () => rank);
      });
      this.early.set(saying(job), comes);
    }
  }

  do<J extends Job>(
    job: J,
    then: (done: Done[J['kind']]) => void,
    rank: () => number = zero,
    dropped?: () => void,
    copied = false,
  ): void {
    const name = this.early.size ? saying(job) : '';
    const comes = this.early.get(name);
    if (comes) {
      this.early.delete(name);
      void comes.then(then);
      return;
    }
    if (!this.builders.length) {
      then(work(job));
      return;
    }
    this.waiting.push({ job, rank, then: then as (done: never) => void, dropped, copied });
    this.deal();
  }

  /** Hand out all that is missed already, as the page has something long to do now and gives out
   * nothing meanwhile; or only what is of a lower rank than `under`. */
  floods(under = 0): void {
    if (this.many) this.deal(Infinity, under);
  }

  /** Whether one more of them may be at something long that nobody waits for. */
  private idles(): boolean {
    let n = 1;
    for (const { hands } of this.out.values()) if (hands >= WHOLE) n++;
    return !this.fights || n <= Math.max(1, this.builders.length >> 1);
  }

  /** Give the builders that have room for it the jobs that press most. */
  private deal(missed: number = HANDS.missed, under = 0): void {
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
      if (!waiting.length || (b.busy >= HANDS.usual && low >= under)) return;
      const { job, copied } = waiting[best]!;
      const alone = job.kind === 'fine';
      const long = alone ? LONGEST : !LONGS.has(job.kind) ? 1 : low < LEISURE ? LONG : WHOLE;
      if (long === WHOLE && !this.idles()) return;
      const [w] = waiting.splice(best, 1);
      const id = this.next++;
      if (alone || job.kind === 'vehicle') this.sculptor ??= b;
      const by = alone && low > AT_ONCE ? this.sculptor! : b;
      const looks = this.looks && isKept(job);
      // (a vehicle as it is seen from near by is only there if somebody looked at it, and what there is in a
      // world alone not before all of that is)
      const light = looks && !alone && (!('world' in job) || this.laid.has(job.world));
      const hands = light ? LIGHT : long;
      this.out.set(id, { ...w!, hands, by });
      by.busy += hands;
      // what is handed over for good is gone if that one never comes, and somebody else is to do it
      by.w.postMessage({ id, job, looks }, copied || !by.here ? [] : given(job));
    }
  }
}

const zero = (): number => 0;
