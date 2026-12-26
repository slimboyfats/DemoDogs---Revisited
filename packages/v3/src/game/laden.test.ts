import { beforeAll, expect, test } from 'vitest';
import { MAKES, type Make } from './garage';
import { FULL, seatsOf } from './seats';
import { alone, type Stage } from './testing';
import type { Controls, Vehicle } from './vehicle';

let stage: Stage;
beforeAll(() => {
  stage = alone();
});

/** Out on the open lawn with so many on it, on its way, and nobody else about. */
function set(make: Make, n: number): Vehicle {
  stage.again(make);
  const { me } = stage;
  stage.goes(0.8, () => ({}));
  stage.loads(me, n);
  stage.put(me, -900, 300, 0, 280);
  goes(0.5, { want: 0 });
  return me;
}

/** So many seconds of it with these hands, step by step. */
function goes(seconds: number, hands: Partial<Controls>, each?: (me: Vehicle) => void): void {
  for (let i = 0; i < seconds * 120; i++) {
    stage.goes(1 / 120, () => ({ gas: 1, ...hands }));
    each?.(stage.me);
  }
}

test.each(MAKES)(
  'what is piled up on %s hides neither its nose nor its tail nor its wheels',
  (m) => {
    stage.again(m);
    const { stock, spec } = stage.me;
    const { long, wide, high } = spec.hull;
    const { at } = seatsOf(stock.vehicle, spec);
    const seats = Array.from({ length: FULL }, (_, n) => [...at.subarray(n * 3, n * 3 + 3)]);
    for (const [x, y, z] of seats as [number, number, number][]) {
      if (spec.kind === 'mech') {
        expect(z).toBeGreaterThan(38);
        expect(x).toBeLessThan(10);
        continue;
      }
      expect(x).toBeLessThan(long - 10);
      expect(x).toBeGreaterThan(-long - 5);
      expect(Math.abs(y)).toBeLessThan(wide + 16);
      if (z < high) expect(Math.abs(y)).toBeLessThan(wide);
    }
  },
);

test.each(['bruiser', 'bigpaw', 'puffer', 'mech'] as const)(
  'with a pile on it %s turns as fast and jumps as high as with none, and sits still once it is down',
  (make) => {
    const drives = [0, 1500].map((n) => {
      const me = set(make, n);
      // a quarter round, by thumb
      goes(0.5, { want: Math.PI / 2 });
      const { a } = me;
      set(make, n);
      let up = 0;
      const jump = (v: Vehicle): void => {
        up = Math.max(up, v.up);
      };
      goes(0.05, { want: 0, jump: true }, jump);
      goes(0.3, { want: 0 }, jump);
      while (stage.me.flying) goes(1 / 120, { want: 0 }, jump);
      goes(0.4, { want: 0 });
      let rocks = 0;
      goes(0.6, { want: 0 }, (v) => {
        rocks = Math.max(rocks, v.up, Math.abs(v.roll) * 60, Math.abs(v.vz) / 10);
      });
      return { a, up, rocks };
    });
    const [none, full] = drives as [(typeof drives)[0], (typeof drives)[0]];
    expect(none.a).toBeGreaterThan(0.8);
    expect(Math.abs(full.a - none.a)).toBeLessThan(0.05);
    expect(Math.abs(full.up - none.up)).toBeLessThan(2);
    expect(full.rocks).toBeLessThan(2);
  },
);
