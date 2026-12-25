import { describe, expect, it } from 'vitest';
import { rises, scaled, type Has } from './rises';

const each = (...ns: number[]): Has[] => ns.map((n, i) => ({ team: i % 2, n }));
/** What each of them has, one side's and then the other's. */
const both = (one: number[], two: number[]): Has[] => [
  ...one.map((n) => ({ team: 0, n })),
  ...two.map((n) => ({ team: 1, n })),
];
const sum = (ns: number[]): number => ns.reduce((a, b) => a + b, 0);

describe('how high a number is', () => {
  it('is more the more it is, and never so near to the next that one could not tell', () => {
    const ns = [1000, 1003, 1500, 1501, 1502, 20];
    const scale = scaled(ns);
    const highs = ns.map((n) => scale.high(n)).sort((a, b) => a - b);
    expect(highs.at(-1)).toBe(1);
    for (const [i, h] of highs.entries()) if (i) expect(h - highs[i - 1]!).toBeGreaterThan(0.04);
    for (const n of ns) expect(Math.round(scale.count(scale.high(n)))).toBe(n);
  });
});

describe('everyone for themselves', () => {
  const ns = [1200, 987, 1045, 1547, 1001, 1146, 1145, 946];
  const { all, won, told, when } = rises(each(...ns), null);

  it('stops one after another, whoever has least first, and whoever has most last', () => {
    const order = ns.map((_, i) => i).sort((a, b) => ns[a]! - ns[b]!);
    expect([...when.keys()].sort((a, b) => when[a]! - when[b]!)).toEqual(order);
    expect(won).toBe(3);
    expect(when[3]).toBe(told);
  });

  it('nobody can tell before that who it will be: all that still go up are as high', () => {
    for (let t = 0; t < told; t += 0.05) {
      const top = Math.max(...all.map((r) => r.up(t)));
      const on = all.filter((_, i) => when[i]! > t && i !== won);
      if (on.length) for (const r of on) expect(r.up(t)).toBeCloseTo(top, 5);
    }
  });

  it('goes up only, and is as high in the end as it is to be', () => {
    for (const r of all) {
      for (let t = 0.05; t < r.at; t += 0.05)
        if (r !== all[won]) expect(r.up(t)).toBeGreaterThanOrEqual(r.up(t - 0.05));
      expect(r.up(9)).toBeCloseTo(r.high, 5);
    }
  });

  it('takes a few seconds, however near to one another they are', () => {
    for (const them of [ns, [1, 1, 1, 1, 1, 1, 1, 2], [3000, 0, 0, 0, 0, 0, 0, 0]]) {
      const r = rises(each(...them), null);
      expect(r.told).toBeGreaterThan(0.5);
      expect(r.told).toBeLessThan(3.4);
    }
  });

  it('nobody has won if two have as many, or none has any', () => {
    expect(rises(each(5, 9, 9, 1), null).won).toBe(-1);
    const none = rises(each(0, 0, 0), null);
    expect(none.won).toBe(-1);
    expect(none.told).toBeLessThan(1);
    expect(none.all.every((r) => r.up(5) === 0)).toBe(true);
  });
});

describe('in teams', () => {
  const [blue, orange] = [
    [1005, 0, 901, 0],
    [783, 362, 782, 0],
  ];

  it('is as high as all that was brought home, whoever has more being higher', () => {
    const r = rises(both(blue, orange), [sum(blue), sum(orange)]);
    expect(r.all.map((s) => s.n)).toEqual([1906, 1927]);
    expect(r.won).toBe(1);
    expect(r.all[1]!.up(9)).toBe(1);
    expect(r.all[0]!.up(9)).toBeLessThan(0.95);
    expect(r.all.map((s) => s.who)).toEqual([
      [0, 1, 2, 3],
      [4, 5, 6, 7],
    ]);
  });

  it('puts on one lot after another, and who leads changes on the way', () => {
    const { all, told, when } = rises(both(blue, orange), [sum(blue), sum(orange)]);
    const lots = [0, 2, 4, 5, 6].map((i) => when[i]!);
    expect(new Set(lots).size).toBe(5);
    expect(Math.max(...lots)).toBeLessThan(told);
    let turns = 0;
    let ahead = 0;
    for (let t = 0; t < told; t += 0.02) {
      const now = Math.sign(all[0]!.up(t) - all[1]!.up(t));
      if (now && ahead && now !== ahead) turns++;
      if (now) ahead = now;
    }
    expect(turns).toBeGreaterThanOrEqual(2);
  });

  it('is told in the same way on every phone, and is no longer than three seconds', () => {
    const them = both([400, 300, 900, 120], [800, 200, 350, 100]);
    const [a, b] = [rises(them, [1720, 1450]), rises(them, [1720, 1450])];
    expect(a.when).toEqual(b.when);
    expect(a.told).toBeLessThan(3.2);
  });

  it('counts what nobody brought as well, and a draw is one', () => {
    // half of it came by itself: a wonder rolled into it
    const r = rises(both([100, 100], [150, 0]), [400, 150]);
    expect(r.all[0]!.n).toBe(400);
    expect(r.all[0]!.up(9)).toBe(1);
    expect(rises(both([100, 0], [60, 40]), [100, 100]).won).toBe(-1);
    // nobody brought any of it
    const none = rises(both([0, 0], [0, 0]), [300, 0]);
    expect(none.won).toBe(0);
    expect(none.all[0]!.up(9)).toBe(1);
  });
});
