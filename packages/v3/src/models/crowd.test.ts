import { expect, test } from 'vitest';
import type { Mesh } from '../engine/mesher';
import { SEATS } from './crowd';
import { CROWDS } from './stadium';
import { BENCHES, STAND } from './trackside';

/** Whose the rectangles of a picture of many are, and how high up each of them reaches. */
const who = (m: Mesh): Map<number, number> => {
  const seen = new Map<number, number>();
  for (let i = 0; i < m.quads.length; i += 4) {
    const own = m.quads[i + 3]!;
    seen.set(own, Math.max(seen.get(own) ?? 0, (m.quads[i]! >>> 20) & 1023));
  }
  return seen;
};

test('on a grandstand all sit on its benches, one beside the other, and the ways up are free', () => {
  expect(SEATS.length).toBeGreaterThan(60);
  for (const { u } of SEATS)
    expect(BENCHES.some(([from, to]) => u > from + 5 && u < to - 5)).toBe(true);
  const rows = [...new Set(SEATS.map((s) => s.z))];
  expect(rows.length).toBe(STAND.rows);
  for (const z of rows) {
    const at = SEATS.filter((s) => s.z === z)
      .map((s) => s.u)
      .sort((a, b) => a - b);
    for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThan(12);
  }
});

test('from afar the same dogs sit there, in fewer rectangles', () => {
  for (const [name, make] of Object.entries(CROWDS)) {
    const looks = make();
    expect(
      looks.map((l) => l.does),
      name,
    ).toEqual([...looks.map((l) => l.does)].sort((a, b) => a - b));
    expect(looks.at(-1)!.does, name).toBe(Infinity);
    const [near, mid, far] = looks.map((l) => who(l.mesh));
    expect(near!.has(0), name).toBe(false);
    expect([...mid!.keys()].sort(), name).toEqual([...near!.keys()].sort());
    expect([...far!.keys()].sort(), name).toEqual([...near!.keys()].sort());
    const [a, b, c] = looks.map((l) => l.mesh.quadCount);
    expect(b! / a!, name).toBeLessThan(0.75);
    // the last is as few as the one before it, only calmer: a head on a shirt
    expect(c!, name).toBeLessThanOrEqual(b!);
    expect(looks[2]!.mesh.faceCount, name).toBeLessThanOrEqual(looks[1]!.mesh.faceCount);
    // and none of them is outside of what it is said to fill
    for (const { mesh } of looks)
      for (const z of who(mesh).values()) expect(z).toBeLessThan(mesh.size[2]);
  }
});
