import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { comes } from './comes';
import type { Wire } from './wire';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const wire = (): Wire & { told: object[] } => {
  const told: object[] = [];
  const tell = (what: object): void => void told.push(what);
  return { told, tell } as unknown as Wire & { told: object[] };
};

it('says again and again who is on the way, until they are there', async () => {
  const way = wire();
  let found: (w: Wire) => void = () => undefined;
  const there = comes(new Promise<Wire>((is) => (found = is)), 'Milo', 'abc');
  await vi.advanceTimersByTimeAsync(2000);
  expect(way.told).toEqual([]);
  found(way);
  await vi.advanceTimersByTimeAsync(1100);
  expect(way.told).toEqual(Array.from({ length: 3 }, () => ({ build: 'abc', comes: 'Milo' })));
  expect(await there()).toBe(way);
  await vi.advanceTimersByTimeAsync(2000);
  expect(way.told).toHaveLength(3);
});

it('says nothing any more if one was there before the way was', async () => {
  const way = wire();
  const there = comes(Promise.resolve(way), 'Milo', '');
  expect(await there()).toBe(way);
  await vi.advanceTimersByTimeAsync(2000);
  expect(way.told).toEqual([]);
});
