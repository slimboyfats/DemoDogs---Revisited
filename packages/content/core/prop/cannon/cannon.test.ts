import { describe, expect, it } from 'vitest';
import type { SimEvent } from '@demodogs/shared';
import { batter, gunAim, stand } from '@demodogs/sim';
import { loadContent } from '../../../src/index';
import { flatBench, makeWorld, put } from '../../../src/testing';

type Fired = Extract<SimEvent, { t: 'cannon'; what: 'fire' }>;

describe('prop.cannon', () => {
  const C = loadContent();
  const def = C.prop.get('prop.cannon')!;
  const setup = () => {
    const w = flatBench();
    const x = w.oval!.cx;
    const y = w.oval!.cy;
    const gun = stand(w, def, x - 80, y, 0, 3);
    return { w, x, y, gun };
  };
  /** Step until the gun fires; the event. */
  const untilFire = (w: ReturnType<typeof flatBench>): Fired => {
    for (let i = 0; i < 60 * 8; i++) {
      w.step();
      for (const e of w.takeEvents()) if (e.t === 'cannon' && e.what === 'fire') return e;
    }
    throw new Error('it never fired');
  };

  it('fires on a beat, the way it is turned, and says where the ball will land', () => {
    const { w, gun } = setup();
    const e = untilFire(w);
    expect(e.in).toBeCloseTo(def.cannon!.flight);
    expect(e.x - gun.x).toBeGreaterThanOrEqual(def.cannon!.throw[0] - 1);
    expect(e.x - gun.x).toBeLessThanOrEqual(def.cannon!.throw[1] + 1);
    expect(Math.abs(e.y - gun.y)).toBeLessThan(1);
    expect(w.shots).toHaveLength(1);
    const t0 = w.time;
    untilFire(w);
    expect(w.time - t0).toBeCloseTo(def.cannon!.period, 1);
  });

  it('throws and hurts a car standing where the ball comes down, and no other', () => {
    const { w, x, y } = setup();
    const e = untilFire(w);
    const far = w.cars.find((c) => !c.isPlayer)!;
    put(w.player, e.x + 4, e.y, 0);
    put(far, x, y + 90, 0);
    let maxZ = 0;
    let caught = -1;
    for (let i = 0; i < 60 * 2; i++) {
      w.step();
      maxZ = Math.max(maxZ, w.player.z);
      for (const ev of w.takeEvents())
        if (ev.t === 'cannon' && ev.what === 'land') caught = ev.caught;
    }
    expect(caught).toBe(1);
    expect(maxZ).toBeGreaterThan(8);
    expect(w.player.hp).toBeLessThan(100);
    expect(w.player.hp).toBeGreaterThan(80);
    expect(far.hp).toBe(100);
  });

  it('lands each ball somewhere else, the same on every screen', () => {
    const a = setup();
    const b = setup();
    const xs = new Set<number>();
    for (let n = 0; n < 12; n++) {
      const p = gunAim(a.w, a.gun, n);
      expect(gunAim(b.w, b.gun, n)).toEqual(p);
      xs.add(Math.round(p[0]));
    }
    expect(xs.size).toBeGreaterThan(6);
  });

  it('aims across the road when it stands beside one', () => {
    const w = makeWorld({ rivals: 0 });
    const T = w.track!;
    const i = Math.floor(T.n * 0.3);
    const a = T.a[i]!;
    const off = w.road * 0.75;
    // on the left of the road, turned to face it
    const gun = stand(
      w,
      def,
      T.x[i]! - Math.sin(a) * off,
      T.y[i]! + Math.cos(a) * off,
      a - Math.PI / 2,
      0,
    );
    for (let n = 0; n < 20; n++) {
      const [x, y] = gunAim(w, gun, n);
      expect(w.grid!.at(x, y)).toBeLessThan(w.road / 2);
    }
  });

  it('fires no more once it is brought down', () => {
    const { w, gun } = setup();
    batter(w, gun, 1000, 'blast', gun.x, gun.y);
    expect(gun.down).toBe(true);
    let fired = 0;
    for (let i = 0; i < 60 * 10; i++) {
      w.step();
      for (const e of w.takeEvents()) if (e.t === 'cannon' && e.what === 'fire') fired++;
    }
    expect(fired).toBe(0);
  });
});
