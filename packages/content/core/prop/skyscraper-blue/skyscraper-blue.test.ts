import { describe, expect, it } from 'vitest';
import { explode, stand } from '@demodogs/sim';
import { flatBench } from '../../../src/testing';

describe('prop.skyscraper-blue', () => {
  it('is 10 floors, lost from the top one at a time as blasts hit it', () => {
    const w = flatBench();
    const def = w.content.prop.get('prop.skyscraper-blue')!;
    const s = stand(w, def, w.oval!.cx, w.oval!.cy, 0, 0);
    expect(s.storeys).toBe(10);
    const seen: number[] = [];
    for (let k = 0; k < 60 && !s.down; k++) {
      explode(w, s.x + 8, s.y, 1.2, null);
      for (const e of w.takeEvents()) if (e.t === 'storey' && e.prop === s.index) seen.push(e.left);
    }
    expect(seen.length).toBeGreaterThan(2);
    expect(seen).toEqual([...seen].sort((a, b) => b - a));
  });
});
