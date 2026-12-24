import { expect, test } from 'vitest';
import type { Solid } from '../world/solid';
import { DT } from './game';
import { blankGame } from './testing';
import { idle } from './vehicle';

test('a hole opens in a house that hides the driver, and closes once they are out of it', () => {
  const { game, r } = blankGame('tank', undefined, 'town');
  Object.assign(game, { drivers: [] });
  game.begin(1);
  const { me, world } = game;
  /** How wide the hole is in the picture after a while. */
  const after = (secs: number, x: number, y: number): number => {
    for (let t = 0; t < secs; t += DT) {
      Object.assign(me, { x, y, z: world.height(x, y), vx: 0, vy: 0, vz: 0 });
      game.step(idle());
    }
    game.draw(game.view.camera(2));
    return r.hole.r;
  };
  let house: Solid | undefined;
  world.near(1000, -1000, 900, (s) => {
    if (s.model.kind.hollow && s.model.vol.sz * s.model.scale > 60) house ??= s;
  });
  const { x, y, reach } = house!;
  const road = world.course.stand(1900);
  expect(after(0.5, road.x, road.y)).toBeLessThan(1);
  expect(after(0.6, x, y)).toBeGreaterThan(40);
  // in front of it nothing is in the way
  expect(after(1.2, x, y - reach - 40)).toBeLessThan(1);
});
