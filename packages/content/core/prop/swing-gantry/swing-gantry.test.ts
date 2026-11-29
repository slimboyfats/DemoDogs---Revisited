import { describe, expect, it } from 'vitest';
import { ballAt, stand } from '@demodogs/sim';
import { loadContent } from '../../../src/index';
import { flatBench, put } from '../../../src/testing';

describe('prop.swing-gantry', () => {
  const def = loadContent().prop.get('prop.swing-gantry')!;
  const S = def.swing!;

  it('swings its ball from side to side across the road, low in the middle, once a period', () => {
    const w = flatBench();
    const g = stand(w, def, w.oval!.cx, w.oval!.cy, 0, 0);
    let lo = Infinity;
    let hi = -Infinity;
    let low = Infinity;
    for (let t = 0; t < S.period; t += 0.05) {
      const [x, y, z] = ballAt(w, g, t);
      lo = Math.min(lo, x - g.x);
      hi = Math.max(hi, x - g.x);
      low = Math.min(low, z);
      expect(Math.abs(y - g.y)).toBeLessThan(0.01);
    }
    expect(hi).toBeCloseTo(S.reach, 0);
    expect(lo).toBeCloseTo(-S.reach, 0);
    expect(low).toBeCloseTo(S.low + S.radius, 0);
    expect(ballAt(w, g, 1.234)[0]).toBeCloseTo(ballAt(w, g, 1.234 + S.period)[0], 5);
  });

  it('knocks a car it meets aside, hard, and hurts it', () => {
    const w = flatBench();
    const g = stand(w, def, w.oval!.cx, w.oval!.cy, 0, 0);
    const c = w.player;
    // wait under it, side on to the swing, until it comes
    put(c, g.x, g.y, Math.PI / 2);
    let hit = false;
    for (let i = 0; i < 60 * S.period && !hit; i++) {
      put(c, g.x, g.y, Math.PI / 2);
      w.step();
      hit = w.takeEvents().some((e) => e.t === 'swing' && e.car === c.index);
    }
    expect(hit).toBe(true);
    expect(Math.abs(c.vx)).toBeGreaterThan(S.shove * 0.4);
    expect(c.hp).toBeLessThan(100);
    // and not again straight away
    const hp = c.hp;
    w.step();
    expect(w.takeEvents().some((e) => e.t === 'swing')).toBe(false);
    expect(c.hp).toBe(hp);
  });

  it('is gone over by a car high in the air', () => {
    const w = flatBench();
    const g = stand(w, def, w.oval!.cx, w.oval!.cy, 0, 0);
    const c = w.player;
    let hit = false;
    for (let i = 0; i < 60 * S.period; i++) {
      put(c, g.x, g.y, Math.PI / 2);
      c.z = 30;
      w.step();
      hit ||= w.takeEvents().some((e) => e.t === 'swing');
    }
    expect(hit).toBe(false);
  });

  it('stops when the gantry comes down', () => {
    const w = flatBench();
    const g = stand(w, def, w.oval!.cx, w.oval!.cy, 0, 0);
    g.down = true;
    const c = w.player;
    let hit = false;
    for (let i = 0; i < 60 * S.period; i++) {
      put(c, g.x, g.y, Math.PI / 2);
      w.step();
      hit ||= w.takeEvents().some((e) => e.t === 'swing');
    }
    expect(hit).toBe(false);
  });
});
