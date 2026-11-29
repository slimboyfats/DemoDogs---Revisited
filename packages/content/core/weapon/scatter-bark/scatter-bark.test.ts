import { describe, expect, it } from 'vitest';
import { NO_CONTROLS } from '@demodogs/shared';
import { armed, put } from '../../../src/testing';

describe('weapon.scatter-bark', () => {
  it('hits every car in its fan, the near one much harder, and none outside it', () => {
    const { me, rivals, x, y, run } = armed('weapon.scatter-bark', 3);
    const [near, far, wide] = rivals;
    put(me, x, y, 0);
    put(near!, x + 40, y + 6, 0);
    put(far!, x + 100, y - 20, 0);
    put(wide!, x + 30, y + 60, 0);
    const events = run(1, { ...NO_CONTROLS, fire: true });
    expect(events.find((e) => e.t === 'scatter')).toMatchObject({ car: me.index });
    expect(near!.hp).toBeLessThan(90);
    expect(far!.hp).toBeLessThan(100);
    expect(far!.hp).toBeGreaterThan(near!.hp + 6);
    expect(wide!.hp).toBe(100);
    // the near one is thrown away from the gun
    expect(near!.vx).toBeGreaterThan(80);
    expect(me.ammo).toBe(2);
  });
});
