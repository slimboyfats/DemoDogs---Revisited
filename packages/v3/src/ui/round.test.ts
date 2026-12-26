import { expect, test } from 'vitest';
import { leader } from './round';

test('the crown goes to whoever has the most, and on only to one who has clearly more', () => {
  const has = [0, 0, 0, 0];
  let was = -1;
  const crowned = (...n: readonly number[]): number => {
    n.forEach((v, i) => (has[i] = v));
    return (was = leader(has.length, (k) => has[k]!, was));
  };
  expect(crowned(120, 199, 0, 10)).toBe(-1);
  expect(crowned(120, 260, 201, 10)).toBe(1);
  // about as much is no more
  expect(crowned(120, 260, 268, 10)).toBe(1);
  expect(crowned(120, 260, 290, 10)).toBe(2);
  expect(crowned(120, 294, 290, 10)).toBe(2);
  // whoever has it loses it by losing all
  expect(crowned(120, 294, 0, 900)).toBe(3);
});
