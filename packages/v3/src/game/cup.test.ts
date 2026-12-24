import { describe, expect, it } from 'vitest';
import {
  arenasOf,
  bestOf,
  comes,
  cupOf,
  heatOf,
  isHeat,
  leads,
  nextOf,
  resultOf,
  ROUNDS,
  seated,
  table,
  wins,
  type Cup,
  type Result,
} from './cup';
import { MAKES, type Make } from './garage';
import { blankGame } from './testing';

/** A round in which these came in one after another, with so many blocks each. */
const round = (order: readonly Make[], had = order.map((_, i) => 800 - i * 100)): Result => ({
  who: order.map((m) => MAKES.indexOf(m)).join(''),
  had,
  on: '',
  sides: [],
});
/** One that was played in two teams, the first half of them on the one side. */
const match = (order: readonly Make[], sides: readonly [number, number]): Result => ({
  ...round(order),
  on: order.map((_, i) => (i % 2 ? '1' : '0')).join(''),
  sides,
});
const EIGHT = MAKES.slice(0, 8);
const back = [...EIGHT].reverse();
const of = (cup: Cup, make: Make) => table(cup).find((r) => r.make === make);

describe('a cup', () => {
  it('goes through every arena once, from wherever it began', () => {
    expect(arenasOf({ from: 'fair-solo', done: [] })).toEqual([
      ...['fair-solo', 'gulch-solo', 'lake-solo', 'solo', 'moon-solo'],
    ]);
    const cup: Cup = { from: 'lake', done: [round(EIGHT)] };
    expect(nextOf(cup)).toBe('arena');
    expect(nextOf({ from: 'lake', done: Array(ROUNDS).fill(round(EIGHT)) })).toBeNull();
  });

  it('is worth more the better one comes in, and twice as much in the last round', () => {
    const four = Array<Result>(ROUNDS - 1).fill(round(EIGHT));
    const cup: Cup = { from: 'solo', done: four };
    expect(table(cup).map((r) => r.all)).toEqual([40, 32, 24, 20, 16, 12, 8, 4]);
    const whole: Cup = { from: 'solo', done: [...four, round(back)] };
    // who was last four times and first in the end is where the third of all of them is
    expect(of(whole, EIGHT[7]!)).toMatchObject({
      all: 24,
      had: 4,
      was: 8,
      places: [8, 8, 8, 8, 1],
    });
    expect(table(whole).map((r) => r.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('puts whoever did better the last time before one who has as much', () => {
    const [a, b, c, ...rest] = EIGHT;
    const cup: Cup = {
      from: 'solo',
      done: [round([a!, b!, c!, ...rest]), round([b!, a!, c!, ...rest])],
    };
    expect(
      table(cup)
        .map((r) => r.make)
        .slice(0, 3),
    ).toEqual([b, a, c]);
    expect(comes(cup, a!)).toBe(2);
  });

  it('counts the rounds a side has won, and all their blocks if that is as many', () => {
    const done = [
      match(EIGHT, [900, 400]),
      match(EIGHT, [500, 700]),
      match(EIGHT, [600, 600]),
      match(EIGHT, [800, 100]),
    ];
    const cup: Cup = { from: 'moon', done };
    expect(wins(cup)).toEqual([2, 1]);
    expect(leads(cup)).toBe(0);
    // the last one counts twice: whoever is behind can still win
    const lost: Cup = { from: 'moon', done: [...done, match(EIGHT, [100, 200])] };
    expect(wins(lost)).toEqual([2, 3]);
    expect(comes(lost, EIGHT[0]!)).toBe(2);
    expect(comes(lost, EIGHT[1]!)).toBe(1);
    const even: Cup = { from: 'moon', done: done.slice(0, 2) };
    expect(wins(even)).toEqual([1, 1]);
    expect(leads(even)).toBe(0);
    expect(leads({ from: 'moon', done: [] })).toBe(-1);
    // there the table is of blocks
    expect(of(cup, EIGHT[0]!)?.all).toBe(3200);
  });

  it('lets one in who came late, with nothing yet', () => {
    const late = MAKES[9]!;
    const cup: Cup = {
      from: 'solo',
      done: [round(EIGHT), round([late, ...EIGHT.slice(0, 7)])],
    };
    expect(of(cup, late)).toMatchObject({ all: 10, had: 0, was: 0, places: [0, 1] });
    expect(of(cup, EIGHT[7]!)).toBeUndefined();
  });

  it('ends with the best three on the podium, or all of the side that has won', () => {
    expect(bestOf({ from: 'solo', done: [round(EIGHT)] })).toEqual(EIGHT.slice(0, 3));
    const cup: Cup = { from: 'moon', done: [match(EIGHT, [400, 900])] };
    expect(bestOf(cup)).toEqual([1, 3, 5, 7].map((i) => EIGHT[i]));
    // nobody has won: the best of all of them
    expect(bestOf({ from: 'moon', done: [match(EIGHT, [500, 500])] })).toEqual(EIGHT.slice(0, 3));
  });

  it('has everyone who plays along on the side they were on before', () => {
    const cup: Cup = { from: 'moon', done: [match(EIGHT, [400, 900])] };
    const [a, b, c, d, e, f] = EIGHT.map((make) => ({ make }));
    const late = { make: MAKES[9]! };
    // the first four are on the one side: a, c and e were, and whoever is new makes it four
    expect(seated([b!, late, e!, d!, a!, f!, c!], cup)).toEqual([e, a, c, late, b, d, f]);
    const alone: Cup = { from: 'solo', done: [round(EIGHT)] };
    expect(seated([b!, a!], alone)).toEqual([b, a]);
    expect(seated([b!, a!], { from: 'moon', done: [] })).toEqual([b, a]);
  });

  it('tells others what its next round is like', () => {
    const heat = heatOf({ from: 'solo', done: [round(back)] });
    expect(heat.field[0]).toBe(back[0]);
    expect(isHeat(JSON.parse(JSON.stringify(heat)))).toBe(true);
    for (const x of [null, {}, { ...heat, lasts: 9 }, { ...heat, field: ['cat-king'] }])
      expect(isHeat(x)).toBe(false);
  });

  it('comes back from where it was kept as it was, or not at all', () => {
    const cup: Cup = { from: 'gulch', done: [match(EIGHT, [900, 400])] };
    expect(cupOf(JSON.parse(JSON.stringify(cup)))).toEqual(cup);
    const spoilt = (r: object): unknown => ({ from: 'gulch', done: [{ ...cup.done[0], ...r }] });
    for (const x of [
      null,
      {},
      { from: 'forest', done: [] },
      { from: 'gulch', done: Array(ROUNDS + 1).fill(cup.done[0]) },
      { from: 'solo', done: cup.done },
      spoilt({ who: '01234566' }),
      spoilt({ who: '0123456x' }),
      spoilt({ had: [1, 2] }),
      spoilt({ had: [...cup.done[0]!.had.slice(1), -1] }),
      spoilt({ on: '' }),
      spoilt({ sides: [1] }),
    ])
      expect(cupOf(x), JSON.stringify(x)).toBeNull();
  });

  it('is played by the same eight in every round, and none of them is longer than one by itself', () => {
    const { game } = blankGame('mule', undefined, 'arena');
    const first = game.vehicles.map((v) => v.name);
    const usual = game.bout!.left;
    const begun: Cup = { from: 'arena', done: [] };
    game.lineUp('mule', heatOf(begun));
    expect(game.vehicles.map((v) => v.name)).toEqual(first);
    expect(game.bout!.left).toBeLessThanOrEqual(usual);
    game.begin(1);
    const cup: Cup = { from: 'arena', done: [resultOf(game)] };
    // in a round by itself somebody else would sit out by now
    game.lineUp('mule');
    expect(game.vehicles.map((v) => v.name)).not.toEqual(first);
    game.lineUp('mule', heatOf(cup));
    expect(game.vehicles.map((v) => v.name)).toEqual(first);
    // one who comes later takes the place of whoever is last, not that of one who drives
    const out = MAKES.find((m) => !first.includes(m))!;
    const last = table(cup)
      .filter((r) => r.make !== 'mule')
      .at(-1)!.make;
    game.lineUp({ crew: ['mule', out], mine: 0, seed: 5, rivals: 1 }, heatOf(cup));
    const now = game.vehicles.map((v) => v.name);
    expect(now).toHaveLength(8);
    expect([...now].sort()).toEqual([...first.filter((m) => m !== last), out].sort());
  });

  it('is told how a round came out', () => {
    const { game } = blankGame('mule', undefined, 'arena');
    const { bout } = game;
    game.vehicles.forEach((_, i) => (bout!.brings[i] = (i * 37) % 100));
    const { who, had, on, sides } = resultOf(game);
    expect(had).toEqual([...had].sort((a, b) => b - a));
    expect([...who].map((d) => MAKES[Number(d)])).toEqual(
      [...game.vehicles.keys()]
        .sort((a, b) => bout!.brings[b]! - bout!.brings[a]!)
        .map((i) => game.vehicles[i]!.name),
    );
    expect([...on].filter((d) => d === '0')).toHaveLength(4);
    expect(sides).toHaveLength(2);
    expect(cupOf({ from: 'arena', done: [resultOf(game)] })).not.toBeNull();
  });
});
