import { describe, expect, it } from 'vitest';
import { explode, stand } from '@demodogs/sim';
import { flatBench } from '../../../src/testing';

describe('prop.glass-cafe', () => {
  it('stands in the way and is brought down by blasts', () => {
    const w = flatBench();
    const def = w.content.prop.get('prop.glass-cafe')!;
    const s = stand(w, def, w.oval!.cx, w.oval!.cy, 0, 0);
    expect(def.solid).toBe(true);
    for (let k = 0; k < 40 && !s.down; k++) explode(w, s.x + 7, s.y, 1, null);
    expect(s.down).toBe(true);
  });
});
