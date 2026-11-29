import { describe, expect, it } from 'vitest';
import { propTest } from '../../../src/testing';

describe('prop.muck-ball', () => {
  it('bursts when a car runs into it at speed, and costs the car nothing much', () => {
    const r = propTest('prop.muck-ball', 170);
    expect(r.prop.alive).toBe(false);
    expect(r.world.player.hp).toBeGreaterThan(95);
  });
});
