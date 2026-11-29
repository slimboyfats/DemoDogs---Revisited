import { describe, expect, it } from 'vitest';
import { stand } from '@demodogs/sim';
import { loadContent } from '../../../src/index';
import { flatBench, put } from '../../../src/testing';

describe('prop.muck-chucker', () => {
  it('leaves a puddle of mud where its ball lands, and hurts nobody', () => {
    const w = flatBench();
    const def = loadContent().prop.get('prop.muck-chucker')!;
    stand(w, def, w.oval!.cx - 80, w.oval!.cy, 0, 3);
    const before = w.spills.length;
    let at: [number, number] | null = null;
    let landed = false;
    for (let i = 0; i < 60 * 12 && !landed; i++) {
      w.step();
      for (const e of w.takeEvents()) {
        if (e.t !== 'cannon') continue;
        if (e.what === 'fire') {
          at = [e.x, e.y];
          put(w.player, e.x, e.y, 0);
        } else {
          landed = true;
          expect(e.wet).toBe(true);
        }
      }
    }
    expect(landed).toBe(true);
    expect(w.spills.length).toBe(before + 1);
    const pool = w.spills[w.spills.length - 1]!;
    expect(pool.def.id).toBe('material.mud');
    expect(Math.hypot(pool.x - at![0], pool.y - at![1])).toBeLessThan(1);
    expect(w.player.hp).toBe(100);
  });
});
