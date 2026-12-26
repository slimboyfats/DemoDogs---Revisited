import { expect, test } from 'vitest';
import { identity, type Mat4 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { Volume } from '../engine/volume';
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

test('a piece gives back the blocks it had all by itself, and never those it shared', () => {
  const { game } = onTheRoad();
  const { r } = game;
  const trees: Solid[] = [];
  game.world.near(game.me.x, game.me.y, 900, (s) => {
    if (s.model.name.startsWith('tree')) trees.push(s);
  });
  const [whole, hurt] = [trees[0]!, trees[1]!];
  const shared = [whole, hurt].map((s) => s.model.vol.cells);
  const all = shared.map((l) => l.length);
  hurt.bite(hurt.x, hurt.y, hurt.z, 8);
  const mine = hurt.vol.cells;
  expect(shared).not.toContain(mine);
  const pieces = [whole, hurt].map((s) => game.pieces.fromSolid(s));
  // what comes off a painted thing has its blocks without the paint as well
  const coat = new Volume(4, 4, 4);
  const size = [2, 2, 2] as const;
  const none = { quads: new Uint32Array(0), quadCount: 0, faces: new Uint8Array(0), faceCount: 0 };
  const cells = new Uint8Array(8).fill(1);
  const bit = game.pieces.fromBit(
    {
      cells,
      size,
      at: [0, 0, 0],
      count: 8,
      middle: [1, 1, 1],
      feet: new Float32Array(3),
      mesh: { ...none, size },
    },
    identity(),
    1,
    {},
    coat,
  );
  const under = bit.under!.cells;
  for (const p of [...pieces, bit]) p.free(r);
  for (const l of [mine, cells, under]) expect(l.length).toBe(0);
  expect(shared.map((l) => l.length)).toEqual(all);
  expect(coat.cells.length).toBe(64);
  // whoever still asks one that is gone what it was made of hears of nothing
  expect(bit.vol.get(0, 0, 0)).toBe(0);
});
