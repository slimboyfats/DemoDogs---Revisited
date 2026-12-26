import { describe, expect, it, test } from 'vitest';
import { sideOf } from './bout';
import { against, evened, fieldOf } from './field';
import { GARAGE, MAKES, type Make } from './garage';
import { blankGame, party } from './testing';

test.each([
  // alone or up to three, on one side
  [1, 3, 3],
  [2, 3, 3],
  [3, 3, 3],
  // four are together too, and so there are as many against them
  [4, 4, 4],
  // more than that are on both sides
  [5, 3, 3],
  [6, 3, 3],
  [7, 4, 4],
  [8, 4, 4],
])('where there are sides %i people have a round of %i against %i', (people, ours, theirs) => {
  const { game } = blankGame('bruiser', undefined, 'arena');
  if (people > 1) game.lineUp(party(MAKES.slice(0, people)));
  expect(game.people.length).toBe(people);
  expect(game.vehicles.length).toBe(fieldOf('teams', people));
  const on = (team: number): number => game.vehicles.filter((v) => v.team === team).length;
  expect([on(0), on(1)]).toEqual([ours, theirs]);
  const together = new Set(game.people.map((v) => v.team));
  expect(together.size).toBe(people <= 4 ? 1 : 2);
});

test('everyone for themselves there are six, or as many as there are people', () => {
  expect([1, 2, 6, 7, 8].map((n) => fieldOf('solo', n))).toEqual([6, 6, 6, 7, 8]);
  const { game } = blankGame('bruiser', undefined, 'solo');
  expect(game.vehicles.length).toBe(6);
  // and nobody sets out near anybody else
  const { vehicles } = game;
  const from = vehicles.map((_, i) => game.bout!.starts(i));
  for (const [i, a] of from.entries())
    for (const b of from.slice(0, i))
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(1200);
});

it('says on the cards of the arenas how many there will be, by how many play together', () => {
  expect([1, 3, 4, 6, 8].map((n) => against('teams', n))).toEqual([
    ...['3 against 3', '3 against 3', '4 against 4', '3 against 3', '4 against 4'],
  ]);
  expect([1, 6, 8].map((n) => against('solo', n))).toEqual([
    ...['1 against 5', '1 against 5', '1 against 7'],
  ]);
});

it('is as many as whoever plays alone asks for, and friends have the same on every phone', () => {
  const { game } = blankGame('bruiser', undefined, 'arena');
  game.crowd = 8;
  game.lineUp('bruiser');
  expect(game.vehicles.length).toBe(8);
  game.lineUp(party(['bruiser', 'mule']));
  expect(game.vehicles.length).toBe(6);
  expect([1, 5, 99].map((n) => fieldOf('teams', 1, n))).toEqual([2, 6, 8]);
});

it('is made of others each time: nobody is left out for long, or there all the time', () => {
  const { game } = blankGame('bruiser', undefined, 'arena');
  const all: Make[][] = [];
  for (let i = 0; i < 9; i++) {
    all.push(game.race.entries.map((e) => e.make).filter((m) => m !== 'bruiser'));
    game.begin(1);
    game.lineUp('bruiser');
  }
  for (const make of MAKES) {
    if (make === 'bruiser') continue;
    const there = all.map((l) => l.includes(make));
    expect(there.filter(Boolean).length, make).toBeGreaterThan(3);
    expect(there.filter(Boolean).length, make).toBeLessThan(7);
    // out for two rounds at the most
    for (let i = 2; i < there.length; i++) expect(there.slice(i - 2, i + 1), make).toContain(true);
  }
  // and from one to the next there are at least two one has not just met
  for (let i = 1; i < all.length; i++)
    expect(all[i]!.filter((m) => !all[i - 1]!.includes(m)).length).toBeGreaterThan(1);
});

describe('two sides', () => {
  const weigh = (all: readonly Make[]): number => all.reduce((n, m) => n + GARAGE[m].spec.mass, 0);
  /** How much heavier the heavier side of a round is, whoever is in it. */
  const sides = (
    crew: readonly Make[],
    others: readonly Make[],
    foe: Make | null = null,
  ): number => {
    const all = others.length + crew.length;
    const side = (i: number): number => sideOf(i, all, crew.length);
    const l = evened(others, crew, side, foe);
    expect([...l].sort()).toEqual([...others].sort());
    const on = [0, 1].map((k) => [...l, ...crew].filter((_, i) => side(i) === k));
    expect(on[0]!.length).toBe(on[1]!.length);
    if (foe) expect(on[1]).toContain(foe);
    const [a, b] = on.map(weigh) as [number, number];
    return Math.max(a, b) / Math.min(a, b);
  };

  it('weigh as much as one another, whatever one drives and whoever else is in it', () => {
    const { game } = blankGame('bruiser', undefined, 'arena');
    const all: number[] = [];
    for (const own of MAKES)
      for (let i = 0; i < 10; i++) {
        game.lineUp(own);
        const field = game.race.entries.map((e) => e.make).filter((m) => m !== own);
        all.push(sides([own], field));
        for (const foe of field) all.push(sides([own], field, foe));
        const teams = [0, 1].map((k) =>
          game.vehicles.filter((v) => v.team === k).map((v) => v.name as Make),
        );
        // that is how they stand in the round
        expect(Math.max(...teams.map(weigh)) / Math.min(...teams.map(weigh))).toBeLessThan(1.35);
        game.begin(1);
      }
    all.sort((a, b) => a - b);
    expect(all[all.length >> 1]).toBeLessThan(1.15);
    expect(all.at(-1)).toBeLessThan(1.8);
  });

  it('are as people sit if there are many of them', () => {
    expect(sides(['tank', 'mule', 'wasp'], ['puffer', 'bruiser', 'streak'])).toBeGreaterThan(1.5);
    expect(sides(['tank', 'mule'], ['puffer', 'bruiser', 'streak', 'hauler'])).toBeLessThan(1.5);
  });
});
