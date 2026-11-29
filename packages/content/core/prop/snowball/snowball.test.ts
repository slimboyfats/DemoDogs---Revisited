import { describe, expect, it } from 'vitest';
import { propTest } from '../../../src/testing';

describe('prop.snowball', () => {
  it('bursts when a car runs into it at speed, and costs the car nothing much', () => {
    const r = propTest('prop.snowball', 170);
    expect(r.prop.alive).toBe(false);
    expect(r.world.player.hp).toBeGreaterThan(95);
  });
});
