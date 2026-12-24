import { beforeEach, describe, expect, test } from 'vitest';
import { HALF } from '../world/track';
import type { Mission } from './mission';
import { blankGame, called, onward, run, setOut, stand } from './testing';
import type { Vehicle } from './vehicle';

const { game } = blankGame('bruiser', undefined, 'convoy');
const { course } = game.world;

/** The rig and all it pulls, from the front. */
const all = (): Vehicle[] => game.vehicles.filter((v) => v.tag === 'train');
/** How far the place one is hooked on by is from where it is to be. */
function gap(v: Vehicle): number {
  const { to, back, front } = v.hook!;
  const [x, y] = [to.x - Math.cos(to.a) * back, to.y - Math.sin(to.a) * back];
  return Math.hypot(v.x + Math.cos(v.a) * front - x, v.y + Math.sin(v.a) * front - y);
}

let m: Mission;
beforeEach(() => {
  m = setOut(game, 7600);
  // nobody else is about, and nobody drives the driver
  for (const v of game.vehicles) if (v.cat && !v.tag) Object.assign(v, { dead: 0, away: true });
  onward(game, 'train');
  Object.assign(game.me, { safe: 0 });
});

test('he comes from behind, whole, and goes by', () => {
  const train = all();
  expect(train.map((v) => v.name)).toEqual([
    'cat-rig',
    'cat-wagon',
    'cat-tanker',
    'cat-woolly',
    'cat-wagon',
    'cat-rear',
  ]);
  expect(train.every((v) => v.alive && !v.away)).toBe(true);
  expect(m.done(m.task!)).toEqual([0, 6]);
  expect(m.boss).toBeCloseTo(1, 1);
  run(game, 4);
  const { s } = course.near(game.me.x, game.me.y)!;
  for (const v of train) expect(course.gap(s, v.spot.s), v.name).toBeGreaterThan(0);
});

test('hooked on to one another they go round, on the road all the way', () => {
  // the driver keeps up, over the road where nobody can touch or shoot at them
  for (let i = 0; i < 36; i++) {
    const { s } = all()[0]!.spot;
    stand(game, s - 700);
    game.me.safe = 2;
    run(game, 0.5);
    for (const v of all()) {
      if (v.hook) expect(gap(v)).toBeLessThan(1.5);
      expect(Math.abs(v.spot.d), v.name).toBeLessThan(HALF);
    }
  }
});

describe('shot apart', () => {
  test('the head feels little while there is something behind it, and more alone', () => {
    const [rig, first] = all();
    const usual = m.open(rig!, game.me);
    expect(usual).toBeLessThan(m.open(first!, game.me) * 0.5);
    game.wreck(first!, game.me);
    expect(m.open(rig!, game.me)).toBeGreaterThan(usual * 2);
  });

  test('what hangs behind one that is gone comes loose, rolls on and goes up too', () => {
    const train = all();
    game.wreck(train[3]!, game.me);
    expect(train.map((v) => v.alive)).toEqual([true, true, true, false, true, true]);
    expect(train.map((v) => v.hook !== null)).toEqual([false, true, true, false, false, false]);
    run(game, 2);
    expect(train.map((v) => v.alive)).toEqual([true, true, true, false, false, false]);
    expect(m.done(m.task!)).toEqual([3, 6]);
    expect(m.boss).toBeLessThan(0.52);
  });

  test('with nothing left to pull he runs at the driver, sees stars, and ends it', () => {
    const [rig, first] = all();
    game.wreck(first!, game.me);
    let dazed = false;
    for (let i = 0; i < 40 && !dazed; i++) {
      Object.assign(game.me, { strain: 0, safe: 1 });
      run(game, 0.5);
      dazed = m.dazed;
    }
    expect(dazed).toBe(true);
    expect(m.done(m.task!)).toEqual([5, 6]);
    game.wreck(rig!, game.me);
    // he takes his time to go
    expect(rig!.alive).toBe(true);
    run(game, 3.2);
    expect(rig!.alive).toBe(false);
    expect(m.over).toBe('won');
  });
});

test('mice come out of the last of them only for whoever is behind it', () => {
  const last = called(game, 'cat-rear');
  const mice = (): number =>
    game.vehicles.filter((v) => v.name === 'cat-mouse' && v.alive && !v.away).length;
  // the driver's mates may not come near it either
  for (const v of game.vehicles)
    if (!v.cat && v !== game.me) Object.assign(v, { dead: 0, away: true });
  /** The most of them there are while the driver keeps so far ahead of it. */
  const most = (ahead: number): number => {
    let n = 0;
    for (let i = 0; i < 12; i++) {
      stand(game, last.spot.s + ahead);
      game.me.safe = 0.7;
      run(game, 0.5);
      n = Math.max(n, mice());
    }
    return n;
  };
  expect(most(1100)).toBe(0);
  const n = most(-300);
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThan(4);
});
