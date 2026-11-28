import { describe, expect, it } from 'vitest';
import { propTest } from '../../../src/testing';

describe('prop.tent', () => {
  it('stops a car that hits it', () => {
    const r = propTest('prop.tent', 120);
    expect(r.blocked).toBe(true);
  });
});
