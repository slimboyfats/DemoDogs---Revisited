import { describe, expect, it } from 'vitest';
import { propTest } from '../../../src/testing';

describe('prop.kite', () => {
  it('flies: a car drives under it and meets nothing', () => {
    const r = propTest('prop.kite', 120);
    expect(r.blocked).toBe(false);
    expect(r.piece!.lift).toBeGreaterThan(20);
  });
});
