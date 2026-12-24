import { expect, test, vi } from 'vitest';
import type * as Shelf from '../work/shelf';
import { Layout } from '../world/layout';
import { ARENA_NAMES } from '../world/worlds';
import { Blank, blankGame, run } from './testing';
import type { Renderer } from '../engine/renderer';
import type { Kin } from './garage';
import { Stocks } from './stocks';

/** What was taken off the shelf. Things are all a small red block here: which of them are asked for
 * is what this is about, and to sculpt them all takes its time. */
const asked = vi.hoisted(() => new Set<string>());
vi.mock('../work/shelf', async (real) => {
  const shelf = await real<typeof Shelf>();
  const { Volume } = await import('../engine/volume');
  const { shaped } = await import('../engine/shaped');
  const { M } = await import('../engine/materials');
  const block = shaped(new Volume(6, 6, 6).box(0, 0, 0, 6, 6, 6, M.red), 1, {}, true);
  return {
    ...shelf,
    thing: (name: string) => {
      asked.add(name);
      return block;
    },
    assembled: (make: Kin) => {
      asked.add(make);
      return shelf.assembled(make);
    },
  };
});

test.each(ARENA_NAMES)('all that %s needs is asked for before one gets there', async (name) => {
  const { needs } = await import('../work/shelf');
  asked.clear();
  const { game } = blankGame('bruiser', undefined, name);
  game.begin(1);
  run(game, 4, { gas: 1, boost: true });
  game.draw(game.view.camera(2, 1));
  const made = new Set(needs(new Layout(name)));
  expect(asked.size).toBeGreaterThan(60);
  // whatever is not on the list the page would have to sculpt itself, while everybody waits
  expect([...asked].filter((n) => !made.has(n))).toEqual([]);
});

test('what stands nowhere in a world and never comes there is not built for it', async () => {
  const { needs } = await import('../work/shelf');
  const made = needs(new Layout('arena'));
  for (const not of ['hoodoo', 'igloo', 'bait', 'wheel']) expect(made).not.toContain(not);
  expect(new Set(made).size).toBe(made.length);
});

test('a make is taken up once, and a coat of paint nobody wears goes back', () => {
  const r = new Blank();
  const stocks = new Stocks(r as unknown as Renderer);
  stocks.readies('wasp');
  const { held } = r;
  expect(held).toBeGreaterThan(3);
  expect(stocks.of('wasp')).toBe(stocks.of('wasp'));
  expect(r.held).toBe(held);
  const gold = stocks.of('wasp', 'gold');
  expect(gold).not.toBe(stocks.of('wasp'));
  expect(r.held).toBeGreaterThan(held);
  stocks.strips(() => 'gold');
  expect(stocks.of('wasp', 'gold')).toBe(gold);
  stocks.strips(() => null);
  expect(r.held).toBe(held);
});
