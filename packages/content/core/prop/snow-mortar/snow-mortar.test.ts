import { describe, expect, it } from 'vitest';
import { stand } from '@demodogs/sim';
import { loadContent } from '../../../src/index';
import { flatBench, put } from '../../../src/testing';

describe('prop.snow-mortar', () => {
  it('leaves a sheet of ice where its snowball lands, and hurts nobody', () => {
    const w = flatBench();
    const def = loadContent().prop.get('prop.snow-mortar')!;
    stand(w, def, w.oval!.cx - 80, w.oval!.cy, 0, 3);
    const before = w.spills.length;
    let landed = false;
    for (let i = 0; i < 60 * 12 && !landed; i++) {
      w.step();
      for (const e of w.takeEvents()) {
        if (e.t !== 'cannon') continue;
        if (e.what === 'fire') put(w.player, e.x, e.y, 0);
        else landed = e.wet;
      }
    }
    expect(landed).toBe(true);
    expect(w.spills.length).toBe(before + 1);
    expect(w.spills[w.spills.length - 1]!.def.id).toBe('material.ice');
    expect(w.player.hp).toBe(100);
  });
});
