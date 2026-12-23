import { expect, test } from 'vitest';
import { shatters } from '../engine/materials';
import type { Solid } from '../world/solid';
import { CUT } from '../world/streets';
import { DT, type Game } from './game';
import type { Make } from './garage';
import { blankGame } from './testing';
import { idle } from './vehicle';

/** The driver alone in the town, the lights just green. */
function inTown(make: Make = 'bruiser'): Game {
  const { game } = blankGame(make, [], 'town');
  game.begin(9);
  game.race.clock = -0.001;
  return game;
}

/** The first thing of that name, and nothing else that stands anywhere near it. */
function find(game: Game, name: string): Solid {
  let found: Solid | null = null;
  const { world } = game;
  world.near(-800, -1200, 4000, (s) => {
    if (s.model.name === name) found ??= s;
  });
  const { x, y } = found!;
  world.near(x, y, 260, (s) => {
    if (!s.model.name.startsWith(name.replace(/\d+$/, ''))) world.remove(s);
    else if (name.startsWith('house') && s !== found) world.remove(s);
  });
  return found!;
}

/** Drive straight on from a place for so long, and tell how fast it went when it was slowest. */
function drive(
  game: Game,
  [x, y]: readonly [number, number],
  a: number,
  speed: number,
  seconds: number,
): number {
  const { me } = game;
  Object.assign(me, { x, y, a, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, spin: 0 });
  me.z = game.world.height(x, y);
  let least = Infinity;
  for (let i = 0; i < seconds / DT; i++) {
    game.mark.lost = 0;
    game.step({ ...idle(), want: a, gas: 1 });
    least = Math.min(least, me.speed);
  }
  return least;
}

/** The way through a house from its front to its back, from so far before it. */
function through(h: Solid, before: number): { from: [number, number]; a: number; long: number } {
  const k = h.model.scale;
  const [c, s] = [h.m[4]! / k, h.m[5]! / k];
  const long = h.model.vol.sy * k;
  const far = long / 2 + before;
  return { from: [h.x - c * far, h.y - s * far], a: Math.atan2(s, c), long: long + before };
}

test('a car goes in through the front of a house and out at its back, and the house comes down after', () => {
  const game = inTown();
  const house = find(game, 'house9');
  const { from, a, long } = through(house, 40);
  const [x, y] = from;
  let out = 0;
  let down = 0;
  drive(game, from, a, 280, DT);
  for (let i = 0; i < 2.4 / DT; i++) {
    game.mark.lost = 0;
    game.step({ ...idle(), want: a, gas: 1 });
    const { me } = game;
    if (!out && (me.x - x) * Math.cos(a) + (me.y - y) * Math.sin(a) > long + 20) out = game.time;
    if (!down && house.left < house.model.count * 0.5) down = game.time;
  }
  expect(out).toBeGreaterThan(0);
  // it stood for as long as someone was in there
  expect(down).toBeGreaterThan(out);
  expect(game.me.alive).toBe(true);
});

test('one that is slow is stopped by a wall, and a tank is not', () => {
  const past = (make: Make, speed: number): number => {
    const game = inTown(make);
    const { from, a } = through(find(game, 'house9'), 38);
    drive(game, from, a, speed, 0.7);
    return (game.me.x - from[0]) * Math.cos(a) + (game.me.y - from[1]) * Math.sin(a);
  };
  expect(past('bruiser', 40)).toBeLessThan(20);
  expect(past('tank', 90)).toBeGreaterThan(60);
});

test('the hall of glass bursts over whoever drives through it, and hardly slows them', () => {
  const game = inTown('streak');
  const halls = [0, 1, 2, 3].map((i) => find(game, `hall${i}`));
  const slowest = drive(game, CUT.at(-210, 0), CUT.a, 300, 1.5);
  expect(slowest).toBeGreaterThan(260);
  expect(game.noises.some((n) => n.what === 'glass')).toBe(true);
  for (const h of halls) expect(h.left).toBeLessThan(h.model.count * 0.6);
  // and it counts as so much of the lap: nobody is lost there
  expect(game.mark.lost).toBeLessThan(0.1);
});

test('a blast breaks the windows about it and leaves the walls', () => {
  const game = inTown();
  const house = find(game, 'house10');
  const panes = (s: Solid): number => s.vol.cells.reduce((n, m) => n + (shatters(m) ? 1 : 0), 0);
  const before = panes(house);
  const { from } = through(house, 24);
  game.blast(...from, 6, 17);
  const { left, model } = house;
  expect(panes(house)).toBeLessThan(before * 0.75);
  expect(model.count - left).toBeLessThan(model.count * 0.1);
});

test('water comes up where a hydrant stood, until it runs dry', () => {
  const game = inTown();
  const { x, y } = find(game, 'hydrant');
  let water = 0;
  game.fx.seen = () => true;
  game.fx.water = (wx, wy) => {
    if (Math.hypot(wx - x, wy - y) < 1) water++;
  };
  const wet = (seconds: number): boolean => {
    const before = water;
    for (let i = 0; i < seconds / DT; i++) game.step(idle());
    return water > before;
  };
  expect(wet(0.2)).toBe(false);
  game.blast(x + 14, y, 6, 15);
  expect(wet(0.2)).toBe(true);
  wet(12);
  expect(wet(0.2)).toBe(false);
});

test('a tree snaps off before whoever comes fast, who goes on slower, and stops one who is slow', () => {
  /** How much of its speed a vehicle keeps at the least, and whether the tree still stands. */
  const meets = (make: Make, speed: number, before: number): [number, boolean] => {
    const { game } = blankGame(make, []);
    game.begin(9);
    game.race.clock = -0.001;
    const { world } = game;
    let tree: Solid | undefined;
    world.near(0, 0, 900, (s) => {
      if (s.model.name === 'tree3') tree ??= s;
    });
    const { x, y } = tree!;
    world.near(x, y, 160, (s) => {
      if (s !== tree) world.remove(s);
    });
    const least = drive(game, [x, y - before], Math.PI / 2, speed, 0.7);
    return [least / speed, tree!.left > tree!.model.count * 0.5];
  };
  const [car, stands] = meets('bruiser', 290, 80);
  expect(stands).toBe(false);
  expect(car).toBeGreaterThan(0.3);
  expect(car).toBeLessThan(0.75);
  expect(meets('tank', 255, 80)[0]).toBeGreaterThan(0.8);
  const [slow, still] = meets('bruiser', 60, 46);
  expect(still).toBe(true);
  expect(slow).toBeLessThan(0.15);
});
