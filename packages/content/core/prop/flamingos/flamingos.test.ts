import { describe, expect, it } from 'vitest';
import { critterTest } from '../../../src/testing';

describe('prop.flamingos', () => {
  it('takes off when a car comes', () => {
    const r = critterTest('prop.flamingos', 150, 0, false, 60 * 12);
    expect(r.events.filter((e) => e === 'up').length).toBeGreaterThan(0);
    expect(r.maxZ).toBeGreaterThan(15);
    expect(r.flung).toBe(0);
  });
});
