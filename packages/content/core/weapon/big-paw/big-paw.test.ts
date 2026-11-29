import { describe, expect, it } from 'vitest';
import { NO_CONTROLS } from '@demodogs/shared';
import { armed, put } from '../../../src/testing';

describe('weapon.big-paw', () => {
  it('knocks the car in front a long way down the road and off its wheels', () => {
    const { w, me, rivals, x, y, run } = armed('weapon.big-paw', 2);
    const [t, far] = rivals;
    put(me, x - 60, y, 0);
    put(t!, x - 60 + 48, y + 2, 0);
    put(far!, x + 60, y, 0);
    const events = run(1, { ...NO_CONTROLS, fire: true });
    let maxZ = 0;
    for (let i = 0; i < 50; i++) {
      events.push(...run(1));
      maxZ = Math.max(maxZ, t!.z);
    }
    expect(events.find((e) => e.t === 'punch' && e.on >= 0)).toMatchObject({ on: t!.index });
    expect(t!.x).toBeGreaterThan(x - 12 + 70);
    expect(maxZ).toBeGreaterThan(6);
    expect(t!.hp).toBeLessThan(100);
    // out of reach: untouched, and the glove is back in
    expect(far!.hp).toBe(100);
    expect(w.gags.gloves).toHaveLength(0);
    expect(me.hp).toBe(100);
  });
});
