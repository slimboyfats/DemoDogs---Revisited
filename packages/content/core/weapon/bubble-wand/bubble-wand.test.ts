import { describe, expect, it } from 'vitest';
import { NO_CONTROLS } from '@demodogs/shared';
import { BUBBLE_HIGH } from '@demodogs/sim';
import { armed, put } from '../../../src/testing';

describe('weapon.bubble-wand', () => {
  it('blows a bubble that lifts the car ahead off the road, slows it, then drops it', () => {
    const { w, me, rivals, def, x, y, run } = armed('weapon.bubble-wand');
    const t = rivals[0]!;
    put(me, x - 80, y, 0);
    put(t, x - 20, y, 0, 70);
    const events = run(1, { ...NO_CONTROLS, fire: true });
    let caught = -1;
    for (let i = 0; i < 60 * 2 && caught < 0; i++) {
      events.push(...run(1));
      if (events.some((e) => e.t === 'bubble' && e.what === 'catch')) caught = i;
    }
    expect(caught).toBeGreaterThan(-1);
    expect(events.find((e) => e.t === 'bubble' && e.what === 'catch')).toMatchObject({
      car: t.index,
    });
    // held up there, losing its way
    events.push(...run(50));
    expect(t.z).toBeGreaterThan(BUBBLE_HIGH * 0.6);
    expect(Math.hypot(t.vx, t.vy)).toBeLessThan(60);
    // it pops, and down it comes
    events.push(...run(Math.ceil(def.stall! * 60) + 60));
    expect(events.some((e) => e.t === 'bubble' && e.what === 'pop' && e.car === t.index)).toBe(
      true,
    );
    expect(t.z).toBeLessThan(1);
    expect(w.gags.bubbles).toHaveLength(0);
    expect(t.hp).toBeLessThan(100);
    expect(me.hp).toBe(100);
  });

  it('pops by itself if it meets nobody', () => {
    const { w, me, def, x, y, run } = armed('weapon.bubble-wand', 0);
    put(me, x, y, 0);
    run(1, { ...NO_CONTROLS, fire: true });
    const events = run(Math.ceil(def.life! * 60) + 2);
    expect(w.gags.bubbles).toHaveLength(0);
    expect(events.some((e) => e.t === 'bubble' && e.what === 'pop' && e.car === -1)).toBe(true);
  });
});
