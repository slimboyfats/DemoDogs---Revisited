import { afterEach, expect, it, vi } from 'vitest';
import { Tabs } from './tabs';

afterEach(() => vi.useRealTimers());

it('says nothing more once it has left, not even what was on its way', async () => {
  vi.stubGlobal('navigator', { onLine: true });
  const [one, two] = [0, 1].map(() => new Tabs({ delay: 20, jitter: 0, loses: 0 }));
  const said: unknown[] = [];
  two!.hears = (_, what) => void said.push(what);
  const there = (n: number): Promise<void> =>
    vi.waitFor(() => expect(two!.peers.length).toBe(n), { interval: 5 });
  one!.tell({ am: 'one' });
  await there(1);
  const [peer] = two!.peers;
  expect(peer!.told).toEqual({ am: 'one' });
  two!.say(peer!.id, {});
  one!.tell({ am: 'gone' });
  one!.leave();
  one!.leave();
  await there(0);
  await new Promise((next) => setTimeout(next, 60));
  expect(two!.peers).toEqual([]);
  expect(said).toEqual([]);
  two!.leave();
  vi.unstubAllGlobals();
});
