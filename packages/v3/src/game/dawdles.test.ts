import { expect, test } from 'vitest';
import { blankGame, run } from './testing';
import { unpacked } from './unpacks';
import { idle, type Vehicle } from './vehicle';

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

test('a gentle bump gets one its blocks then, and none of the others is after them', () => {
  const { game } = blankGame('bruiser', undefined, 'arena');
  /** How much comes off somebody who is bumped into gently from behind, by whoever drives or by a mate. */
  const off = (rounds: number, driven: boolean): number => {
    game.unpacks = () => unpacked(rounds);
    game.lineUp('bruiser');
    game.begin(1);
    const bout = game.bout!;
    const by = game.vehicles.find((v) => v.driven === driven && v.team === game.me.team)!;
    const foes = game.vehicles.filter((v) => bout.foes(by, v));
    const laden = (): Vehicle | undefined => foes.find((v) => v.load!.n > 200);
    // (it gets its heap as it leaves its home)
    for (let k = 0; k < 40 && !laden(); k++) {
      if (rounds) for (let i = 0; i < 260; i++) foes[0]!.load!.takes(foes[0]!, 3, i, 0, 0, 40);
      run(game, 0.25);
    }
    const foe = laden()!;
    if (!rounds) expect(bout.thieves.worth(foe, game.time)).toBeLessThan(0.2);
    Object.assign(foe, { x: 0, y: 700, a: 0, safe: 0 });
    Object.assign(by, { x: -60, y: 700, a: 0 });
    const { n } = foe.load!;
    bout.rammed(by, foe, -30, 700, 10, 90, [90, 0]);
    return n - foe.load!.n;
  };
  expect(off(0, true)).toBeGreaterThan(60);
  expect(off(0, false)).toBe(0);
  expect(off(9, true)).toBe(0);
});
