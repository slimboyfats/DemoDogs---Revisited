import { describe, expect, it } from 'vitest';
import look from './look';

describe('prop.tube-man', () => {
  it('is a dancer on a blower, who leaps when a car goes by', () => {
    const L = look.look;
    if (L.kind !== 'prop' || !L.rig) throw new Error('no rig');
    expect(L.rig.bones).toHaveLength(1);
    expect(L.rig.bones[0]!.move?.kind).toBe('cheer');
    expect(L.rig.bones[0]!.part.layers).toBeGreaterThan(30);
  });
});
