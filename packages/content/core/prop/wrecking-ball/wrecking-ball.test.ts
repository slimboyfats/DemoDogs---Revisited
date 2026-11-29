import { describe, expect, it } from 'vitest';
import { propTest } from '../../../src/testing';

describe('prop.wrecking-ball', () => {
  it('is too heavy for a car to bowl far', () => {
    const r = propTest('prop.wrecking-ball', 170);
    expect(r.prop.alive).toBe(true);
    expect(r.prop.x - r.start).toBeLessThan(120);
  });
});
