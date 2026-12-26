import { expect, it } from 'vitest';
import { Cellar, type Vault } from './cellar';
import { owned, work, type Job } from './jobs';
import type { Crate } from './pack';
import { Pile } from './pile';

const nap = (ms: number): Promise<void> => new Promise((next) => setTimeout(next, ms));
const thing = (name: string): Job => ({ kind: 'thing', name, afar: true });
const [RED, GREEN, CRATE] = ['barrel-red', 'barrel-green', 'crate'].map(thing) as [Job, Job, Job];

/** A phone's database that says what was put there, and when. */
class Shelf implements Vault {
  readonly names: string[] = [];
  puts: (() => void) | null = null;
  has(name: string): Promise<boolean> {
    return Promise.resolve(this.names.includes(name));
  }
  get(): Promise<Crate | undefined> {
    return Promise.resolve(undefined);
  }
  put(name: string): Promise<void> {
    this.names.push(name);
    this.puts?.();
    return Promise.resolve();
  }
  only(): Promise<void> {
    return Promise.resolve();
  }
}

/** Make something as a builder does, and send it away. */
const makes = (pile: Pile, job: Job): void => {
  const made = work(job);
  pile.adds(job, made);
  structuredClone(made, { transfer: owned(made) });
};

it('puts away what was made once there is nothing else to do, and only then', async () => {
  const shelf = new Shelf();
  const cellar = new Cellar(() => shelf, 'one');
  const pile = new Pile(cellar, 20);
  for (const job of [RED, GREEN, CRATE]) {
    pile.stops();
    makes(pile, job);
    pile.waits();
    await nap(5);
  }
  expect(shelf.names).toEqual([]);
  // the next job comes while the first of them is on its way there: the others have to wait
  shelf.puts = () => pile.stops();
  await nap(60);
  expect(shelf.names).toEqual([`one ${JSON.stringify(RED)}`]);
  shelf.puts = null;
  pile.waits();
  await nap(60);
  expect(shelf.names.length).toBe(3);
  // and it is what was made: nothing is made for it once more
  expect(await cellar.keeps(CRATE, () => work(RED))).toBe(true);
  expect(shelf.names.length).toBe(3);
});

it('holds nothing that is big and soon made again', async () => {
  const shelf = new Shelf();
  const pile = new Pile(new Cellar(() => shelf, 'one'), 0);
  makes(pile, thing('stand'));
  makes(pile, RED);
  await pile.goes();
  expect(shelf.names).toEqual([`one ${JSON.stringify(RED)}`]);
});

it('keeps nothing that comes out another way each time, nor where there is no place for it', async () => {
  const shelf = new Shelf();
  const pile = new Pile(new Cellar(() => shelf, 'one'), 0);
  makes(pile, { kind: 'square', world: 'arena', a: 0, b: 0, digs: [] });
  makes(pile, { kind: 'plain', world: 'lake', from: 200, rows: 2, quick: true });
  await pile.goes();
  expect(shelf.names).toEqual([]);
  makes(pile, { kind: 'plain', world: 'lake', from: 200, rows: 2, quick: false });
  await pile.goes();
  expect(shelf.names.length).toBe(1);
  const none = new Pile(new Cellar(() => shelf, ''), 0);
  makes(none, RED);
  await none.goes();
  expect(shelf.names.length).toBe(1);
});
