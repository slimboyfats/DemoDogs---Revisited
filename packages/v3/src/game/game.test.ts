import { expect, test } from 'vitest';
import { DT, type Game } from './game';
import { Rival } from './rival';
import { blankGame } from './testing';
import { idle, type Controls, type Vehicle } from './vehicle';

const run = (g: Game, seconds: number, c: Partial<Controls> = {}): void => {
  for (let i = 0; i < seconds / DT; i++) g.step({ ...idle(), ...c });
};
const named = (g: Game, name: string): Vehicle => g.vehicles.find((v) => v.name === name)!;
/** Leave the driver alone on the track with one other, parked where it is put. */
const parked = (g: Game, name: string, x: number, y: number): Vehicle => {
  const v = named(g, name);
  g.vehicles.splice(0, g.vehicles.length, g.me, v);
  Object.assign(v, { x, y, vx: 0, vy: 0 });
  // nobody drives it
  Object.assign(g, { drivers: new Map() });
  return v;
};

test('a thumb that points along the road drives the car down it', () => {
  const { game } = blankGame();
  game.vehicles.splice(1);
  run(game, 3, { want: 0, gas: 1 });
  expect(game.me.speed).toBeGreaterThan(270);
  expect(Math.abs(game.me.y)).toBeLessThan(5);
});

test('rounds take blocks out of the car ahead until it goes up, and it comes back whole', () => {
  const { game } = blankGame();
  const o = parked(game, 'yellow', game.me.x + 150, 0);
  run(game, 0.6, { fire: true });
  const body = o.rig.part('body');
  expect(body.left).toBeLessThan(body.model.count);
  let t = 0;
  while (o.alive && t < 12) {
    run(game, 0.1, { fire: true });
    t += 0.1;
  }
  expect(o.alive).toBe(false);
  expect(t).toBeGreaterThan(1);
  expect(game.score).toBe(1);
  expect(game.pieces.all.length).toBeGreaterThan(5);
  run(game, 6);
  const back = named(game, 'yellow');
  expect(back).not.toBe(o);
  expect(back.rig.part('body').left).toBe(back.rig.part('body').model.count);
});

test('a rocket digs a hole in the road that stays, and a car feels it', () => {
  const { game } = blankGame();
  game.vehicles.splice(1);
  const x = game.me.x + 420;
  game.blast(x, 0, 4, 17);
  expect(game.world.height(x, 0)).toBeLessThan(-5);
  run(game, 1);
  expect(game.world.height(x, 0)).toBeLessThan(-5);
  let nose = 0;
  for (let i = 0; i < 3 / DT; i++) {
    game.step({ ...idle(), want: 0, gas: 1 });
    nose = Math.min(nose, game.me.pitch);
  }
  expect(nose).toBeLessThan(-0.08);
});

test('a part that is shot to bits comes off, and what it did is gone with it', () => {
  const { game } = blankGame();
  const o = parked(game, 'yellow', game.me.x + 150, 0);
  o.settle();
  const gun = o.rig.part('gun');
  const wheel = o.rig.part('wheel-rl');
  game.blast(gun.x, gun.y, gun.z + 2, 17);
  expect(o.has('gun')).toBe(false);
  expect(o.alive).toBe(true);
  o.settle();
  game.blast(wheel.x, wheel.y + 2, wheel.z, 15);
  expect(o.lame).toBeGreaterThan(0);
});

test('a tank goes through a wall that stops a car', () => {
  const through = (kind: 'car' | 'tank'): number => {
    const { game } = blankGame(kind);
    game.vehicles.splice(1);
    Object.assign(game.me, { x: -500, y: 50, a: Math.PI / 2, vx: 0, vy: 200 });
    run(game, 1.1, { want: Math.PI / 2, gas: 1 });
    return game.me.y;
  };
  expect(through('tank')).toBeGreaterThan(through('car') + 15);
});

test('a race of ten seconds is the same each time, and gives back what it took', () => {
  const race = (): string => {
    const { game, r } = blankGame();
    game.autopilot = new Rival(9, 1, true);
    run(game, 10);
    expect(r.held).toBeLessThan(400);
    return game.vehicles.map((v) => `${v.x.toFixed(3)},${v.y.toFixed(3)}`).join(' ');
  };
  expect(race()).toBe(race());
});
