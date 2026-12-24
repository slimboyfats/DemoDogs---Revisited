import { expect, test } from 'vitest';
import type { Area } from '../engine/area';
import { Pool } from '../work/pool';
import type { WorldName } from '../world/worlds';
import type { Catfish } from './catfish';
import { DT, type Game, type Party } from './game';
import type { Make } from './garage';
import type { Rocket } from './rocket';
import { blankGame, member, run, Slow, stand, thumb } from './testing';
import { idle } from './vehicle';
import type { Wheel } from './wheel';

const party = (crew: readonly Make[], mine = 0, seed = 4711): Party => ({
  crew,
  mine,
  seed,
  rivals: 1,
});

/** So many seconds of a party on the way, `each` being told of every step; what it all comes to,
 * looked at every so often. */
function plays(game: Game, seconds: number, each?: (step: number) => void): number[] {
  const out: number[] = [];
  for (let i = 0; i < seconds / DT; i++) {
    game.step(Array.from({ length: game.crew }, (_, k) => thumb(game, k, i)));
    each?.(i);
    game.news.length = game.noises.length = 0;
    if (i % 60 === 59) out.push(game.print);
  }
  return out;
}

/** The same party on phones that have little in common, `sets` being done to it as it sets out. */
function phones(
  world: WorldName,
  crew: readonly Make[],
  seconds: number,
  sets: (game: Game) => void = () => undefined,
): number[][] {
  // the first draws nothing, and has just been opened
  const first = blankGame('wasp', undefined, world).game;
  const off = (game: Game, mine: number): void => {
    game.lineUp(party(crew, mine));
    game.begin(1);
    sets(game);
    // the lights are the same for all of them, too
    game.race.clock = -0.5;
  };
  off(first, 0);
  const one = plays(first, seconds);

  // the second is held upright, draws every other step, and somebody has been driving on it before
  const second = blankGame('mule', undefined, world).game;
  second.rivals = 1.2;
  second.begin(3);
  second.race.clock = 0;
  for (let i = 0; i < 5 / DT; i++) second.step(thumb(second, 0, i));
  second.lineUp('tank');
  run(second, 1);
  off(second, 1);
  const two = plays(second, seconds, (i) => {
    if (i % 2) second.draw(second.camera(0.5, 1.3));
  });

  // the third has builders that are never done in time, and nothing at all in its picture
  const builders = [new Slow(), new Slow()];
  const pool = new Pool(builders as unknown as Worker[]);
  const { game: third, r } = blankGame('skitter', undefined, world, pool);
  r.shows = (): Area => ({ x0: 1e6, y0: 1e6, x1: 1e6 + 1, y1: 1e6 + 1 });
  off(third, 2);
  const three = plays(third, seconds, (i) => {
    if (i % 5 === 0) third.draw(third.camera(2.2));
    if (i % 7 === 0) builders[i % 2]!.works();
  });
  return [one, two, three];
}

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

test('a party gets the same round in the arena on every phone', () => {
  const [one, two, three] = phones('arena', ['bruiser', 'mule', 'mech'], 7);
  expect(new Set(one).size).toBe(one!.length);
  expect(two).toEqual(one);
  expect(three).toEqual(one);
});

test.each(['rain', 'moon', 'arms', 'raid'])('and while there is %s in it', (twist) => {
  const [one, two, three] = phones('arena', ['bruiser', 'mule', 'mech'], 6, (game) => {
    // what another phone has seen before, or throws in for a round by itself, is not to matter
    game.luck = game.people.indexOf(game.me) / 3;
    game.twist = [twist];
    game.bout!.left = 93.5;
  });
  expect(new Set(one).size).toBe(one!.length);
  expect(two).toEqual(one);
  expect(three).toEqual(one);
});

test('and on the moon, with the rocket up there and its cubes coming down', () => {
  let over = 0;
  const [one, two, three] = phones('moon', ['bruiser', 'mule', 'mech'], 9, (game) => {
    const { wonder } = game.bout!;
    (wonder as Rocket).hit(null);
    expect((wonder as Rocket).does).toBe('burns');
    over++;
  });
  expect(over).toBe(3);
  expect(new Set(one).size).toBe(one!.length);
  expect(two).toEqual(one);
  expect(three).toEqual(one);
});

test('and at the fair, with the giant wheel on its way through all of it', () => {
  const [one, two, three] = phones('fair', ['bruiser', 'mule', 'mech'], 9, (game) => {
    const { wonder, planets } = game.bout!;
    // there is something for it to knock about, at the end of its way
    for (const p of planets)
      for (let i = 0; i < 900; i++) p.takes(p.x + 60, p.y, 40, 3 + (i % 5), i & 255);
    const v = game.vehicles[0]!;
    const { x, y } = game.bout!.arena.homes[1 - v.team]!;
    const a = Math.atan2(y, x);
    Object.assign(v, { x: -Math.cos(a) * 60, y: -Math.sin(a) * 60, a });
    Object.assign(v, { vx: Math.cos(a) * 560, vy: Math.sin(a) * 560 });
    expect((wonder as Wheel).rammed(v, 560)).toBe(true);
  });
  expect(new Set(one).size).toBe(one!.length);
  expect(two).toEqual(one);
  expect(three).toEqual(one);
});

test('and on the lake, with the catfish after one of them, and holes that freeze over', () => {
  const sees = new Set<string>();
  const [one, two, three] = phones('lake', ['bruiser', 'mule', 'mech'], 9, (game) => {
    const { wonder, planets } = game.bout!;
    for (const p of planets)
      for (let i = 0; i < 900; i++) p.takes(p.x + 60, p.y, 40, 3 + (i % 5), i & 255);
    // one of them has the bait, not far from the others' dome
    const fish = wonder as Catfish;
    const v = game.people[0]!;
    const { x, y } = game.bout!.arena.homes[1 - v.team]!;
    Object.assign(v, { x: 0, y: 0, z: 0, a: Math.atan2(y, x), safe: 0 });
    fish.step(DT);
    fish.step(DT);
    expect(fish.holder?.name).toBe(v.name);
    Object.assign(v, { x: x * 0.5, y: y * 0.5 });
    game.blast(x * 0.5, y * 0.5 + 160, 4, 24);
    game.blast(-300, 500, 4, 30);
    const step = fish.step.bind(fish);
    fish.step = (dt) => (step(dt), sees.add(fish.does), undefined);
  });
  expect([...sees]).toEqual(expect.arrayContaining(['hunts', 'lunges', 'leaps']));
  expect(new Set(one).size).toBe(one!.length);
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
