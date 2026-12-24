import { expect, test } from 'vitest';
import { sidesOf } from './facing';
import { joined } from './joined';
import { M } from './materials';
import { meshVolume } from './mesher';
import { Volume } from './volume';

test('many small meshes are one, each of them in its place and known by its number', () => {
  const [red, blue] = [M.red, M.blue].map((m) =>
    meshVolume(new Volume(2, 2, 3).box(0, 0, 0, 2, 2, 3, m), { floor: false }),
  );
  const all = joined(
    [
      { mesh: red!, x: 0, y: 0, z: 0, own: 7 },
      { mesh: blue!, x: 10, y: 4, z: 5, own: 8 },
      { mesh: red!, x: 20, y: 4, z: 5, own: 9 },
    ],
    [30, 30, 30],
  );
  expect(all.quadCount).toBe(red!.quadCount * 2 + blue!.quadCount);
  // those that look alike share their faces
  expect(all.faceCount).toBe(red!.faceCount + blue!.faceCount);
  const least = new Map<number, number[]>();
  for (let i = 0; i < all.quads.length; i += 4) {
    const [q, own] = [all.quads[i]!, all.quads[i + 3]!];
    const at = [q & 1023, (q >>> 10) & 1023, (q >>> 20) & 1023];
    const was = least.get(own) ?? [999, 999, 999];
    least.set(
      own,
      was.map((v, k) => Math.min(v, at[k]!)),
    );
  }
  expect(Object.fromEntries(least)).toEqual({ 7: [0, 0, 0], 8: [10, 4, 5], 9: [20, 4, 5] });
  // and what looks one way still lies side by side, so that what looks away can be left out
  const sides = sidesOf(all.quads);
  expect(sides.at(-1)).toBe(all.quadCount);
  for (let i = 1; i < sides.length; i++) expect(sides[i]!).toBeGreaterThanOrEqual(sides[i - 1]!);
});
