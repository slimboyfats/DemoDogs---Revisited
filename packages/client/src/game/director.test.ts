import { describe, expect, it } from 'vitest';
import { makeWorld } from '@demodogs/content/testing';
import { type Controls, NO_CONTROLS } from '@demodogs/shared';
import type { World } from '@demodogs/sim';
import { Director, SLOW_RATE } from './director';

/** A driver who holds the gas down and steers a little now and then, on tape. */
function drive(tick: number): Controls {
  return { ...NO_CONTROLS, throttle: 1, steer: Math.sin(tick / 40) * 0.6, boost: tick % 300 < 20 };
}

function race(): World {
  return makeWorld({ car: 'car.pug', seed: 11 });
}

describe('replays', () => {
  it('a race stepped again with its tape runs exactly as it did, with a director watching', () => {
    const a = race();
    const tape: Controls[][] = [];
    for (let t = 0; t < 60 * 8; t++) {
      const seats = [drive(t)];
      tape.push(seats.map((c) => ({ ...c })));
      a.stepSeats(seats);
    }
    const b = race();
    const D = new Director(11, b.player.index);
    for (const seats of tape) {
      b.stepSeats(seats);
      D.tick(b, b.takeEvents());
      D.take(b);
      D.rate(b, 1 / 60);
    }
    expect(b.hash()).toBe(a.hash());
    expect(b.player.x).toBe(a.player.x);
  }, 60_000);

  it('cuts between cars every few seconds and never sits on one shot for long', () => {
    const w = race();
    const D = new Director(3, w.player.index);
    const seen = new Set<number>();
    let cuts = 0;
    for (let t = 0; t < 60 * 30; t++) {
      w.stepSeats([drive(t)]);
      D.tick(w, w.takeEvents());
      if (D.armed) {
        D.take(w);
        cuts++;
      }
      seen.add(D.car);
    }
    expect(cuts).toBeGreaterThanOrEqual(4);
    expect(seen.size).toBeGreaterThanOrEqual(3);
  }, 60_000);

  it('slows down while the car on screen hangs in the air', () => {
    const w = race();
    const D = new Director(1, w.player.index);
    expect(D.rate(w, 1 / 60)).toBe(1);
    w.player.z = 20;
    expect(D.rate(w, 1 / 60)).toBe(SLOW_RATE);
  });
});
