import { describe, expect, it } from 'vitest';
import look from './look';

describe('prop.windsock', () => {
  it('streams with the wind', () => {
    const L = look.look;
    if (L.kind !== 'prop' || !L.rig) throw new Error('no rig');
    expect(L.rig.bones[0]!.move?.kind).toBe('wind');
  });
});
