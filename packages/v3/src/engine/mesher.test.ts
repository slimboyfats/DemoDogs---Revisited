import { expect, test } from 'vitest';
import { M } from './materials';
import { DIRS, FINER, meshFiner, meshVolume, wayOf, type Mesh } from './mesher';
import { empties, shaped } from './shaped';
import { Volume } from './volume';
import { car } from '../models/car';

const box = (n: number): Volume => new Volume(n, n, n).box(0, 0, 0, n, n, n, M.red);
const CAR = car({ paint: M.red, dark: M.redDark, stripe: M.black, number: 7 });

/** Every block's face to be seen that a mesh covers, as `x,y,z,direction`, with its four bytes. A
 * rectangle may run on behind what stands on it, but shows no face twice and none that is not there. */
function covered(vol: Volume, mesh = meshVolume(vol)): Map<string, number[]> {
  const out = new Map<string, number[]>();
  for (let i = 0; i < mesh.quadCount; i++) {
    const [place, shape, first] = mesh.quads.subarray(i * 4, i * 4 + 3) as unknown as number[];
    const at = [place! & 1023, (place! >> 10) & 1023, (place! >> 20) & 1023];
    const w = shape! & 1023;
    const h = (shape! >> 10) & 1023;
    const dir = shape! >> 20;
    const { u, v, axis, sign } = DIRS[dir]!;
    for (let b = 0; b < h; b++)
      for (let a = 0; a < w; a++) {
        const p = [...at] as [number, number, number];
        p[u]! += a;
        p[v]! += b;
        const front = [...p] as [number, number, number];
        front[axis] += sign;
        if (vol.get(...front)) continue;
        expect(vol.get(...p)).toBeGreaterThan(0);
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
  expect(covered(v, m).get('1,1,3,4')![0]).toBe(M.white);
});

test('a block shot out of a wall leaves a hole with walls and a floor of its own', () => {
  const v = box(5);
  v.set(2, 2, 4, 0);
  const faces = covered(v);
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
  const faces = covered(v);
  const edges = (key: string): number[] => {
    const e = faces.get(key)![3]!;
    return [e & 3, (e >> 2) & 3];
  };
  expect(edges('0,0,0,4')).toEqual([1, 0]);
  expect(edges('2,0,0,4')).toEqual([0, 2]);
});

test('the faces of a whole car are all there, once each, and nothing hidden is drawn', () => {
  for (const { vol } of CAR.parts) {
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
    expect(covered(vol).size).toBe(open);
  }
});

/** What is on each face of the picture of a thing from afar, by where its own blocks are that show there. */
function finely({ quads, quadCount, faces }: Mesh): Map<string, number> {
  const out = new Map<string, number>();
  for (let i = 0; i < quadCount; i++) {
    const [place, shape, first] = quads.subarray(i * 4, i * 4 + 3) as unknown as number[];
    expect(shape! & FINER).toBe(FINER);
    const { u, v, axis, sign } = DIRS[wayOf(shape!)]!;
    const at = [place! & 1023, (place! >> 10) & 1023, (place! >> 20) & 1023].map((n) => n * 2);
    if (sign > 0) at[axis]!++;
    const w = (shape! & 1023) * 2;
    for (let b = 0; b < ((shape! >> 10) & 1023) * 2; b++)
      for (let a = 0; a < w; a++) {
        const p = [...at];
        p[u]! += a;
        p[v]! += b;
        out.set(`${p.join()},${wayOf(shape!)}`, faces[(first! + a + b * w) * 4]!);
      }
  }
  return out;
}

test('from afar a thing has bigger blocks, and on them what is on its own', () => {
  const v = new Volume(16, 12, 8).box(0, 0, 0, 16, 12, 8, M.red);
  // a letter on its side, half of it cut out and half of it stuck on, and a step
  for (let z = 1; z < 7; z++) v.set(5, 0, z, z % 2 ? M.white : 0);
  v.box(0, 0, 6, 4, 12, 8, 0);
  const half = v.halved();
  const m = meshFiner(v, half);
  expect(m.quadCount).toBe(meshVolume(half, { plain: true }).quadCount);
  expect(m.glass).toBeUndefined();
  const on = finely(m);
  for (let z = 0; z < 8; z++)
    for (let x = 0; x < 16; x++)
      if (z < 6 || x > 3) expect(on.get(`${x},0,${z},3`)).toBe(v.get(x, 0, z) || M.red);
  expect(on.get('2,3,5,4')).toBe(M.red);
  expect(on.has('2,3,7,4')).toBe(false);
});

test('one sees through glass from afar too, and thin bars stay thin', () => {
  // a house of glass with a post every eight blocks, and something green in it
  const v = new Volume(32, 16, 16).shape((x, y, z) => {
    if (y > 1 && y < 15) return y > 5 && y < 9 && z < 12 ? M.leaf : 0;
    return y < 1 || y > 15 ? (Math.floor(x) % 8 === 5 ? M.white : M.pane) : 0;
  });
  const m = meshFiner(v, v.halved());
  expect(m.glass!.quadCount).toBeGreaterThan(0);
  expect(new Set(finely(m).values()).has(M.pane)).toBe(false);
  // of the bigger block a post is, one half is the post, and the other what lies behind the pane there
  const on = finely(m);
  expect([on.get('13,0,8,3'), on.get('12,0,8,3')]).toEqual([M.white, M.leaf]);
});

test('what stands on a floor does not cut it up', () => {
  const v = new Volume(20, 20, 4).box(0, 0, 0, 20, 20, 1, M.stone);
  for (let i = 2; i < 20; i += 6) v.box(i, 9, 1, i + 1, 10, 4, M.wood);
  // the floor, its four sides and what is under it, and five faces for each of three posts
  expect(meshVolume(v).quadCount).toBe(6 + 3 * 5);
  expect(meshVolume(v, { floor: false }).quadCount).toBe(5 + 3 * 5);
});

test('a thing made ready has a coarse picture only where that saves anything', () => {
  expect(shaped(box(8)).rough).toBeNull();
  const big = shaped(box(40));
  expect(big.count).toBe(64000);
  expect(big.rough!.size).toEqual([10, 10, 10]);
  // what is made of big blocks as it is needs no coarser one
  expect(shaped(box(40), 3).rough).toBeNull();
});

test('it all comes out the same after the room it takes was given back', () => {
  const look = (): unknown => CAR.parts.map((p) => shaped(p.vol, 1, undefined, true));
  const was = look();
  empties();
  expect(look()).toEqual(was);
});
