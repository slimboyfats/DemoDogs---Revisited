import { expect, test } from 'vitest';
import type { Mat4 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import type { Solid } from '../world/solid';
import { LOOMS } from './pieces';
import { onTheRoad } from './testing';

test('a piece right before the eye is drawn smaller about its middle, one far off as it is', () => {
  const { game } = onTheRoad();
  const trees: Solid[] = [];
  game.world.near(game.me.x, game.me.y, 600, (s) => {
    if (s.model.name.startsWith('tree')) trees.push(s);
  });
  const p = game.pieces.fromSolid(trees[0]!);
  const drawn: Mat4[] = [];
  const r = {
    cut: false,
    before: () => false,
    sees: () => true,
    draw: (_: unknown, m: Mat4) => drawn.push(m.slice()),
  } as unknown as Renderer;
  const wide = (m: Mat4): number => Math.hypot(m[0]!, m[1]!, m[2]!) / p.model.scale;
  /** Where the middle of it is in a picture of it. */
  const middle = (m: Mat4): number[] => {
    const [a, b, c] = p.weight.middle;
    return [0, 1, 2].map((i) => m[i]! * a + m[4 + i]! * b + m[8 + i]! * c + m[12 + i]!);
  };
  for (const off of [1, 3, 40]) game.pieces.draw(r, [p.px + p.reach * off, p.py, p.pz]);
  game.pieces.draw(r);
  const [near, by, far, free] = drawn;
  expect(wide(near!)).toBeCloseTo(LOOMS, 2);
  expect(wide(by!)).toBeCloseTo(LOOMS * 3, 2);
  expect(wide(far!)).toBeCloseTo(1, 5);
  expect(wide(free!)).toBeCloseTo(1, 5);
  middle(near!).forEach((at, i) => expect(at).toBeCloseTo([p.px, p.py, p.pz][i]!, 1));
});
