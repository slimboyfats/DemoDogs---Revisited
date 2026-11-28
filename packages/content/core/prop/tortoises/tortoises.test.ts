import { describe, expect, it } from 'vitest';
import { critterTest, trekBench } from '../../../src/testing';

describe('prop.tortoises', () => {
  it('is bowled over by a car, for points', () => {
    const r = critterTest('prop.tortoises', 150, 0, true);
    expect(r.flung).toBeGreaterThan(0);
    expect(r.car.score).toBeGreaterThan(0);
  });
  it('crosses in a file', () => {
    const w = trekBench({
      prop: 'prop.tortoises',
      count: 4,
      gap: 7,
      points: [
        [-120, 0],
        [120, 0],
      ],
      speed: 14,
      every: 40,
      back: true,
    });
    const k = w.critters[0]!;
    const x0 = k.x;
    for (let i = 0; i < 300; i++) w.step();
    expect(k.x - x0).toBeGreaterThan(40);
    expect(w.critters).toHaveLength(4);
  });
});
