import { expect, test } from 'vitest';
import { Room } from './room';

test('runs never overlap, and what is given back joins up again', () => {
  const room = new Room(1000);
  const held: { at: number; n: number }[] = [];
  let dice = 7;
  const roll = (n: number): number => (dice = (dice * 48271) % 2147483647) % n;
  for (let i = 0; i < 2000; i++) {
    if (held.length && roll(2)) {
      const [h] = held.splice(roll(held.length), 1);
      room.give(h!.at, h!.n);
      continue;
    }
    const n = 1 + roll(60);
    const at = room.take(n);
    if (at < 0) continue;
    for (const h of held) expect(at >= h.at + h.n || at + n <= h.at).toBe(true);
    held.push({ at, n });
  }
  for (const h of held) room.give(h.at, h.n);
  expect(room.left).toBe(1000);
  expect(room.runs).toBe(1);
});

test('there is no run longer than what is left in one piece', () => {
  const room = new Room(10);
  const a = room.take(4);
  room.take(2);
  room.give(a, 4);
  expect(room.left).toBe(8);
  expect(room.take(5)).toBe(-1);
  expect(room.take(4)).toBeGreaterThanOrEqual(0);
});
