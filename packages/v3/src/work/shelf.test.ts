import { expect, test } from 'vitest';
import type { Done, Job } from './jobs';
import { Pool } from './pool';
import { assembled, fill, soon, thing } from './shelf';
import { work } from './jobs';

/** One that does what it is asked when it is told to. */
class Later extends Pool {
  readonly asked: Job[] = [];
  private readonly waits: (() => void)[] = [];

  override do<J extends Job>(job: J, then: (done: Done[J['kind']]) => void): void {
    this.asked.push(job);
    this.waits.push(() => {
      then(work(job));
    });
  }

  works(): void {
    this.waits.shift()!();
  }
}

const nap = (): Promise<void> => new Promise((next) => setTimeout(next, 0));

test('what is on its way already is not made a second time, and all who asked hear of it', async () => {
  const pool = new Later();
  const heard: string[] = [];
  const both = Promise.all([
    fill(pool, ['barrel-green', 'wasp'], () => heard.push('one')),
    fill(pool, ['barrel-green'], () => heard.push('other')),
  ]);
  expect(pool.asked.length).toBe(2);
  let there = false;
  void soon('barrel-green').then(() => (there = true));
  await nap();
  expect(there).toBe(false);
  pool.works();
  await nap();
  expect(there).toBe(true);
  expect(heard).toEqual(['one', 'other']);
  pool.works();
  await both;
  expect(heard.length).toBe(3);
  // it is on the shelf from now on: nobody makes it again
  expect(thing('barrel-green')).toBe(thing('barrel-green'));
  expect(assembled('wasp').vehicle.parts.length).toBeGreaterThan(3);
  await fill(pool, ['barrel-green', 'wasp'], () => undefined);
  await soon('barrel-green');
  expect(pool.asked.length).toBe(2);
});

test('one that was made without what it looks like from afar is made once more for that', async () => {
  const pool = new Later();
  const near = thing('barrel-green');
  expect(near.distant).toBeNull();
  const made = fill(pool, ['barrel-green'], () => undefined, true);
  expect(pool.asked).toEqual([{ kind: 'thing', name: 'barrel-green', afar: true }]);
  pool.works();
  await made;
  expect(thing('barrel-green', true).distant).not.toBeNull();
  await fill(pool, ['barrel-green'], () => undefined, true);
  await fill(pool, ['barrel-green'], () => undefined);
  expect(pool.asked.length).toBe(1);
});
