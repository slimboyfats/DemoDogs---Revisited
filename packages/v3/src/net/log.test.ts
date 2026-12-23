import { expect, test } from 'vitest';
import { idle, type Controls } from '../game/vehicle';
import { GONE, Log, merged, pack, unpack } from './log';

const hands = (c: Partial<Controls>): Controls => ({ ...idle(), ...c });

test('what hands do comes out of the number as it went in', () => {
  for (const c of [
    hands({}),
    hands({ steer: -1, gas: 1 }),
    hands({ steer: 1, brake: true }),
    // a thumb on a wheel turns it as little as it likes
    hands({ steer: -0.35, gas: 1 }),
    hands({ want: 0, gas: 1, fire: true, tow: true }),
    hands({ want: Math.PI / 2, boost: true, big: true }),
    hands({ want: -Math.PI / 4, mine: true, jump: true }),
  ])
    expect(unpack(pack(c))).toEqual(c);
  // any way to point, to a degree or so, wherever round it is counted from
  for (let a = -9; a < 9; a += 0.1) {
    const { want } = unpack(pack(hands({ want: a })));
    expect(Math.cos(want! - a)).toBeGreaterThan(0.9999);
  }
});

test('no hands do what is told of one who is gone', () => {
  const all = hands({ want: -0.01, steer: 1, gas: 1, brake: true, boost: true, fire: true });
  expect(pack({ ...all, big: true, mine: true, tow: true })).not.toBe(GONE);
  expect(unpack(GONE)).toEqual(idle());
});

test('what was pressed for a moment is not lost, what was let go of is', () => {
  const now = unpack(
    merged(pack(hands({ gas: 1, want: 1, fire: true })), pack(hands({ steer: 1, big: true }))),
  );
  expect(now).toEqual(hands({ steer: 1, fire: true, big: true }));
});

const filled = (turns: number, seats = 3): Log => {
  const l = new Log(seats);
  for (let t = 0; t < turns; t++)
    l.add(Array.from({ length: seats }, (_, s) => (s ? pack(hands({ want: t >> s })) : GONE)));
  return l;
};
const same = (a: Log, b: Log): void => {
  expect(b.length).toBe(a.length);
  for (let t = 0; t < a.length; t++)
    for (let s = 0; s < a.seats; s++) expect(b.at(t, s)).toBe(a.at(t, s));
};

test('one log is made out of the letters of another, piece by piece', () => {
  const [a, b] = [filled(40), new Log(3)];
  expect(b.take(0, a.text(0, 12))).toBe(true);
  // what is known already does no harm
  expect(b.take(5, a.text(5, 30))).toBe(true);
  expect(b.take(2, a.text(2, 9))).toBe(true);
  expect(b.take(30, a.text(30))).toBe(true);
  same(a, b);
});

test('nothing is taken in after a gap, nor what is no log', () => {
  const [a, b] = [filled(40), new Log(3)];
  b.take(0, a.text(0, 10));
  expect(b.take(11, a.text(11))).toBe(false);
  for (const bad of ['!', 'AB', 'AAA', '...', 'AAAAAAAAA*'])
    expect(new Log(3).take(0, bad)).toBe(false);
  expect(b.length).toBe(10);
});

test('a text is no longer than it may be, and still whole turns', () => {
  const a = filled(40);
  const b = new Log(3);
  const text = a.text(0, 40, 100);
  expect(text.length).toBeLessThanOrEqual(100);
  expect(b.take(0, text)).toBe(true);
  expect(b.length).toBeGreaterThan(10);
  expect(b.length).toBeLessThan(40);
});
