import { expect, test } from 'vitest';
import { SURFACE } from '../engine/water';
import type { Game } from './game';
import type { Make } from './garage';
import { onTheRoad, run } from './testing';
import { idle } from './vehicle';

/** Where the brook in the forest goes over the road. */
const FORD = { from: 8320, to: 8490 } as const;

/** The driver by themselves on the road there, so fast. */
function by(s: number, fast: number, make?: Make): Game {
  const { game } = onTheRoad(make);
  const { x, y, a } = game.world.course.stand(s);
  const [vx, vy] = [Math.cos(a) * fast, Math.sin(a) * fast];
  Object.assign(game.me, { x, y, a, vx, vy, z: game.world.surface(x, y) });
  // it finds out where it is now
  run(game, 1 / 120, idle());
  return game;
}

test('one drives through a ford: slower, never stuck, and all of it to be heard', () => {
  for (const make of ['bruiser', 'wasp', 'tank', 'mech', 'bigpaw'] as const) {
    const game = by(FORD.from - 60, 240, make);
    const { me } = game;
    const heard = new Set<string>();
    let least = Infinity;
    let wet = 0;
    for (let i = 0; i < 360 && me.spot.s < FORD.to + 40; i++) {
      const { a } = game.world.course.stand(me.spot.s + 90);
      run(game, 1 / 120, { ...idle(), want: a, gas: 1 });
      for (const { what } of game.noises) heard.add(what);
      game.noises.length = 0;
      if (me.wet <= 0) continue;
      wet++;
      least = Math.min(least, me.speed);
    }
    expect(wet, make).toBeGreaterThan(20);
    expect(me.spot.s, make).toBeGreaterThan(FORD.to);
    expect(least, make).toBeGreaterThan(90);
    expect(least, make).toBeLessThan(me.spec.top * 0.97);
    expect(heard, make).toContain('wade');
  }
});

test('it puts out whoever burns', () => {
  const game = by((FORD.from + FORD.to) / 2, 0);
  game.me.ablaze = 3;
  game.noises.length = 0;
  run(game, 0.05, idle());
  expect(game.me.wet).toBeGreaterThan(0);
  expect(game.me.ablaze).toBe(0);
  expect(game.noises.map((n) => n.what)).toContain('hiss');
});

test('what floats rests on the water, what has wheels on the ground under it', () => {
  const mid = (FORD.from + FORD.to) / 2;
  const [floats, drives] = (['puffer', 'bruiser'] as const).map((make) => {
    const game = by(mid, 0, make);
    run(game, 1.5, idle());
    return game.me;
  });
  expect(floats!.z).toBeGreaterThan(SURFACE - 0.6);
  expect(drives!.z).toBeLessThan(SURFACE);
});

test('no crate lies in the brook', () => {
  const { game } = onTheRoad();
  const { world } = game;
  for (const { x, y } of game.crates.all) expect(world.wet(x, y)).toBe(0);
});
