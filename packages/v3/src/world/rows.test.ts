import { describe, expect, it, test } from 'vitest';
import { sizeOf, THINGS } from '../models/things';
import { kindOf } from './kinds';
import { Layout } from './layout';
import { arch, bend, RISES, type Can, type Row } from './rows';
import { ARENA_NAMES, worldOf } from './worlds';

const apart = (a: Can, b: Can): number => Math.hypot(a.x - b.x, a.y - b.y);
const steps = ({ cans }: Row): number[] => cans.slice(1).map((c, i) => apart(c, cans[i]!));

describe('a row of cans', () => {
  it('hangs as far apart all along, however much the way bends', () => {
    for (const row of [
      bend([1930, 70], [1560, 130], [1240, 560]),
      arch([1900, -80], [900, -760], [190, -640]),
    ]) {
      const far = steps(row);
      expect(Math.max(...far) - Math.min(...far)).toBeLessThan(6);
      expect(far[0]).toBeGreaterThan(80);
      expect(far[0]).toBeLessThan(105);
    }
  });

  it('goes up by the middle and comes down at the door if it is an arch, as a road does', () => {
    for (const rises of Object.values(RISES)) {
      const { cans, over } = arch([1850, -100], [900, -760], [190, -640], rises);
      // from the middle to the door, as one goes home
      const ups = cans.map((c) => c.up).reverse();
      expect(ups[0]).toBeCloseTo(rises.first);
      expect(ups.at(-1)).toBeCloseTo(rises.last);
      const top = ups.indexOf(Math.max(...ups));
      expect(ups[top]).toBeGreaterThan(rises.most * 0.9);
      expect(ups[top]).toBeLessThan(rises.most);
      // it climbs less and less, and comes down for the last few of them only, never steeply
      const climbs = ups.slice(1).map((u, i) => u - ups[i]!);
      expect(climbs.slice(0, top)).toEqual(climbs.slice(0, top).sort((a, b) => b - a));
      expect(top).toBeGreaterThan(ups.length * 0.55);
      for (const c of climbs) expect(Math.abs(c) / apart(cans[0]!, cans[1]!)).toBeLessThan(0.32);
      for (const { x, y } of cans)
        expect(x >= over.x0 && x <= over.x1 && y >= over.y0 && y <= over.y1).toBe(true);
    }
  });
});

describe.each(ARENA_NAMES)('the rows of %s', (name) => {
  const { rows, homes } = worldOf(name).arena!;
  const { laid } = new Layout(name);

  test('are the same for both sides: one out of each home over the ground, one back through the air', () => {
    for (const row of rows)
      expect(
        rows.some((o) =>
          o.cans.every((c, i) => Math.hypot(c.x + row.cans[i]!.x, c.y + row.cans[i]!.y) < 1),
        ),
      ).toBe(true);
    for (const h of homes)
      for (const high of [false, true]) {
        // the first of them is right before the door
        const at = rows.filter(({ cans: [c], high: is }) => {
          const far = Math.hypot(c!.x - h.x, c!.y - h.y);
          return is === high && far > h.r && far < h.r + 220;
        });
        expect(at).toHaveLength(1);
      }
  });

  test('have nothing in their way that stops a car, or a road that high', () => {
    // what stands there, how broad it is about its middle, and how high
    const all = laid.spots
      .filter((s) => ['fixed', 'house', 'hall'].includes(kindOf(s.name).hold))
      .map((s) => {
        const { sx, sy, sz } = THINGS[s.name]!();
        const is = sizeOf(s.name);
        return { ...s, half: (Math.min(sx, sy) / 2) * is, top: sz * is };
      });
    for (const { cans, high } of rows)
      for (const [i, c] of cans.entries()) {
        const next = cans[i + 1] ?? c;
        const [x, y, up] = [(c.x + next.x) / 2, (c.y + next.y) / 2, (c.up + next.up) / 2];
        for (const s of all) {
          if (high && s.top < up - 12) continue;
          const far = Math.hypot(s.x - x, s.y - y) - s.half;
          expect(far, `${s.name} by ${Math.round(x)},${Math.round(y)}`).toBeGreaterThan(20);
        }
      }
  });
});
