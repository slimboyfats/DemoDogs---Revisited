import { describe, expect, test } from 'vitest';
import { down, Rising } from './rising';
import type { Spot } from './yard';

const spot = (name: string, x: number, y = 0, z = 0): Spot => ({ name, x, y, z, a: 0 });

/** What happens to all there is in it, picture after picture until it is over: how far down each was, and in
 * which order they got there. */
function watch(
  rising: Rising<string>,
  each = 1 / 60,
): { ways: Map<string, number[]>; sizes: Map<string, number[]>; there: string[]; took: number } {
  const ways = new Map<string, number[]>();
  const sizes = new Map<string, number[]>();
  const there: string[] = [];
  const more = (l: Map<string, number[]>, k: string, v: number): void => {
    l.set(k, [...(l.get(k) ?? []), v]);
  };
  let t = 0;
  for (; !rising.over && t < 20; t += each)
    rising.at(
      t,
      (o, by, size) => {
        more(ways, o, by);
        more(sizes, o, size);
      },
      ({ what }) => there.push(what),
    );
  return { ways, sizes, there, took: t };
}

/** So many of a name, one further off than the other, all made at once. */
function row(at: readonly number[], high: number): Rising<string> {
  const rising = new Rising<string>(0, 0);
  for (const x of at) rising.waits(spot('tree', x), false);
  rising.made('tree', ({ spot: s }) => ({ what: `tree ${s.x}`, high }));
  return rising;
}

describe('what comes up out of the ground', () => {
  test('is there in the end, each of them once, and those far off come later', () => {
    const { there, took } = watch(row([2400, 100, 1200], 40));
    expect(there).toEqual(['tree 100', 'tree 1200', 'tree 2400']);
    expect(took).toBeLessThan(2);
  });

  test('begins all under the ground, gets a little too high and sits down', () => {
    for (const high of [12, 40, 130, 300]) {
      const { ways } = watch(row([100], high), 1 / 240);
      const way = ways.get('tree 100')!;
      expect(way[0]).toBeGreaterThan(high * 0.8);
      const over = -Math.min(...way);
      expect(over).toBeGreaterThan(0.4);
      expect(over).toBeLessThan(5);
      expect(Math.abs(way.at(-1)!)).toBeLessThan(1);
    }
  });

  test('is of big blocks first, and then of smaller ones until it is itself', () => {
    const { sizes } = watch(row([100], 130));
    const seen = sizes.get('tree 100')!;
    expect(seen[0]).toBe(8);
    expect(seen.at(-1)).toBe(0);
    // (0 is as it is, so the smallest of all)
    const small = seen.map((s) => s || 1);
    expect(small).toEqual([...small].sort((a, b) => b - a));
  });

  test('waits for whoever makes it, and is asked for by its name', () => {
    const rising = new Rising<string>(0, 0);
    const [a, b] = [spot('house', 200), spot('tree', 300)];
    rising.waits(a, false);
    rising.waits(b, true);
    rising.made('car', () => ({ what: 'car', high: 9 }));
    expect(rising.moves(() => true)).toBe(false);
    expect(rising.holds(a) && rising.holds(b)).toBe(true);
    rising.made('house', () => ({ what: 'house', high: 60 }));
    expect(rising.moves((o) => o === 'house')).toBe(true);
    expect(rising.moves((o) => o === 'tree')).toBe(false);
    // it is on its way, and one of the same name cannot be made twice
    rising.made('house', () => ({ what: 'another', high: 60 }));
    const got: string[] = [];
    for (let t = 0; t < 3; t += 1 / 60)
      rising.at(
        t,
        () => undefined,
        ({ what }) => got.push(what),
      );
    expect(got).toEqual(['house']);
    expect(rising.holds(a)).toBe(false);
    expect(rising.over).toBe(false);
  });

  test('gives up what one can touch as that is stood up in another way, and nothing else', () => {
    const rising = new Rising<string>(0, 0);
    const [house, stand, far] = [spot('house', 200), spot('stand', 300), spot('house', 400)];
    rising.waits(house, false);
    rising.waits(stand, true);
    rising.waits(far, true);
    rising.made('stand', () => ({ what: 'stand', high: 60 }));
    rising.yields();
    expect(rising.holds(house)).toBe(false);
    expect(rising.holds(stand) && rising.holds(far)).toBe(true);
  });

  test('is all there at once when there is no more time, but for what nobody has made yet', () => {
    const rising = row([100, 900], 40);
    rising.waits(spot('house', 50), false);
    const there: string[] = [];
    rising.ends(({ what }) => there.push(what));
    expect(there.sort()).toEqual(['tree 100', 'tree 900']);
    expect(rising.over).toBe(false);
    expect(rising.moves(() => true)).toBe(false);
  });

  test('goes by time that passes, and not by a clock that is set anew', () => {
    const rising = row([100], 130);
    let last = 0;
    const at = (t: number): void =>
      rising.at(
        t,
        (_, by) => (last = by),
        () => (last = -1),
      );
    for (let t = 50; t < 50.1; t += 1 / 60) at(t);
    const was = last;
    expect(was).toBeGreaterThan(0);
    // a round begins at nought again, and nobody looked for a minute: it goes on from where it was
    at(0);
    expect(last).toBe(was);
    at(60);
    expect(last).not.toBe(-1);
    expect(last).toBeLessThan(was);
  });
});

test('the way up ends where a thing belongs', () => {
  for (const swing of [0, 0.8, 1.7]) {
    expect(down(0, swing)).toBeCloseTo(1, 12);
    expect(down(1, swing)).toBeCloseTo(0, 12);
    expect(down(7, swing)).toBeCloseTo(0, 12);
    expect(down(-1, swing)).toBeCloseTo(1, 12);
  }
});
