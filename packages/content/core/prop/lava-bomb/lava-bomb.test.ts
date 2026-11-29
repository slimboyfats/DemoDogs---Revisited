import { describe, expect, it } from 'vitest';
import { propTest } from '../../../src/testing';

describe('prop.lava-bomb', () => {
  it('bursts when a car runs into it at speed', () => {
    const r = propTest('prop.lava-bomb', 170);
    expect(r.prop.alive).toBe(false);
  });
});
