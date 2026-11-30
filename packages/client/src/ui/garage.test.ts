import { describe, expect, it } from 'vitest';
import { buildSteps, placed } from './garage';

describe('the robot on the menu stand', () => {
  const steps = buildSteps(4, 9);

  it('puts on the wheels, the body from the floor up, the bumpers, and the roof last', () => {
    expect(steps.map((s) => s.kind)).toEqual([
      ...Array(4).fill('wheel'),
      ...Array(9).fill('band'),
      'bumper',
      'bumper',
      'top',
    ]);
    const bands = steps.filter((s) => s.kind === 'band');
    for (let i = 1; i < bands.length; i++)
      expect(bands[i]!.from).toBeGreaterThan(bands[i - 1]!.from);
  });

  it('has nothing up at the start, everything in place at the end, one after another between', () => {
    expect(steps.every((s) => placed(s, 0) === 0)).toBe(true);
    expect(steps.every((s) => placed(s, 1) === 1)).toBe(true);
    // half way, the first pieces are on and the last are not yet picked up
    expect(placed(steps[0]!, 0.5)).toBe(1);
    expect(placed(steps[steps.length - 1]!, 0.5)).toBe(0);
  });
});
