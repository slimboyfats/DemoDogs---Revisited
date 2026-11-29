import { describe, expect, it } from 'vitest';
import { propTest } from '../../../src/testing';

describe('prop.cannonball', () => {
  it('is heavy: a car that runs into it shoves it off and is not much hurt', () => {
    const r = propTest('prop.cannonball', 150);
    expect(r.prop.alive).toBe(true);
    expect(r.prop.x).toBeGreaterThan(r.start + 2);
    expect(r.world.player.hp).toBeGreaterThan(80);
  });
});
