import { describe, expect, it } from 'vitest';
import { NO_CONTROLS } from '@demodogs/shared';
import { armed, put } from '../../../src/testing';

describe('weapon.squeaker', () => {
  it('follows the car ahead and comes down on it: squashed to a stop, engine stalled', () => {
    const { w, me, rivals, def, x, y, run } = armed('weapon.squeaker', 2);
    const [t, far] = rivals;
    put(me, x - 60, y, 0);
    put(t!, x - 60 + 70, y, 0, 150);
    put(far!, x + 200, y + 100, 0);
    const events = run(1, { ...NO_CONTROLS, fire: true });
    expect(events.find((e) => e.t === 'hammer' && e.what === 'up')).toMatchObject({
      on: t!.index,
    });
    // it keeps going until the hammer comes down
    events.push(...run(Math.ceil(def.fuse! * 60) - 3));
    expect(t!.vx).toBeGreaterThan(100);
    events.push(...run(4));
    expect(events.some((e) => e.t === 'hammer' && e.what === 'bonk')).toBe(true);
    expect(Math.hypot(t!.vx, t!.vy)).toBeLessThan(30);
    expect(t!.stall ?? 0).toBeGreaterThan(0.5);
    expect(t!.hp).toBeLessThan(100);
    expect(far!.hp).toBe(100);
    expect(me.hp).toBe(100);
    expect(w.gags.hammers).toHaveLength(0);
  });

  it('comes down on the road ahead when there is nobody to hit', () => {
    const { me, x, y, run } = armed('weapon.squeaker', 0);
    put(me, x, y, 0);
    const events = run(60, { ...NO_CONTROLS, fire: true });
    const bonk = events.find((e) => e.t === 'hammer' && e.what === 'bonk');
    expect(bonk).toBeDefined();
    expect(bonk?.t === 'hammer' && bonk.x).toBeGreaterThan(x + 30);
  });
});
