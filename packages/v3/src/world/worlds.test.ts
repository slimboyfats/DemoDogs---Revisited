import { describe, expect, test } from 'vitest';
import { settle } from '../engine/breaking';
import { shaped } from '../engine/shaped';
import { sizeOf, THINGS } from '../models/things';
import { STAND } from '../models/trackside';
import { needs } from '../work/shelf';
import { turn } from './course';
import { LEVEL, Patch } from './ground';
import { kindOf } from './kinds';
import { HALF, racingLine } from './track';
import { after, WORLD_NAMES, worldOf } from './worlds';
import type { Lie } from './yard';

describe.each(WORLD_NAMES)('%s', (name) => {
  const world = worldOf(name);
  const course = world.course();
  const ground = world.ground(course);
  const p = new Patch(2);
  const at = (x: number, y: number): Patch => {
    ground(Math.floor(x), Math.floor(y), p);
    return p;
  };
  const land: Lie = {
    height: (x, y) => at(x, y).height[0]! - LEVEL,
    top: (x, y) => at(x, y).top[0]!,
  };
  const laid = world.lay(course, land);
  const kinds = [...new Set(laid.spots.map((s) => s.name))];

  test('the road goes once round, never kinks and never comes near itself', () => {
    let last = course.stand(-8).a;
    let round = 0;
    for (let s = 0; s < course.length; s += 8) {
      const { a } = course.stand(s);
      expect(Math.abs(turn(last, a))).toBeLessThan(0.045);
      round += turn(last, a);
      last = a;
    }
    expect(Math.abs(round)).toBeCloseTo(Math.PI * 2, 1);
    for (let s = 0; s < course.length; s += 60) {
      const p = course.stand(s);
      for (let t = 0; t < course.length; t += 60) {
        if (Math.abs(course.gap(s, t)) < 700) continue;
        const q = course.stand(t);
        expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(420);
      }
    }
  });

  test('the racing line stays on the road and moves over gently', () => {
    const racing = racingLine(course);
    for (let s = 0; s < course.length; s += 10) {
      expect(Math.abs(racing(s))).toBeLessThan(HALF - 20);
      expect(Math.abs(racing(s + 10) - racing(s))).toBeLessThan(5);
    }
  });

  test('all that stands there is something there is, sculpted before the race', () => {
    const made = needs(name);
    for (const k of kinds) {
      expect(THINGS, k).toHaveProperty(k);
      expect(made, k).toContain(k);
    }
    expect(laid.crowd.length).toBeGreaterThan(200);
  });

  test('the road is clear, and all of it stands on the ground', () => {
    const wide = new Map(
      kinds.map((k) => {
        const { sx, sy } = THINGS[k]!();
        return [k, (Math.min(sx, sy) / 2) * sizeOf(k)];
      }),
    );
    for (const { name, x, y, z } of laid.spots) {
      if (/^(kerb|arch|crane|bunting)/.test(name)) continue;
      const on = course.near(x, y);
      if (on) expect(Math.abs(on.d), name).toBeGreaterThan(HALF + 12 + wide.get(name)! * 0.7);
      expect(Math.abs(z - land.height(x, y)), name).toBeLessThan(4);
    }
  });

  test('nothing tall hides the crowd from the road', () => {
    const seats = laid.spots.filter((s) => s.name === 'stand');
    expect(seats.length).toBeGreaterThan(2);
    for (const s of seats) {
      const front = course.near(s.x, s.y)!;
      for (const t of laid.spots) {
        if (!/^(tree|pine|cliff|mesa|spire|house)/.test(t.name)) continue;
        const on = course.near(t.x, t.y);
        if (!on || Math.sign(on.d) !== Math.sign(front.d)) continue;
        if (Math.abs(course.gap(front.s, on.s)) > STAND.long / 2) continue;
        expect(Math.abs(on.d)).toBeGreaterThan(Math.abs(front.d) + STAND.deep / 2);
      }
    }
  });

  test('what can come down stands by itself as long as it is whole', () => {
    for (const k of kinds) {
      const { bears } = shaped(THINGS[k]!(), sizeOf(k), kindOf(k));
      if (bears) expect(settle(THINGS[k]!(), 'floor', 0, 28, bears).weak, k).toBe(0);
    }
  });

  test('laid out twice it is the same', () => {
    expect(world.lay(course, land)).toEqual(laid);
  });
});

test('one race after another goes through every world', () => {
  const seen = WORLD_NAMES.map(() => 'forest' as (typeof WORLD_NAMES)[number]);
  for (let i = 1; i < seen.length; i++) seen[i] = after(seen[i - 1]!);
  expect(new Set(seen).size).toBe(WORLD_NAMES.length);
  expect(after(seen.at(-1)!)).toBe('forest');
});

test('a short cut leaves the road and is back on it, and is shorter', () => {
  for (const name of WORLD_NAMES) {
    const { cut, course } = worldOf(name);
    if (!cut) continue;
    const way = course();
    const [from, to] = [cut[0]!, cut.at(-1)!].map(([x, y]) => way.near(x, y)!);
    for (const end of [from!, to!]) expect(Math.abs(end.d)).toBeLessThan(HALF + 30);
    const long = cut
      .slice(1)
      .reduce((a, [x, y], i) => a + Math.hypot(x - cut[i]![0], y - cut[i]![1]), 0);
    expect(way.gap(from!.s, to!.s)).toBeGreaterThan(long * 1.1);
  }
});
