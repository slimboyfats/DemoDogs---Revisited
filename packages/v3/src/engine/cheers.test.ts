import { expect, test } from 'vitest';
import { Cheers, HOPS, OLA } from './cheers';

/** How high somebody at a place gets from one time to another, and when that is. */
const highest = (c: Cheers, ring: boolean, own: number, a: number, from: number, to: number) => {
  let [z, at] = [0, 0];
  for (let t = from; t < to; t += 0.02) {
    c.now(t, 0, ring);
    c.of(Math.cos(a) * 2000, Math.sin(a) * 2000, own);
    if (c.z > z) [z, at] = [c.z, t];
  }
  return { z, at };
};

test('those who watch hop to a beat of their own, more of them the more there is to be seen', () => {
  const c = new Cheers();
  const hops = (cheer: number): number => {
    let n = 0;
    for (let own = 0; own < 1; own += 0.01) {
      let some = false;
      for (let t = 0; t < 1; t += 0.05) {
        c.now(t, cheer, false);
        c.of(0, 0, own);
        some ||= c.z > 0.2;
      }
      if (some) n++;
    }
    return n;
  };
  expect(hops(0)).toBeGreaterThan(15);
  expect(hops(0)).toBeLessThan(40);
  expect(hops(1)).toBeGreaterThan(95);
  c.now(0.2, 1, false);
  c.of(0, 0, 0.1);
  expect(c.z).toBeLessThanOrEqual(HOPS.high + HOPS.higher);
});

test('a wave goes once round an arena, and gets to one after another', () => {
  const c = new Cheers();
  const till = OLA.first + OLA.takes;
  // somebody who does not hop otherwise
  const still = 0.9;
  const at = [0.4, 1.6, 3, 4.6].map((a) => highest(c, true, still, a, OLA.first, till));
  for (const { z } of at) expect(z).toBeGreaterThan(OLA.high * 0.95);
  for (let i = 1; i < at.length; i++) expect(at[i]!.at).toBeGreaterThan(at[i - 1]!.at + 1);
  // before it and behind it they sit, and on a track nobody ever does it
  expect(highest(c, true, still, 3, 0, OLA.first).z).toBe(0);
  expect(highest(c, true, still, 3, at[2]!.at + 1.5, till).z).toBe(0);
  expect(highest(c, false, still, 3, OLA.first, till).z).toBe(0);
  // there is another one later
  const next = OLA.first + OLA.every;
  expect(highest(c, true, still, 3, till, next).z).toBe(0);
  expect(highest(c, true, still, 3, next, next + OLA.takes).z).toBeGreaterThan(OLA.high * 0.9);
});
