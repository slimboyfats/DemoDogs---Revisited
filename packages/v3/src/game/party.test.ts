import { expect, test } from 'vitest';
import type { WorldName } from '../world/worlds';
import { DT, type Game } from './game';
import type { Make } from './garage';
import { blankGame, member, party, phones, stand } from './testing';
import { idle } from './vehicle';

test('a party gets the same race on every phone', () => {
  const [one, two, three] = phones('town', ['bruiser', 'mule', 'mech'], 7);
  expect(new Set(one).size).toBe(one!.length);
  expect(two).toEqual(one);
  expect(three).toEqual(one);
});

test('a party gets the same mission on every phone', () => {
  const [one, two, three] = phones('milk', ['bruiser', 'mule', 'wasp'], 7);
  expect(two).toEqual(one);
  expect(three).toEqual(one);
});

/** A party on its way, seen by its first. */
function off(world: WorldName, crew: readonly Make[]): Game {
  const { game } = blankGame('wasp', undefined, world);
  game.lineUp(party(crew));
  game.begin(1);
  game.race.clock = -0.001;
  return game;
}

test('there are eight in a race and three on a mission, however many people drive', () => {
  const race = off('forest', ['wasp', 'mule', 'tank']);
  expect(race.vehicles.length).toBe(8);
  expect(race.people.map((v) => v.name)).toEqual(['wasp', 'mule', 'tank']);
  // one after another behind all the others, and nobody twice
  expect(race.vehicles.slice(5)).toEqual(race.people);
  expect(new Set(race.vehicles.map((v) => v.name)).size).toBe(8);
  const dogs = (g: Game): number => g.vehicles.filter((v) => !v.cat).length;
  const { game } = blankGame('wasp', undefined, 'milk');
  const hearts = (['wasp', 'mule', 'tank'] as const).map((_, i, all) => {
    game.lineUp(party(all.slice(0, i + 1)));
    expect(dogs(game)).toBe(3);
    return game.mission!.hearts;
  });
  expect(hearts).toEqual([3, 5, 6]);
});

test('each does what their own hands do', () => {
  const game = off('forest', ['wasp', 'mule', 'tank']);
  const [one, two, three] = game.people.map((v) => v.x);
  const go = { ...idle(), want: 0, gas: 1 };
  for (let i = 0; i < 1.5 / DT; i++) game.step([idle(), go, idle()]);
  const [a, b, c] = game.people;
  expect(a!.x).toBeCloseTo(one!, -1);
  expect(b!.x - two!).toBeGreaterThan(60);
  expect(c!.x).toBeCloseTo(three!, -1);
});

test('one who is gone is driven by their dog until they are back', () => {
  const game = off('forest', ['wasp', 'mule']);
  const mule = member(game, 1);
  game.seat(1, false);
  expect(game.people.map((v) => v.name)).toEqual(['wasp']);
  for (let i = 0; i < 4 / DT; i++) game.step([idle(), idle()]);
  expect(mule.speed).toBeGreaterThan(80);
  game.seat(1, true);
  expect(game.people.length).toBe(2);
  // the thumb is off again: it rolls to a stop
  for (let i = 0; i < 4 / DT; i++) game.step([idle(), idle()]);
  expect(member(game, 1).speed).toBeLessThan(40);
});

test('whoever blows somebody up gets something for it, whichever phone they have', () => {
  const game = off('forest', ['wasp', 'mule']);
  const [me, friend] = game.people as [typeof game.me, typeof game.me];
  Object.assign(friend, { rockets: 1, boost: 0 });
  const had = me.rockets;
  Object.assign(game.vehicles[0]!, { safe: 0 });
  game.wreck(game.vehicles[0]!, friend);
  expect([friend.rockets, friend.boost]).toEqual([2, 0.5]);
  expect(me.rockets).toBe(had);
  expect(game.entry(friend).wrecks).toBe(1);
  // it is not said to the one who did not do it, and time does not stand still for anybody
  expect(game.news.length).toBe(0);
  game.wreck(me, friend);
  expect(game.news.length).toBe(1);
  expect(game.tempo).toBe(1);
});

test('a cat goes for whoever is nearest, and a lost vehicle costs all of them a heart', () => {
  const game = off('milk', ['wasp', 'mule']);
  const m = game.mission!;
  stand(game, 900);
  const friend = member(game, 1);
  const cat = game.vehicles.find((v) => v.cat && !v.away)!;
  Object.assign(friend, { x: cat.x + 60, y: cat.y, safe: 0 });
  Object.assign(game.me, { x: cat.x + 200, y: cat.y });
  expect(m.nearest(cat, 440) === friend).toBe(true);
  game.wreck(friend, cat);
  expect(m.lives).toBe(m.hearts - 1);
  expect(game.mark.wrecks).toBe(0);
  // one that nobody drives costs nothing
  game.wreck(game.vehicles[0]!, cat);
  expect(m.lives).toBe(m.hearts - 1);
});
