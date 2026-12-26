import { afterEach, expect, test, vi } from 'vitest';
import { HOURS } from '../world/moods';
import { ARENA_NAMES, groundOf, worldOf, type WorldName } from '../world/worlds';
import { keep, read } from './keep';
import { landNext, landOf } from './land';

afterEach(() => vi.unstubAllGlobals());

/** What there is of that arena at the `nth` of its hours. */
const at = (name: WorldName, nth: number): string | undefined =>
  landOf(name, worldOf(name).hours!.all[nth]!.name);

test('there is something to be seen of every arena at each of its hours before there is a picture', () => {
  const all = new Set<string>();
  for (const name of ARENA_NAMES)
    for (const { name: hour } of worldOf(name).hours!.all) {
      const land = landOf(name, hour);
      expect(land, `${name} ${hour}`).toMatch(/^data:image\/webp;base64,/);
      // it comes with the page itself, and is there at once
      expect(land!.length).toBeLessThan(900);
      all.add(land!);
    }
  // each looks another way, and a place is one in both ways to play there
  expect(all.size).toBe(Object.values(HOURS).reduce((n, { all: hours }) => n + hours.length, 0));
  expect(at('moon-solo', 1)).toBe(at(groundOf('moon-solo'), 1));
  // nobody waits for a race like that
  expect(landOf('canyon', 'sunny')).toBeUndefined();
});

test('the page keeps what it opens with the next time: where one was last, at the hour that is next there', () => {
  expect(landNext(read(null))).toBe(at('arena', 0));
  const been = { moon: 1, arena: 3 };
  expect(landNext(read(JSON.stringify({ arena: 'moon', been })))).toBe(at('moon', 1));
  expect(landNext(read(JSON.stringify({ arena: 'arena', been })))).toBe(at('arena', 2));
  // (one that is not there any more)
  expect(landNext(read(JSON.stringify({ arena: 'attic', been })))).toBe(at('arena', 2));
  // a cup that is not over goes on in its next arena
  const done = [{ who: '3012', had: [4, 3, 2, 1], on: '', sides: [] }];
  const cups = { solo: { from: 'gulch-solo', done, make: 'mule' } };
  expect(landNext(read(JSON.stringify({ arena: 'moon', cups, cup: 'solo' })))).toBe(at('lake', 0));

  const store = new Map<string, string>();
  const sets = vi.fn((key: string, what: string) => void store.set(key, what));
  vi.stubGlobal('localStorage', { setItem: sets });
  const set = read(null);
  keep(set);
  expect(store.get('demodogs.v3.land')).toBe(at('arena', 0));
  // it is written down again only once it is another one
  keep({ ...set, loud: 20 });
  expect(sets).toHaveBeenCalledTimes(3);
  keep({ ...set, arena: 'lake' });
  expect(store.get('demodogs.v3.land')).toBe(at('lake', 0));
});
