import { expect, test } from 'vitest';
import { blankGame, run } from './testing';
import { unpacked } from './unpacks';
import { idle } from './vehicle';

test('in the very first round one of them comes by with a heap on it, and stays about for a while', () => {
  const { game } = blankGame('bruiser', undefined, 'arena');
  game.unpacks = () => unpacked(0);
  game.lineUp('bruiser');
  game.begin(1);
  while (!game.race.running) game.step(idle());
  const { me } = game;
  const bout = game.bout!;
  // out on the lawn, where one is safe from nobody
  Object.assign(me, { x: -700, y: 0 });
  const there = (): number =>
    game.vehicles.filter(
      (v) => bout.foes(me, v) && v.load!.n > 180 && Math.hypot(v.x - me.x, v.y - me.y) < 560,
    ).length;
  let first = Infinity;
  let secs = 0;
  for (let t = 0; t < 30; t += 0.5) {
    Object.assign(me, { safe: 1 });
    run(game, 0.5);
    if (!there()) continue;
    first = Math.min(first, t);
    secs += 0.5;
  }
  expect(first).toBeLessThan(12);
  expect(secs).toBeGreaterThan(10);
});
