import { describe, expect, it } from 'vitest';
import { padTest } from '../../../src/testing';

describe('prop.big-shot', () => {
  it('fires a car that drives in at the back high and far down the road', () => {
    const plain = padTest(null, 150);
    const r = padTest('prop.big-shot', 150);
    expect(r.events).toContain('pad');
    expect(r.maxZ).toBeGreaterThan(25);
    expect(r.car.x).toBeGreaterThan(plain.car.x + 120);
    // and it comes down on its wheels, still pointing down the road
    expect(r.car.z).toBeLessThan(1);
    expect(Math.abs(r.car.h)).toBeLessThan(0.2);
  });
  it('fires a slow car as far as a fast one', () => {
    const slow = padTest('prop.big-shot', 70);
    const fast = padTest('prop.big-shot', 170);
    expect(slow.maxZ).toBeGreaterThan(25);
    expect(Math.abs(fast.maxZ - slow.maxZ)).toBeLessThan(3);
  });
  it('does nothing to a car that comes at its mouth', () => {
    const r = padTest('prop.big-shot', 150, Math.PI);
    expect(r.maxZ).toBeLessThan(2);
  });
});
