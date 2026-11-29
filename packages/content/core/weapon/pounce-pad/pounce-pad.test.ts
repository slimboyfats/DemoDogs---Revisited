import { describe, expect, it } from 'vitest';
import { NO_CONTROLS } from '@demodogs/shared';
import { armed, put } from '../../../src/testing';

describe('weapon.pounce-pad', () => {
  it('is left behind the car and throws the next car over it high into the air', () => {
    const { w, me, rivals, def, x, y, run } = armed('weapon.pounce-pad');
    const t = rivals[0]!;
    put(me, x, y, 0, 80);
    const events = run(1, { ...NO_CONTROLS, fire: true, throttle: 1 });
    const trap = w.gags.traps[0]!;
    expect(trap.x).toBeLessThan(me.x - 10);
    // the car that left it drives off unharmed
    events.push(...run(30, { ...NO_CONTROLS, throttle: 1 }));
    expect(me.z).toBeLessThan(1);
    put(t, trap.x - 40, trap.y, 0, 120);
    let maxZ = 0;
    for (let i = 0; i < 70; i++) {
      events.push(...run(1));
      maxZ = Math.max(maxZ, t.z);
    }
    expect(events.find((e) => e.t === 'spring' && e.what === 'sprung')).toMatchObject({
      car: t.index,
    });
    expect(maxZ).toBeGreaterThan(40);
    expect(w.gags.traps).toHaveLength(0);
    expect(def.ammo - me.ammo).toBe(1);
  });

  it('goes away by itself after a while', () => {
    const { w, me, def, x, y, run } = armed('weapon.pounce-pad', 0);
    put(me, x, y, 0, 100);
    run(1, { ...NO_CONTROLS, fire: true, throttle: 1 });
    put(me, x + 150, y, 0);
    const events = run(Math.ceil(def.life! * 60) + 2);
    expect(w.gags.traps).toHaveLength(0);
    expect(events.some((e) => e.t === 'spring' && e.what === 'gone')).toBe(true);
  });
});
