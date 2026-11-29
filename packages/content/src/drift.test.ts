import { DRIFT, type Controls } from '@demodogs/shared';
import { describe, expect, it } from 'vitest';
import { flatBench, makeWorld, put, startRace } from './testing';

/**
 * Drifting: the brake held with the power on, into a bend. It turns the car tighter than plain
 * steering does at speed, keeps its speed, and held long enough pays a burst when it is let go.
 */
describe('drifting', () => {
  const ctl = (c: Partial<Controls>): Controls => ({
    steer: 0,
    throttle: 1,
    brake: false,
    boost: false,
    fire: false,
    ...c,
  });
  /** A car in the middle of open ground, at speed. */
  const fast = (v = 150) => {
    const w = flatBench();
    const c = w.player;
    put(c, w.oval!.cx - 150, w.oval!.cy - 100, 0, v);
    w.takeEvents();
    return { w, c };
  };
  const run = (w: ReturnType<typeof flatBench>, n: number, k: Controls) => {
    const seen = [];
    for (let i = 0; i < n; i++) {
      w.step(k);
      for (const e of w.takeEvents()) if (e.t === 'drift') seen.push(e);
    }
    return seen;
  };

  it('held to its first stage and let go, a drift pays a burst of speed', () => {
    const { w, c } = fast();
    const held = run(w, 40, ctl({ steer: 1, brake: true }));
    expect(c.drift).toBe(1);
    expect(c.charge).toBeGreaterThanOrEqual(DRIFT.stage[0]);
    expect(held).toEqual([{ t: 'drift', car: c.index, stage: 1, go: false }]);
    // (it has not been slowed as the brake alone would slow it)
    expect(Math.hypot(c.vx, c.vy)).toBeGreaterThan(125);
    const let_ = run(w, 1, ctl({ steer: 0 }));
    expect(let_).toEqual([{ t: 'drift', car: c.index, stage: 1, go: true }]);
    expect(c.drift).toBe(0);
    expect(c.surge).toBeGreaterThan(0.5);
    expect(c.surgeK).toBeCloseTo(DRIFT.burst[0]);
    // and the burst is speed it would not have had
    run(w, 40, ctl({}));
    const { w: w2, c: plain } = fast();
    run(w2, 40, ctl({ steer: 1 }));
    run(w2, 41, ctl({}));
    expect(c.vf).toBeGreaterThan(plain.vf + 8);
  });

  it('held longer it pays the big one', () => {
    const { w, c } = fast();
    run(w, 130, ctl({ steer: 1, brake: true }));
    expect(c.charge).toBeCloseTo(DRIFT.stage[1]);
    expect(run(w, 1, ctl({})).at(-1)).toEqual({ t: 'drift', car: c.index, stage: 2, go: true });
    expect(c.surgeK).toBeCloseTo(DRIFT.burst[1]);
  });

  it('let go too soon, or knocked out of it, a drift pays nothing', () => {
    const { w, c } = fast();
    run(w, 15, ctl({ steer: -1, brake: true }));
    expect(c.drift).toBe(-1);
    expect(run(w, 1, ctl({}))).toEqual([]);
    expect(c.surge).toBe(0);
    // off the power with the brake on it is braking, not drifting
    const { w: w3, c: b } = fast();
    run(w3, 30, ctl({ steer: 1, brake: true, throttle: 0 }));
    expect(b.drift).toBe(0);
    expect(b.vf).toBeLessThan(60);
  });

  it('a drift takes a bend as tight as the wheels alone do, and comes out of it faster', () => {
    const round = (brake: boolean) => {
      const { w, c } = fast(150);
      let turned = 0;
      let was = 0;
      let n = 0;
      // (the way it is going, not the way it points) half a turn
      for (; n < 300 && turned < Math.PI; n++) {
        w.step(ctl({ steer: 1, brake }));
        const a = Math.atan2(c.vy, c.vx);
        turned += Math.atan2(Math.sin(a - was), Math.cos(a - was));
        was = a;
      }
      return { ticks: n, speed: Math.hypot(c.vx, c.vy) };
    };
    const slide = round(true);
    const plain = round(false);
    expect(slide.ticks).toBeLessThan(plain.ticks * 1.15);
    expect(slide.speed).toBeGreaterThan(plain.speed * 1.2);
  });

  it('plain steering turns a car at full speed as sharply as it ever did', () => {
    // a quarter turn with the wheels hard over, flat out: done in under 0.75 s, inside 80 px
    const { w, c } = fast(153);
    const x0 = c.x;
    let n = 0;
    for (; n < 120 && Math.atan2(c.vy, c.vx) < Math.PI / 2; n++) w.step(ctl({ steer: 1 }));
    expect(n).toBeLessThan(45);
    expect(c.x - x0).toBeLessThan(80);
    // and a boosted car, faster than its tyres can turn, runs wider than that
    const { w: w2, c: b } = fast(215);
    b.nitro = 1;
    const bx = b.x;
    for (let i = 0; i < 120 && Math.atan2(b.vy, b.vx) < Math.PI / 2; i++)
      w2.step(ctl({ steer: 1, boost: true }));
    expect(b.x - bx).toBeGreaterThan((c.x - x0) * 1.3);
  });

  it('a slide comes round to where the driver points and no further, and is straight at once', () => {
    // the stick of a phone: the wheel is turned by how far the nose is off where the stick points
    const aim = Math.PI / 2;
    const stick = (h: number, brake: boolean) =>
      ctl({ steer: Math.max(-1, Math.min(1, (aim - h) * 2.4)), brake });
    const { w, c } = fast();
    let past = 0;
    for (let i = 0; i < 80; i++) {
      w.step(stick(c.h, true));
      past = Math.max(past, c.h - aim);
    }
    expect(c.drift).toBe(1);
    expect(c.charge).toBeGreaterThanOrEqual(DRIFT.stage[0]);
    // let go: the burst, and within half a second the car goes dead straight the way it points
    w.step(stick(c.h, false));
    expect(c.surge).toBeGreaterThan(0);
    for (let i = 0; i < 30; i++) {
      w.step(stick(c.h, false));
      past = Math.max(past, c.h - aim);
    }
    expect(past).toBeLessThan(0.05);
    expect(Math.abs(c.h - aim)).toBeLessThan(0.03);
    expect(Math.abs(Math.atan2(c.vy, c.vx) - aim)).toBeLessThan(0.03);
    // and with the wheel straight a held slide does not turn at all
    const { w: w2, c: b } = fast();
    run(w2, 12, ctl({ steer: 1, brake: true }));
    const h = b.h;
    run(w2, 30, ctl({ steer: 0, brake: true }));
    expect(Math.abs(b.h - h)).toBeLessThan(0.12);
  });

  it('rivals drift too, on a track with bends for it', () => {
    const w = startRace(makeWorld({ venue: 'venue.kennel-loop', autopilot: true, laps: 9 }));
    const who = new Set<number>();
    for (let t = 0; t < 60 * 60; t++) {
      w.step();
      for (const e of w.takeEvents()) if (e.t === 'drift' && e.go) who.add(e.car);
    }
    expect(who.size).toBeGreaterThanOrEqual(3);
  });
});
