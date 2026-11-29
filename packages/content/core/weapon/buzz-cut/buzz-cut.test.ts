import { describe, expect, it } from 'vitest';
import { NO_CONTROLS } from '@demodogs/shared';
import { stand } from '@demodogs/sim';
import { loadContent } from '../../../src/index';
import { armed, put } from '../../../src/testing';

describe('weapon.buzz-cut', () => {
  it('cuts and spins the car it crosses and carries on', () => {
    const { w, me, rivals, x, y, run } = armed('weapon.buzz-cut');
    const t = rivals[0]!;
    put(me, x - 60, y, 0);
    put(t, x, y, Math.PI / 2);
    const events = run(1, { ...NO_CONTROLS, fire: true });
    events.push(...run(40));
    expect(t.hp).toBeLessThan(100);
    expect(events.find((e) => e.t === 'hit')).toMatchObject({ car: t.index, by: me.index });
    expect(events.some((e) => e.t === 'saw' && e.what === 'cut')).toBe(true);
    const s = w.gags.saws[0]!;
    expect(s.x).toBeGreaterThan(t.x + 10);
  });

  it('glances off a wall and comes back, and is spent after its bounces', () => {
    const { w, me, def, x, y, run } = armed('weapon.buzz-cut', 0);
    const wallDef = loadContent().prop.get('prop.concrete-wall')!;
    for (let k = -2; k <= 2; k++) stand(w, wallDef, x + 70, y + k * 14, Math.PI / 2, 0);
    put(me, x - 20, y + 3, 0);
    const events = run(1, { ...NO_CONTROLS, fire: true });
    let back = false;
    for (let i = 0; i < 60 && !back; i++) {
      events.push(...run(1));
      back = (w.gags.saws[0]?.vx ?? 0) < -100;
    }
    expect(back).toBe(true);
    expect(events.some((e) => e.t === 'saw' && e.what === 'bounce')).toBe(true);
    events.push(...run(Math.ceil(def.life! * 60) + 5));
    expect(w.gags.saws).toHaveLength(0);
    expect(events.some((e) => e.t === 'saw' && e.what === 'spent')).toBe(true);
  });
});
