import { expect, test } from 'vitest';
import { M } from './materials';
import { DIRS, meshVolume, type Mesh } from './mesher';
import { Volume } from './volume';
import { car } from '../models/car';

const box = (n: number): Volume => new Volume(n, n, n).box(0, 0, 0, n, n, n, M.red);

/** Every block's face a mesh covers, as `x,y,z,direction`, with its four bytes. */
function covered(mesh: Mesh): Map<string, number[]> {
  const out = new Map<string, number[]>();
  for (let i = 0; i < mesh.quadCount; i++) {
    const [place, shape, first] = mesh.quads.subarray(i * 4, i * 4 + 3) as unknown as number[];
    const at = [place! & 1023, (place! >> 10) & 1023, (place! >> 20) & 1023];
    const w = shape! & 1023;
    const h = (shape! >> 10) & 1023;
    const dir = shape! >> 20;
    const { u, v } = DIRS[dir]!;
    for (let b = 0; b < h; b++)
      for (let a = 0; a < w; a++) {
        const p = [...at];
        p[u]! += a;
        p[v]! += b;
        const key = `${p.join()},${dir}`;
        expect(out.has(key)).toBe(false);
        const f = (first! + a + b * w) * 4;
        out.set(key, [...mesh.faces.subarray(f, f + 4)]);
      }
  }
  return out;
}

test('a solid box is six rectangles, whatever colours are in it', () => {
  const v = box(4);
  v.set(1, 1, 3, M.white);
  const m = meshVolume(v);
  expect(m.quadCount).toBe(6);
  expect(m.faceCount).toBe(6 * 16);
  expect(covered(m).get('1,1,3,4')![0]).toBe(M.white);
});

test('a block shot out of a wall leaves a hole with walls and a floor of its own', () => {
  const v = box(5);
  v.set(2, 2, 4, 0);
  const faces = covered(meshVolume(v));
  expect(faces.size).toBe(6 * 25 + 4);
  expect(faces.has('2,2,3,4')).toBe(true);
  // the floor of the hole is dark in its corners and sees less of the sky than the top does
  const floor = faces.get('2,2,3,4')!;
  expect(floor[1]).toBe(255);
  expect(floor[2]).toBeLessThan(faces.get('0,0,4,4')![2]!);
});

test('an edge is told from a flat place and from an inner corner', () => {
  const v = new Volume(4, 1, 2).box(0, 0, 0, 4, 1, 1, M.red);
  v.set(3, 0, 1, M.red);
  const faces = covered(meshVolume(v));
  const edges = (key: string): number[] => {
    const e = faces.get(key)![3]!;
    return [e & 3, (e >> 2) & 3];
  };
  expect(edges('0,0,0,4')).toEqual([1, 0]);
  expect(edges('2,0,0,4')).toEqual([0, 2]);
});

test('the faces of a whole car are all there, once each, and nothing hidden is drawn', () => {
  for (const { vol } of car({ paint: M.red, dark: M.redDark, stripe: M.black, number: 7 }).parts) {
    let open = 0;
    for (let z = 0; z < vol.sz; z++)
      for (let y = 0; y < vol.sy; y++)
        for (let x = 0; x < vol.sx; x++)
          if (vol.get(x, y, z))
            for (const { axis, sign } of DIRS) {
              const q = [x, y, z];
              q[axis]! += sign;
              if (!vol.get(q[0]!, q[1]!, q[2]!)) open++;
            }
    expect(covered(meshVolume(vol)).size).toBe(open);
  }
});

test('a square with its neighbours round it has no walls between them, and none of their faces', () => {
  const v = new Volume(8, 8, 3).box(0, 0, 0, 8, 8, 2, M.grass);
  const m = meshVolume(v, { pad: 2, floor: false });
  expect(m.size).toEqual([4, 4, 2]);
  const faces = covered(m);
  expect(faces.size).toBe(16);
  // its outermost blocks go on flat into the next square
  for (const f of faces.values()) expect(f[3]).toBe(0);
});
