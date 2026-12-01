import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNING, NO_CONTROLS, packControls, unpackControls } from '@demodogs/shared';
import { explode, rescueIn, stuckFor, type World } from '@demodogs/sim';
import { bench, makeWorld, put, startRace } from './testing';

const { rescueGrace: RESCUE_GRACE, rescueCount: RESCUE_COUNT } = DEFAULT_TUNING;
const WAIT = (RESCUE_GRACE + RESCUE_COUNT) * 60;

/** Run n ticks with nobody driving; how many times a car was put back. */
function idle(w: World, n: number): number {
  let got = 0;
  for (let k = 0; k < n; k++) {
    w.step(NO_CONTROLS);
    got += w.takeEvents().filter((e) => e.t === 'rescue').length;
  }
  return got;
}

/** A point `d` px to the side of track sample k. */
function beside(w: World, k: number, d: number): [number, number] {
  const T = w.track!;
  return [T.x[k]! - Math.sin(T.a[k]!) * d, T.y[k]! + Math.cos(T.a[k]!) * d];
}

describe('back on the road', () => {
  it('a car left off the course in a race is counted down and put back on the road beside it', () => {
    const w = bench();
    const T = w.track!;
    const c = w.player;
    idle(w, 5);
    const k = (c.idx + 30) % T.n;
    // (it drove off the road here: this is the last road it was on)
    c.onIdx = k;
    put(c, ...beside(w, k, w.road / 2 + 150), T.a[k]!, 0);
    // a while to turn round in before anything is said
    expect(idle(w, RESCUE_GRACE * 60 - 5)).toBe(0);
    expect(rescueIn(w, c)).toBe(0);
    idle(w, 10);
    expect(Math.ceil(rescueIn(w, c))).toBe(RESCUE_COUNT);
    expect(idle(w, WAIT - RESCUE_GRACE * 60 - 15)).toBe(0);
    expect(Math.ceil(rescueIn(w, c))).toBe(1);
    expect(idle(w, 20)).toBe(1);
    expect(rescueIn(w, c)).toBe(0);
    expect(Math.hypot(c.x - T.x[k]!, c.y - T.y[k]!)).toBeLessThan(w.road / 2 + 40);
    expect(idle(w, 300)).toBe(0);
  });

  it('never further on than the car has driven: across a short cut it goes back to where it left', () => {
    const w = bench();
    const T = w.track!;
    const c = w.player;
    idle(w, 5);
    // it left the road at `left` and cut across to beside road 200 samples further on
    const left = (c.idx + 40) % T.n;
    const k = left + 200;
    put(c, ...beside(w, k, w.road / 2 + 100), T.a[k]!, 0);
    c.idx = k;
    c.onIdx = left;
    expect(idle(w, WAIT + 10)).toBe(1);
    expect(Math.abs(c.idx - left)).toBeLessThan(6);
    expect(Math.hypot(c.x - T.x[left]!, c.y - T.y[left]!)).toBeLessThan(w.road);
  });

  it('beside an earlier part of the road it still goes back to the latest it drove, not the nearest', () => {
    const w = bench();
    const T = w.track!;
    const c = w.player;
    idle(w, 5);
    // it drove the road as far as `last`, then wandered off beside road it drove long before
    const last = (c.idx + 240) % T.n;
    const k = (c.idx + 40) % T.n;
    put(c, ...beside(w, k, w.road / 2 + 100), T.a[k]!, 0);
    c.idx = k;
    c.onIdx = last;
    expect(idle(w, WAIT + 10)).toBe(1);
    expect(Math.abs(c.idx - last)).toBeLessThan(6);
    expect(Math.hypot(c.x - T.x[last]!, c.y - T.y[last]!)).toBeLessThan(w.road);
  });

  it('a wreck is towed back to the main road where it last drove, not to where it died off it', () => {
    const w = startRace(makeWorld());
    const T = w.track!;
    const c = w.cars.find((o) => !o.isPlayer)!;
    for (let i = 0; i < 30; i++) w.step(NO_CONTROLS);
    // it left the road at `left` and was wrecked out on the grass beside road far further on
    const left = (c.idx + 60) % T.n;
    const k = (left + 150) % T.n;
    put(c, ...beside(w, k, w.road / 2 + 120), T.a[k]!, 0);
    c.idx = k;
    c.onIdx = left;
    c.onLap = c.lap;
    for (let i = 0; i < 8 && !c.wrecked; i++) explode(w, c.x, c.y, 2, null);
    expect(c.wrecked).toBe(true);
    for (let i = 0; i < 60 * (w.mode.respawnSeconds! + 0.2); i++) w.step(NO_CONTROLS);
    expect(c.wrecked).toBe(false);
    const d = (left - c.idx + T.n) % T.n;
    expect(d).toBeLessThan(8);
    expect(Math.hypot(c.x - T.x[left]!, c.y - T.y[left]!)).toBeLessThan(w.road);
  });

  it('a wreck towed back across the line is on the lap before it, so it gets no lap for nothing', () => {
    const w = startRace(makeWorld());
    // (the player's car: nobody drives it on afterwards)
    const c = w.player;
    for (let i = 0; i < 30; i++) w.step(NO_CONTROLS);
    const lap = c.lap + 1;
    c.onIdx = 0;
    c.onLap = lap;
    for (let i = 0; i < 8 && !c.wrecked; i++) explode(w, c.x, c.y, 2, null);
    for (let i = 0; i < 60 * (w.mode.respawnSeconds! + 0.2); i++) w.step(NO_CONTROLS);
    expect(c.wrecked).toBe(false);
    expect(c.idx).toBeGreaterThan(w.track!.n - 8);
    expect(c.lap).toBe(lap - 1);
  });

  it('driving back onto the road stops the count, and the verge is not off the course', () => {
    const w = bench();
    const T = w.track!;
    const c = w.player;
    idle(w, 5);
    const k = (c.idx + 30) % T.n;
    put(c, ...beside(w, k, w.road / 2 + 150), T.a[k]!, 0);
    idle(w, RESCUE_GRACE * 60 + 60);
    expect(rescueIn(w, c)).toBeGreaterThan(0);
    put(c, ...beside(w, k, w.road / 2 + 20), T.a[k]!, 0);
    expect(idle(w, WAIT + 60)).toBe(0);
    expect(rescueIn(w, c)).toBe(0);
  });

  it('runs on the numbers it is given: a longer count, a wider margin, or none at all', () => {
    const off = (tuning: Partial<typeof DEFAULT_TUNING>, d: number, ticks: number): number => {
      const w = bench({ tuning });
      const c = w.player;
      idle(w, 5);
      const k = (c.idx + 30) % w.track!.n;
      c.onIdx = k;
      put(c, ...beside(w, k, w.road / 2 + d), w.track!.a[k]!, 0);
      return idle(w, ticks);
    };
    expect(off({}, 150, WAIT + 10)).toBe(1);
    expect(off({ rescueCount: 10 }, 150, WAIT + 10)).toBe(0);
    expect(off({ rescueCount: 10 }, 150, WAIT + 310)).toBe(1);
    expect(off({ rescueGrace: 0, rescueCount: 2 }, 150, 130)).toBe(1);
    expect(off({ verge: 200 }, 150, WAIT + 60)).toBe(0);
    expect(off({ rescueCount: 0 }, 150, WAIT * 3)).toBe(0);
    // changed in a race under way, it is felt at once
    const w = bench();
    const c = w.player;
    idle(w, 5);
    const k = (c.idx + 30) % w.track!.n;
    c.onIdx = k;
    put(c, ...beside(w, k, w.road / 2 + 150), w.track!.a[k]!, 0);
    idle(w, 200);
    w.tuning = { ...w.tuning, rescueCount: 2 };
    expect(idle(w, 20)).toBe(1);
  });

  it('a car put back finds its feet: it cannot be hurt and is slow, then it is itself again', () => {
    const { freshSeconds, freshPace } = DEFAULT_TUNING;
    const w = bench();
    const T = w.track!;
    const c = w.player;
    idle(w, 5);
    const k = (c.idx + 30) % T.n;
    c.onIdx = k;
    put(c, ...beside(w, k, w.road / 2 + 150), T.a[k]!, 0);
    expect(idle(w, WAIT + 5)).toBe(1);
    expect(c.fresh).toBeGreaterThan(freshSeconds - 0.2);
    expect(c.invuln).toBeGreaterThan(freshSeconds - 0.2);
    expect(c.pace).toBeLessThan(freshPace + 0.05);
    // flat out it gets nowhere near its top speed at first
    const GO = { ...NO_CONTROLS, throttle: 1 };
    const hp = c.hp;
    for (let i = 0; i < 60; i++) w.step(GO);
    explode(w, c.x, c.y, 1, null);
    expect(c.hp).toBe(hp);
    expect(c.pace).toBeLessThan(0.85);
    for (let i = 0; i < freshSeconds * 60; i++) w.step(GO);
    expect(c.fresh).toBe(0);
    expect(c.invuln).toBe(0);
    expect(c.pace).toBe(1);
  });

  it('a wreck towed back to the road finds its feet the same way', () => {
    const w = startRace(makeWorld());
    const c = w.cars.find((o) => !o.isPlayer)!;
    for (let i = 0; i < 8 && !c.wrecked; i++) explode(w, c.x, c.y, 2, null);
    expect(c.wrecked).toBe(true);
    for (let i = 0; i < 60 * (w.mode.respawnSeconds! + 0.2); i++) w.step(NO_CONTROLS);
    expect(c.wrecked).toBe(false);
    expect(c.fresh).toBeGreaterThan(DEFAULT_TUNING.freshSeconds - 0.5);
    expect(c.invuln).toBeGreaterThan(c.fresh - 0.01);
    expect(c.pace).toBeLessThan(0.7);
  });

  it('a derby has no course to leave', () => {
    const w = startRace(makeWorld({ venue: 'venue.bench-pit', rivals: 0 }));
    put(w.player, 40, 40, 0, 0);
    expect(idle(w, WAIT + 60)).toBe(0);
  });

  it('a car that tries to drive and gets nowhere is offered a tow, and asking puts it on the road', () => {
    const w = bench();
    const T = w.track!;
    const c = w.player;
    idle(w, 5);
    const k = (c.idx + 40) % T.n;
    for (let i = 0; i < 30; i++) w.step(NO_CONTROLS);
    // wedged: held in one place with the gas down (as against a wall), on the grass by the road
    const [sx, sy] = beside(w, k, w.road / 2 + 30);
    const GAS = { ...NO_CONTROLS, throttle: 1 };
    const hold = (n: number, ctl = GAS): number => {
      let got = 0;
      for (let i = 0; i < n; i++) {
        put(c, sx, sy, T.a[k]! + Math.PI / 2, 0);
        w.step(ctl);
        got += w.takeEvents().filter((e) => e.t === 'rescue').length;
      }
      return got;
    };
    c.onIdx = k;
    c.onLap = c.lap;
    // asking before it is stuck does nothing
    expect(hold(60)).toBe(0);
    expect(hold(1, { ...GAS, tow: true })).toBe(0);
    expect(stuckFor(w, c)).toBe(false);
    hold(DEFAULT_TUNING.stuckSeconds * 60);
    expect(stuckFor(w, c)).toBe(true);
    // left alone it stays offered, never taken for the driver
    expect(hold(120)).toBe(0);
    expect(stuckFor(w, c)).toBe(true);
    w.step({ ...GAS, tow: true });
    expect(w.takeEvents().filter((e) => e.t === 'rescue').length).toBe(1);
    expect(stuckFor(w, c)).toBe(false);
    expect(Math.abs(c.idx - k)).toBeLessThan(6);
    expect(Math.hypot(c.x - T.x[k]!, c.y - T.y[k]!)).toBeLessThan(w.road / 2);
  });

  it('off the course no tow is offered: the count to put it back runs there instead', () => {
    const w = bench();
    const T = w.track!;
    const c = w.player;
    idle(w, 5);
    const k = (c.idx + 40) % T.n;
    const [sx, sy] = beside(w, k, w.road / 2 + 150);
    const GAS = { ...NO_CONTROLS, throttle: 1 };
    let offered = false;
    for (let i = 0; i < DEFAULT_TUNING.stuckSeconds * 60 * 2; i++) {
      put(c, sx, sy, T.a[k]! + Math.PI / 2, 0);
      w.step(GAS);
      offered ||= stuckFor(w, c);
    }
    expect(offered).toBe(false);
    expect(rescueIn(w, c)).toBeGreaterThan(0);
  });

  it('a car sitting still with nothing pressed, or driving about, is not stuck', () => {
    const w = bench();
    const c = w.player;
    idle(w, DEFAULT_TUNING.stuckSeconds * 60 * 2);
    expect(stuckFor(w, c)).toBe(false);
    const GAS = { ...NO_CONTROLS, throttle: 1, steer: 0.3 };
    for (let i = 0; i < DEFAULT_TUNING.stuckSeconds * 60 * 2; i++) w.step(GAS);
    expect(stuckFor(w, c)).toBe(false);
  });

  it('a rival that is stuck takes the tow by itself, later than a driver is offered it', () => {
    const w = startRace(makeWorld());
    const T = w.track!;
    const c = w.cars.find((o) => !o.isPlayer)!;
    for (let i = 0; i < 30; i++) w.step(NO_CONTROLS);
    const k = c.idx;
    const [sx, sy] = beside(w, k, w.road / 2 + 30);
    let at = -1;
    for (let i = 0; i < DEFAULT_TUNING.stuckSeconds * 60 * 6 && at < 0; i++) {
      put(c, sx, sy, T.a[k]!, 0);
      w.step(NO_CONTROLS);
      if (w.takeEvents().some((e) => e.t === 'rescue' && e.car === c.index)) at = i / 60;
    }
    // (it counts only while it has the gas down, not while it backs out, so later than twice it)
    expect(at).toBeGreaterThan(DEFAULT_TUNING.stuckSeconds * 2 - 0.1);
    expect(at).toBeLessThan(DEFAULT_TUNING.stuckSeconds * 5);
  });

  it('the ask for a tow goes over the wire with the rest of the controls', () => {
    const c = { steer: 0.5, throttle: 1, brake: false, boost: true, fire: false, tow: true };
    expect(unpackControls(packControls(c)).tow).toBe(true);
    expect(unpackControls(packControls({ ...c, tow: false })).tow).toBeUndefined();
    expect(unpackControls(packControls(NO_CONTROLS))).toEqual(NO_CONTROLS);
  });
});
