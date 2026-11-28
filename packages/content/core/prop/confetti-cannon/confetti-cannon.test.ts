import { describe, expect, it } from 'vitest';
import { loadContent } from '../../../src/index';
import { propTest } from '../../../src/testing';

describe('prop.confetti-cannon', () => {
  it('stops a car that hits it', () => {
    const r = propTest('prop.confetti-cannon', 120);
    expect(r.blocked).toBe(true);
  });
  it('fires paper, in bursts', () => {
    const def = loadContent().prop.get('prop.confetti-cannon')!;
    expect(def.spout!.what).toBe('confetti');
  });
});
