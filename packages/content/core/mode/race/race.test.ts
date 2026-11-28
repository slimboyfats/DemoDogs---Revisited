import { describe, expect, it } from 'vitest';
import { bench, flatBench, makeWorld, put, runUntil, startRace } from '../../../src/testing';

describe('mode.race', () => {
  it('tows a wrecked car back to the road after a short wait, repaired', () => {
    const w = startRace(makeWorld({ rivals: 1 }));
    w.player.hp = 1;
    w.step();
    const c = w.player;
    c.hp = 0;
    c.wrecked = true;
    c.wreckT = 0;
    runUntil(w, (w) => !w.player.wrecked, 60 * 5);
    expect(c.wrecked).toBe(false);
    expect(c.hp).toBe(100);
    expect(w.offroad(c.x, c.y)).toBe(false);
  });

  it('counts laps across the line, and not backwards', () => {
    const w = startRace(makeWorld({ rivals: 0 }));
    const c = w.player;
    const T = w.track!;
    const lap0 = c.lap;
    for (let i = T.n - 30; i < T.n + 30; i += 4) {
      c.x = T.x[i % T.n]!;
      c.y = T.y[i % T.n]!;
      w.step();
    }
    expect(c.lap).toBe(lap0 + 1);
    for (let i = T.n + 30; i > T.n - 30; i -= 4) {
      c.x = T.x[i % T.n]!;
      c.y = T.y[i % T.n]!;
      w.step();
    }
    expect(c.lap).toBe(lap0);
  });

  it("tows every car a little in a rival's wake on a straight, and not in a bend or a derby", () => {
    const GO = { steer: 0, throttle: 1, brake: false, boost: false, fire: false };
    const chase = (w: ReturnType<typeof bench>, ahead: boolean, steer = 0) => {
      const c = w.player;
      const o = w.cars.find((k) => k !== c)!;
      o.ai = null;
      const [x, y] = [c.x, c.y];
      const h = c.h;
      let drafted = false;
      for (let i = 0; i < 180; i++) {
        put(c, x, y, h, c.vf || 150);
        const d = ahead ? 50 : 0;
        const s = ahead ? 0 : 60;
        put(
          o,
          x + Math.cos(h) * d - Math.sin(h) * s,
          y + Math.sin(h) * d + Math.cos(h) * s,
          h,
          150,
        );
        o.vf = 150;
        w.step({ ...GO, steer });
        drafted ||= c.draft;
      }
      return { v: c.vf, drafted };
    };
    const tucked = chase(bench({ rivals: 1 }), true);
    const abeam = chase(bench({ rivals: 1 }), false);
    expect(tucked.drafted).toBe(true);
    expect(abeam.drafted).toBe(false);
    expect(tucked.v).toBeGreaterThan(abeam.v * 1.03);
    expect(tucked.v).toBeLessThan(abeam.v * 1.07);
    expect(chase(bench({ rivals: 1, tuning: { slipstream: 0 } }), true).drafted).toBe(false);
    expect(chase(flatBench(), true).drafted).toBe(false);
  });

  it('fills the boost tank by itself, as fast as the tuning says', () => {
    const w = bench();
    const c = w.player;
    c.nitro = 0;
    for (let i = 0; i < 600; i++)
      w.step({ steer: 0, throttle: 0, brake: true, boost: false, fire: false });
    expect(c.nitro).toBeGreaterThan(0.3);
    expect(c.nitro).toBeLessThan(0.4);
  });
});
