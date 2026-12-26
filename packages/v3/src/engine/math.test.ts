import { expect, test } from 'vitest';
import {
  apply,
  chain,
  hung,
  identity,
  inverse,
  lookAt,
  moved,
  mul,
  narrows,
  perspective,
  placed,
  rotation,
  scaling,
  sides,
  sized,
  translation,
  within,
  type Mat4,
  type Vec3,
} from './math';

const near = (a: Vec3, b: Vec3): void => {
  for (let i = 0; i < 3; i++) expect(a[i]).toBeCloseTo(b[i]!, 5);
};

test('a quarter turn about z takes forward to left', () => {
  near(apply(rotation(2, Math.PI / 2), [1, 0, 0]), [0, 1, 0]);
});

test('a chain is done from its last to its first', () => {
  near(apply(chain(translation(5, 0, 0), rotation(2, Math.PI / 2)), [1, 0, 0]), [5, 1, 0]);
  near(apply(chain(rotation(2, Math.PI / 2), translation(5, 0, 0)), [1, 0, 0]), [0, 6, 0]);
});

const about = (x: number, y: number, z: number): Mat4 =>
  chain(translation(7, -3, 2), rotation(2, x), rotation(1, y), rotation(0, z));
const alike = (a: Mat4, b: Mat4): void => {
  a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 4));
};

test('what hangs on another is where the long way round puts it', () => {
  const m = about(0.4, -0.9, 1.7);
  alike(
    hung(m, 3, 4, 5, 0.3, -0.7, 2.1, identity()),
    chain(m, translation(3, 4, 5), rotation(2, 2.1), rotation(1, -0.7), rotation(0, 0.3)),
  );
  alike(moved(m, 1, -2, 6, identity()), mul(m, translation(1, -2, 6)));
  // in place as well
  const n = about(0.4, -0.9, 1.7);
  alike(moved(n, 1, -2, 6, n), mul(m, translation(1, -2, 6)));
  alike(sized(m, 3, identity()), mul(m, scaling(3)));
  alike(sized(m, 3, m), mul(about(0.4, -0.9, 1.7), scaling(3)));
  // and what only stands there, whatever was in the list before
  alike(
    placed(7, -3, 2, 0.8, 1.5, 4, 5, 6, m),
    chain(translation(7, -3, 2), rotation(2, 0.8), scaling(1.5), translation(-4, -5, -6)),
  );
});

test('a place in the world is found again in a thing, however big its blocks are', () => {
  for (const size of [1, 3]) {
    const m = mul(about(2.2, 0.5, -0.4), scaling(size));
    const p = apply(m, [4.5, 1.25, 9]);
    const q = within(m, ...p, new Float64Array(3), size);
    near([q[0]!, q[1]!, q[2]!], [4.5, 1.25, 9]);
  }
});

test('a matrix the other way round undoes what it does', () => {
  const eye = mul(
    perspective(0.8, 2.6, 10, 16000),
    lookAt([40, -90, 65], [60, 200, 20], [0, 0, 1]),
  );
  for (const m of [eye, about(0.4, -0.9, 1.7), chain(rotation(0, Math.PI / 2), scaling(3))]) {
    const back = inverse(m);
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++) {
        let sum = 0;
        for (let k = 0; k < 4; k++) sum += m[k * 4 + r]! * back[c * 4 + k]!;
        expect(sum).toBeCloseTo(c === r ? 1 : 0, 9);
      }
  }
});

test('a row of places is seen from where to where each of them is by itself', () => {
  const room = 45;
  const eyes: [Vec3, Vec3][] = [
    [
      [0, -300, 130],
      [0, 200, 0],
    ], // due north
    [
      [0, 300, 130],
      [0, -200, 0],
    ],
    [
      [-300, 20, 130],
      [200, 20, 0],
    ], // due east
    [
      [40, -90, 65],
      [310, 200, 20],
    ],
    [
      [40, -90, 400],
      [40, -89, 0],
    ], // nearly straight down
  ];
  let some = 0;
  for (const [eye, at] of eyes) {
    const planes = sides(mul(perspective(0.8, 2.6, 10, 16000), lookAt(eye, at, [0, 0, 1])));
    for (let y = -1000; y <= 1000; y += 125) {
      const out = new Float64Array([-1000, 1000]);
      narrows(planes, y, room, out);
      for (let x = -995; x < 1000; x += 10) {
        let seen = true;
        for (let p = 0; p < 20; p += 4)
          if (planes[p]! * x + planes[p + 1]! * y + planes[p + 3]! < -room) seen = false;
        if (seen) some++;
        expect(x >= out[0]! && x <= out[1]!, `${x} of the row ${y}`).toBe(seen);
      }
    }
  }
  expect(some).toBeGreaterThan(500);
});
