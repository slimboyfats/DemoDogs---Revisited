import { describe, expect, it } from 'vitest';
import { loadContent } from '../../../src/index';
import { propTest } from '../../../src/testing';

describe('prop.fireworks', () => {
  it('stops a car that hits it', () => {
    const r = propTest('prop.fireworks', 120);
    expect(r.blocked).toBe(true);
  });
  it('sends rockets up from its tubes', () => {
    const def = loadContent().prop.get('prop.fireworks')!;
    expect(def.spout!.what).toBe('fireworks');
    expect(def.spout!.rate).toBeLessThan(1);
  });
});
