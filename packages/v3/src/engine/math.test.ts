import { expect, test } from 'vitest';
import { apply, chain, rotation, translation, type Vec3 } from './math';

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
