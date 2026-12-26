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
  takes = 0;
  override get many(): boolean {
    return true;
  }
  override do<J extends Job>(job: J, then: (done: Done[J['kind']]) => void): void {
    this.asked.push(job as Job & { kind: 'stock' });
    const done: Done['stock'] = { many: 3, kept: this.works };
    queueMicrotask(() => {
      now += this.takes;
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
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** So much time goes by. */
let now = 0;
beforeEach(() => {
  now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
});
/** Let pictures go by for so long, one of them a sixtieth of a second. */
const goes = async (ms: number, picture: () => void): Promise<void> => {
  for (const end = now + ms; now < end; now += 1000 / 60) {
    picture();
    await nap();
  }
};
const of = (pool: Fast): string[] => pool.asked.map(({ world, n }) => `${world} ${n}`);

it('lays in one world after another while nobody plays, and takes a note of each', async () => {
  const [{ Stocker }, { stocked }] = [await import('./stock'), await import('./stocked')];
  const pool = new Fast();
  const s = new Stocker(pool);
  await goes(3000, () => s.goes(() => false, 'lake'));
  expect(pool.asked).toEqual([]);
  expect(pool.looks).toBe(false);
  // not as soon as there is nothing else to do, but a moment later
  await goes(1000, () => s.goes(() => true, 'lake'));
  expect(pool.asked).toEqual([]);
  await goes(400, () => s.goes(() => pool.asked.length < 4, 'lake'));
  expect(of(pool)).toEqual(['lake 0', 'lake 1', 'lake 2', 'lake-solo 0']);
  // from now on the builders are to look there first
  expect(pool.looks).toBe(true);
  expect(stocked()).toEqual(['lake']);
  // the one after it comes next, and it goes on where it was
  await goes(1400, () => s.goes(() => pool.asked.length < 9, 'lake'));
  expect(of(pool).slice(4)).toEqual([
    ...['lake-solo 1', 'lake-solo 2'],
    ...['arena 0', 'arena 1', 'arena 2'],
  ]);
  await goes(9000, () => s.goes(() => true, 'lake'));
  expect(stocked().length).toBe(10);
  expect(pool.asked.length).toBe(30);
  // the next time there is nothing left to do
  const again = new Fast();
  const next = new Stocker(again);
  await goes(3000, () => next.goes(() => true, 'moon'));
  expect(again.looks).toBe(true);
  expect(again.asked).toEqual([]);
});

it('goes for the arena one comes to next wherever one is, and rests a lot for all others', async () => {
  const { Stocker, wanted } = await import('./stock');
  expect(wanted('fair-solo').slice(0, 5)).toEqual([
    ...['fair-solo', 'fair', 'gulch-solo', 'gulch'],
    'lake-solo',
  ]);
  expect(wanted('canyon').slice(0, 3)).toEqual(['canyon', 'arena', 'solo']);
  const pool = new Fast();
  // each thing takes so long
  pool.takes = 100;
  const s = new Stocker(pool);
  await goes(1200, () => s.goes(() => true, 'moon'));
  const from = now;
  while (pool.asked.length < 12) await goes(20, () => s.goes(() => true, 'moon'));
  expect(
    of(pool)
      .slice(0, 12)
      .map((w) => w.split(' ')[0]),
  ).toEqual(['moon', 'moon-solo', 'fair', 'fair-solo'].flatMap((w) => [w, w, w]));
  expect(now - from).toBeLessThan(12 * 100 + 100);
  // one in five of the time is enough for what nobody is about to go to
  await goes(3000, () => s.goes(() => true, 'moon'));
  expect(pool.asked.length - 12).toBeGreaterThan(4);
  expect(pool.asked.length - 12).toBeLessThan(8);
  // but somebody goes to one of those
  pool.asked.length = 0;
  await goes(1000, () => s.goes(() => true, 'lake'));
  expect(of(pool)[1]).toMatch(/^lake \d/);
  expect(pool.asked.length).toBeGreaterThan(7);
});

it('begins anew with another build, and gives up where nothing can be kept', async () => {
  notes.setItem('demodogs.v3.stock', 'other lake arena');
  const { Stocker } = await import('./stock');
  const pool = new Fast();
  pool.works = false;
  const s = new Stocker(pool);
  expect(pool.looks).toBe(false);
  await goes(4000, () => s.goes(() => true, 'lake'));
  expect(pool.asked.length).toBe(1);
});

it('is a list of all that a world is built of, the same each time', async () => {
  const { jobsFor } = await import('./stock');
  const jobs = jobsFor('moon');
  expect(jobs).toEqual(jobsFor('moon'));
  expect(jobs.filter((j) => j.kind === 'vehicle').length).toBe(10);
  expect(jobs).toContainEqual({ kind: 'beyond', world: 'moon' });
  // as it looks from afar as well, where it is ever seen from there: that is what is asked for
  const things = jobs.filter((j) => j.kind === 'thing');
  expect(things).toContainEqual({ kind: 'thing', name: 'crate', afar: true });
  expect(things).toContainEqual({ kind: 'thing', name: 'hat-tophat', afar: false });
});
