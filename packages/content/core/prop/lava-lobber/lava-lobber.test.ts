import { describe, expect, it } from 'vitest';
import { stand } from '@demodogs/sim';
import { loadContent } from '../../../src/index';
import { flatBench, put } from '../../../src/testing';

describe('prop.lava-lobber', () => {
  it('leaves a pool of lava where its shot lands, which burns a car standing in it', () => {
    const w = flatBench();
    const def = loadContent().prop.get('prop.lava-lobber')!;
    stand(w, def, w.oval!.cx - 80, w.oval!.cy, 0, 3);
    let at: [number, number] | null = null;
    for (let i = 0; i < 60 * 14 && !w.spills.some((s) => s.def.id === 'material.lava'); i++) {
      w.step();
      for (const e of w.takeEvents())
        if (e.t === 'cannon' && e.what === 'fire') {
          at = [e.x, e.y];
          put(w.player, e.x + 60, e.y, 0);
        }
    }
    expect(at).not.toBeNull();
    expect(w.player.hp).toBe(100);
    // drive into it and sit there: it burns
    put(w.player, at![0], at![1], 0);
    let burnt = false;
    for (let i = 0; i < 60; i++) {
      w.step();
      for (const e of w.takeEvents()) if (e.t === 'scald' && e.car === w.player.index) burnt = true;
    }
    expect(burnt).toBe(true);
  });
});
