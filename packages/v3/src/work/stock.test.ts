import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Done, Job } from './jobs';
import { Pool } from './pool';

/** What a page's own small store does, for one that has none. */
class Notes {
  readonly all = new Map<string, string>();
  getItem(name: string): string | null {
    return this.all.get(name) ?? null;
  }
  setItem(name: string, what: string): void {
    this.all.set(name, what);
  }
}

/** Builders that say of all they are to lay in that it is there. */
class Fast extends Pool {
  readonly asked: (Job & { kind: 'stock' })[] = [];
  works = true;
  override get many(): boolean {
    return true;
  }
  override do<J extends Job>(job: J, then: (done: Done[J['kind']]) => void): void {
    this.asked.push(job as Job & { kind: 'stock' });
    const done: Done['stock'] = { many: 3, kept: this.works };
    queueMicrotask(() => {
      then(done as Done[J['kind']]);
    });
  }
}

const nap = (): Promise<void> => new Promise((next) => setTimeout(next, 0));

let notes: Notes;
beforeEach(() => {
  vi.stubGlobal('localStorage', (notes = new Notes()));
  vi.stubGlobal('MADE', 'one');
  vi.resetModules();
});
afterEach(() => vi.unstubAllGlobals());

it('lays in one world after another while nobody plays, and takes a note of each', async () => {
  const [{ Stocker }, { stocked }] = [await import('./stock'), await import('./stocked')];
  const pool = new Fast();
  const s = new Stocker(pool, ['lake', 'arena']);
  s.goes(() => false);
  expect(pool.asked).toEqual([]);
  expect(pool.looks).toBe(false);
  s.goes(() => pool.asked.length < 4);
  await nap();
  expect(pool.asked.map(({ world, n }) => `${world} ${n}`)).toEqual([
    'lake 0',
    'lake 1',
    'lake 2',
    'arena 0',
  ]);
  // from now on the builders are to look there first
  expect(pool.looks).toBe(true);
  expect(stocked()).toEqual(['lake']);
  s.goes(() => true);
  await nap();
  expect(stocked()).toEqual(['lake', 'arena']);
  s.goes(() => true);
  expect(pool.asked.length).toBe(6);
  // the next time there is nothing left to do
  const again = new Fast();
  new Stocker(again, ['lake', 'arena']).goes(() => true);
  expect(again.looks).toBe(true);
  expect(again.asked).toEqual([]);
});

it('begins anew with another build, and gives up where nothing can be kept', async () => {
  notes.setItem('demodogs.v3.stock', 'other lake arena');
  const { Stocker } = await import('./stock');
  const pool = new Fast();
  pool.works = false;
  const s = new Stocker(pool, ['lake']);
  expect(pool.looks).toBe(false);
  s.goes(() => true);
  await nap();
  s.goes(() => true);
  expect(pool.asked.length).toBe(1);
});

it('is a list of all that a world is built of, the same each time', async () => {
  const { jobsFor } = await import('./stock');
  const jobs = jobsFor('moon');
  expect(jobs).toEqual(jobsFor('moon'));
  expect(jobs.filter((j) => j.kind === 'vehicle').length).toBe(10);
  expect(jobs.at(-1)).toEqual({ kind: 'beyond', world: 'moon' });
  // as it looks from afar as well: that is what is asked for there
  expect(jobs.every((j) => j.kind !== 'thing' || j.afar)).toBe(true);
});
