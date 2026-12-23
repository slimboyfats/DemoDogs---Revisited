import { expect, test } from 'vitest';
import { DT, type Game } from './game';
import type { Make } from './garage';
import { blankGame, onTheRoad } from './testing';
import { idle, type Controls } from './vehicle';

const run = (g: Game, seconds: number, c: Partial<Controls> = {}): void => {
  for (let i = 0; i < seconds / DT; i++) g.step({ ...idle(), ...c });
};

/** A drive at one that is parked on the road ahead: how high it got, and how far. */
function over(make: Make, other: Make): { game: Game; top: number; past: number } {
  const { game } = onTheRoad(make, [other]);
  const { me } = game;
  const o = Object.assign(game.vehicles[0]!, { x: me.x + 130, y: 0, vx: 0, vy: 0 });
  Object.assign(me, { vx: 230 });
  let top = 0;
  for (let i = 0; i < 1.6 / DT; i++) {
    run(game, DT, { want: 0, gas: 1 });
    top = Math.max(top, me.z);
  }
  return { game, top, past: me.x - o.x };
}

test('the big truck rolls over a car, which is worse for the car', () => {
  const { game, top, past } = over('bigpaw', 'bruiser');
  const o = game.vehicles[0]!;
  expect(top).toBeGreaterThan(9);
  expect(past).toBeGreaterThan(90);
  expect(o.strain).toBeGreaterThan(0.15);
  expect(o.strain).toBeLessThan(0.9);
  expect(game.me.strain).toBe(0);
  expect(game.me.over).toBeNull();
  expect(game.news.map((n) => n.text)).toContain('REX SQUASHED');
  // and it comes down on its wheels
  run(game, 1, { want: 0, gas: 1 });
  expect(Math.abs(game.me.pitch)).toBeLessThan(0.1);
});

test('but not over a tank, and a car goes over nobody', () => {
  for (const [make, other] of [
    ['bigpaw', 'tank'],
    ['bruiser', 'wasp'],
  ] as const) {
    const { game, top, past } = over(make, other);
    expect(top, make).toBeLessThan(6);
    expect(past, make).toBeLessThan(0);
    expect(game.news.map((n) => n.text).join()).not.toContain('SQUASHED');
  }
});

test('the driver is not driven over twice in a row', () => {
  const { game } = onTheRoad('bruiser', ['bigpaw']);
  const { me } = game;
  const o = game.vehicles[0]!;
  let n = 0;
  for (let k = 0; k < 2; k++) {
    Object.assign(me, { vx: 0, vy: 0, strain: 0 });
    Object.assign(o, { x: me.x - 110, y: me.y, a: 0, vx: 240, vy: 0, spin: 0, over: null });
    run(game, 0.8);
    n += game.news.splice(0).filter((s) => s.text === 'SQUASHED BY TINY').length;
  }
  expect(n).toBe(1);
});

test('what floats hardly feels holes, and a mine does not feel it', () => {
  const tips = (['bruiser', 'puffer'] as const).map((make) => {
    const { game } = onTheRoad(make);
    const { me } = game;
    for (let i = 0; i < 6; i++) game.blast(me.x + 260 + i * 18, 14, 4, 15);
    game.mines.lay(me.x + 470, 0, 0, me);
    // until the last of the blasts has died down
    run(game, 2);
    Object.assign(me, { vx: 250 });
    let most = 0;
    for (let i = 0; i < 2.2 / DT; i++) {
      run(game, DT, { want: 0, gas: 1 });
      if (game.mines.all.length) most = Math.max(most, Math.abs(me.roll));
    }
    expect(game.mines.all.length, make).toBe(make === 'puffer' ? 1 : 0);
    expect(me.lame > 0, make).toBe(make === 'bruiser');
    return most;
  });
  expect(tips[0]).toBeGreaterThan(0.2);
  expect(tips[1]).toBeLessThan(tips[0]! * 0.6);
});

test('it goes over grass as over the road, and round a bend it goes wide', () => {
  const { game } = onTheRoad('puffer');
  const { me, world } = game;
  world.near(me.x + 300, 150, 420, (s) => world.remove(s));
  Object.assign(me, { y: 150, vx: 260 });
  run(game, 1.5, { want: 0, gas: 1 });
  expect(me.paved).toBe(false);
  expect(me.speed).toBeGreaterThan(270);
  // how far it still goes on its old way before it goes the new one
  const wide = (make: Make): number => {
    const g = onTheRoad(make).game;
    const { x } = g.me;
    g.me.vx = 260;
    run(g, 0.8, { want: 1.2, gas: 1 });
    return g.me.x - x;
  };
  expect(wide('puffer')).toBeGreaterThan(wide('bruiser') + 12);
});

test('eight of the ten race at once, the driver last, and others sit out the next time', () => {
  const { game } = blankGame('bruiser');
  const field = (): Make[] => game.race.entries.map((e) => e.make);
  const first = field();
  expect(first).toHaveLength(8);
  expect(new Set(first).size).toBe(8);
  expect(first.at(-1)).toBe('bruiser');
  expect(first).toEqual(expect.arrayContaining(['bigpaw', 'puffer']));
  // while a vehicle is being picked they stay, but for the one that is picked
  game.lineUp('hauler');
  expect(field().at(-1)).toBe('hauler');
  expect(first.filter((m) => !field().includes(m)).length).toBeLessThan(2);
  game.lineUp('bruiser');
  expect(field()).toEqual(first);
  game.begin(1);
  game.lineUp('bruiser');
  expect(field()).not.toEqual(first);
  expect(field()).toHaveLength(8);
});
