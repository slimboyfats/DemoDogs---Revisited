import { expect, test } from 'vitest';
import { Trail } from './trail';

test('what hangs on it goes the same way after it', () => {
  const t = new Trail(5, 200);
  t.starts([0, 0, -10], 0);
  // it lies straight out behind to begin with
  expect(t.back(60)[0]).toBeCloseTo(-60);
  // on, and then round a corner
  for (let x = 0; x <= 100; x += 3) t.goes([x, 0, -10]);
  for (let y = 0; y <= 50; y += 3) t.goes([99, y, -10]);
  const [x, y] = t.back(20);
  expect(x).toBeCloseTo(99, 0);
  expect(y).toBeCloseTo(28, 0);
  const [u, v] = t.back(100);
  expect(Math.abs(u - 47)).toBeLessThan(4);
  expect(v).toBeCloseTo(0);
  // so far behind it, whichever way that goes
  expect(Math.hypot(t.back(20)[0] - x, t.back(24)[1] - y)).toBeCloseTo(4, 0);
});

test('it knows no more than so much of its way', () => {
  const t = new Trail(5, 50);
  t.starts([0, 0, 0], 0);
  for (let x = 0; x <= 1000; x += 7) t.goes([x, 0, 0]);
  expect(t.back(40)[0]).toBeGreaterThan(940);
  expect(t.back(500)[0]).toBeGreaterThan(900);
});
