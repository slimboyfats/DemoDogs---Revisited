import { spent } from '../engine/spent';
import { groundOf } from '../world/worlds';
import { owned, type Done, type Job } from './jobs';
import { packed, unpacked, type Crate } from './pack';
import { made, STORE, way } from './stocked';

/** The kinds of jobs whose work is put away: those that come out the same each time and take long. */
const KEPT: ReadonlySet<Job['kind']> = new Set([
  ...(['thing', 'vehicle', 'fine', 'beyond', 'lot'] as const),
]);
/** Whether to look there first. A quick look at the ground from afar is not kept, but whoever is in a
 * hurry for one is given the finer one if that lies there. */
export const isKept = (job: Job): boolean =>
  KEPT.has(job.kind) || (job.kind === 'plain' && job.quick && !job.rough);
/** Whether what came of it is put away: of that ground the finer look. */
export const goesThere = (job: Job): boolean =>
  KEPT.has(job.kind) || (job.kind === 'plain' && !job.quick);

/** So long, in ms, one waits for something out of there: to make it anew takes less. */
const PATIENCE = 1000;

/** What of a phone's database is needed: names and what lies there. */
export interface Vault {
  has(name: string): Promise<boolean>;
  get(name: string): Promise<Crate | undefined>;
  put(name: string, what: Crate): Promise<void>;
  /** Clear out all whose name does not begin so. */
  only(begins: string): Promise<void>;
}

/**
 * What the builders made lies in the phone's own database for the next time the page is opened, or for
 * the next arena: to fetch it takes a small part of the time that it takes to make it. Each builder has
 * its own way down there. Whatever goes wrong with it, a phone that keeps nothing or a page that may
 * not ask, a job is simply done as ever.
 */
export class Cellar {
  private vault: Vault | null = null;
  /** Whether it is no use to ask any more, and whether what others left there is cleared out. */
  private shut: boolean;
  private cleared = false;

  constructor(
    private readonly way: () => Vault = phone,
    private readonly build = made,
    private readonly patience = PATIENCE,
  ) {
    this.shut = !build;
  }

  /** Whether anything can be put away there. */
  get open(): boolean {
    return !this.shut;
  }

  /** The way there, which takes a while the first time: so somebody may ask for it beforehand. */
  opens(): Vault {
    return (this.vault ??= this.way());
  }

  private name(job: Job): string {
    // (of a place that is played in two ways one lies there for both)
    const what = 'world' in job ? { ...job, world: groundOf(job.world) } : job;
    const it = what.kind === 'plain' ? { ...what, quick: false } : what;
    return `${this.build} ${JSON.stringify(it)}`;
  }

  /** What came of a job when it was done some other time; nothing if that is not there. */
  async finds<J extends Job>(job: J): Promise<Done[J['kind']] | null> {
    if (this.shut) return null;
    let late: ReturnType<typeof setTimeout> | undefined;
    const waits = new Promise<null>((is) => {
      late = setTimeout(() => {
        // once is enough: some phones never answer
        this.shut = true;
        is(null);
      }, this.patience);
    });
    try {
      return await Promise.race([this.fetches(job), waits]);
    } catch {
      return null;
    } finally {
      clearTimeout(late);
    }
  }

  private async fetches<J extends Job>(job: J): Promise<Done[J['kind']] | null> {
    const crate = await this.opens().get(this.name(job));
    if (!crate) return null;
    const done = (await unpacked(crate)) as Done[J['kind']];
    spent(crate.heap);
    return done;
  }

  /** Put away what comes of a job, if that is not there yet. Whether it is there now. It is made for that
   * alone, so nothing is left of it here. */
  async keeps(job: Job, does: () => Done[Job['kind']]): Promise<boolean> {
    if (this.shut) return false;
    const name = this.name(job);
    try {
      const vault = this.opens();
      if (await vault.has(name)) return true;
      // what another build left there would only lie about
      if (!this.cleared) await vault.only(`${this.build} `);
      this.cleared = true;
      const what = does();
      const crate = await packed(what);
      spent(...owned(what));
      await vault.put(name, crate);
      spent(crate.heap);
      return true;
    } catch {
      return false;
    }
  }
}

/** What a request to the database comes to. */
const answer = <T>(q: IDBRequest<T>): Promise<T> =>
  new Promise((yes, no) => {
    q.onsuccess = () => yes(q.result);
    q.onerror = () => no(q.error);
  });

/** The phone's own. */
export function phone(): Vault {
  const opens = async (): Promise<IDBDatabase> => {
    const all = await answer(way());
    // a later build of the game may want it laid out another way, while this page is open yet
    all.onversionchange = () => all.close();
    return all;
  };
  const db = opens();
  // (whoever asks for something hears that it is of no use)
  db.catch(() => undefined);
  const store = async (mode: IDBTransactionMode): Promise<IDBObjectStore> =>
    (await db).transaction(STORE, mode, { durability: 'relaxed' }).objectStore(STORE);
  return {
    has: async (name) => (await answer((await store('readonly')).count(name))) > 0,
    get: async (name) => (await answer((await store('readonly')).get(name))) as Crate | undefined,
    put: async (name, what) => {
      const s = await store('readwrite');
      const { transaction: all } = s;
      s.put(what, name);
      // a full phone only says so at the end
      await new Promise((yes, no) => {
        all.oncomplete = yes;
        all.onabort = all.onerror = () => no(all.error);
      });
    },
    only: async (begins) => {
      const s = await store('readwrite');
      s.delete(IDBKeyRange.upperBound(begins, true));
      await answer(s.delete(IDBKeyRange.lowerBound(`${begins}\uffff`)));
    },
  };
}
