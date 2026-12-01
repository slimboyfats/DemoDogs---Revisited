import { describe, expect, it } from 'vitest';
import type { Car } from '@demodogs/sim';
import { glintSweep } from './stacks';

const car = (): Car =>
  ({ z: 0, boosting: false, finished: false, wrecked: false }) as unknown as Car;

describe('glintSweep', () => {
  it('runs once across a car that starts a boost, then stops', () => {
    const c = car();
    expect(glintSweep(c, 1)).toBe(0);
    c.boosting = true;
    expect(glintSweep(c, 1.1)).toBe(1);
    const mid = glintSweep(c, 1.1 + 0.275);
    expect(mid).toBeGreaterThan(20);
    expect(mid).toBeLessThan(45);
    expect(glintSweep(c, 2)).toBe(0);
  });

  it('runs when a car comes down from a jump and when it finishes', () => {
    const c = car();
    glintSweep(c, 0);
    c.z = 8;
    expect(glintSweep(c, 0.2)).toBe(0);
    c.z = 2;
    expect(glintSweep(c, 0.3)).toBe(0);
    c.z = 0;
    expect(glintSweep(c, 0.4)).toBe(1);
    c.finished = true;
    expect(glintSweep(c, 3)).toBe(1);
  });

  it('never runs on a wreck', () => {
    const c = car();
    glintSweep(c, 0);
    c.boosting = true;
    (c as { wrecked: boolean }).wrecked = true;
    expect(glintSweep(c, 0.1)).toBe(0);
  });
});
