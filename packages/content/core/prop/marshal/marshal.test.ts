import { describe, expect, it } from 'vitest';
import { propTest } from '../../../src/testing';
import look from './look';

describe('prop.marshal', () => {
  it('stands on a box that stops a car', () => {
    expect(propTest('prop.marshal', 120).blocked).toBe(true);
  });
  it('waves a flag to and fro', () => {
    const L = look.look;
    if (L.kind !== 'prop' || !L.rig) throw new Error('no rig');
    expect(L.rig.bones[0]!.move?.kind).toBe('sweep');
  });
});
