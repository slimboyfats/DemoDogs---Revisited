import { describe, expect, test } from 'vitest';
import { settle } from '../engine/breaking';
import { shaped } from '../engine/shaped';
import { SURFACE } from '../engine/water';
import { sizeOf, THINGS } from '../models/things';
import { STAND } from '../models/trackside';
import { needs } from '../work/shelf';
import { turn } from './course';
import { kindOf } from './kinds';
import { Layout, untouched } from './layout';
import { HALF, racingLine } from './track';
import {
  after,
  ARENA_NAMES,
  MISSION_NAMES,
  groundOf,
  PLACES,
  TRACK_NAMES,
  WORLD_NAMES,
  worldOf,
  type WorldName,
} from './worlds';

/** A world as it is laid out: what it is, how its ground lies, what stands in it, and half of how
 * wide each of those things is where it is narrowest. */
function whole(name: WorldName) {
  const world = worldOf(name);
  const layout = new Layout(name);
  const { course, ground, laid } = layout;
  const land = untouched(ground);
  const kinds = [...new Set(laid.spots.map((s) => s.name))];
  const wide = new Map(
    kinds.map((k) => {
      const { sx, sy } = THINGS[k]!();
      return [k, (Math.min(sx, sy) / 2) * sizeOf(k)];
    }),
  );
  return { world, course, land, laid, kinds, wide, made: needs(layout) };
}

describe.each(WORLD_NAMES)('%s', (name) => {
  const { world, course, land, laid, kinds, made } = whole(name);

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
    for (const k of kinds) {
      expect(THINGS, k).toHaveProperty(k);
      expect(made, k).toContain(k);
    }
  });

  test('all of it stands on the ground', () => {
    for (const { name, x, y, z } of laid.spots) {
      // some of them stand over what is under them, or are frozen in
      if (/^(kerb|arch|crane|bunting|bait-poles|icebreaker)/.test(name)) continue;
      // or on the water, if that is where it belongs
      const floats = name.startsWith('lily') && (world.waters?.inside(x, y) ?? 0) > 0;
      const on = floats ? Math.max(SURFACE, land.height(x, y)) : land.height(x, y);
      expect(Math.abs(z - on), name).toBeLessThan(4);
    }
  });

  test('only what belongs there stands in the water', () => {
    const { waters } = world;
    if (!waters?.lakes.length) return;
    const all = laid.spots.filter(({ x, y }) => waters.inside(x, y) > 6);
    for (const { name } of all) expect(name).toMatch(/^(lily|reeds|rock)/);
    expect(all.length).toBeGreaterThan(8);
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

describe.each(TRACK_NAMES)('%s to race on', (name) => {
  const { course, laid, wide } = whole(name);

  test('the road is clear', () => {
    for (const { name, x, y } of laid.spots) {
      if (/^(kerb|arch|crane|bunting)/.test(name)) continue;
      const on = course.near(x, y);
      if (on) expect(Math.abs(on.d), name).toBeGreaterThan(HALF + 12 + wide.get(name)! * 0.7);
    }
  });

  test('there is a crowd, and nothing tall hides it from the road', () => {
    expect(laid.crowd.length).toBeGreaterThan(200);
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
});

describe.each(MISSION_NAMES)('%s to be freed', (name) => {
  const { world, course, laid, wide, made } = whole(name);
  const orders = world.orders!;
  const end = orders.crates.at(-1)!;

  test('there is something to do for every task, and a machine for every cat', () => {
    expect(laid.cats.length).toBeGreaterThan(12);
    for (const { tag, what } of orders.tasks) {
      expect(what.length, tag).toBeLessThan(11);
      expect(
        [...laid.spots, ...laid.cats].some((s) => s.tag === tag),
        tag,
      ).toBe(true);
    }
    for (const c of laid.cats) expect(made).toContain(c.cat);
  });

  test('from its start to its end one can always get by, but at a gate', () => {
    const inWay = laid.spots.filter((s) => {
      const on = course.near(s.x, s.y);
      return on && Math.abs(on.d) < HALF + 30 && !/^(arch|kerb)/.test(s.name) && s.tag !== 'gate';
    });
    for (let s = orders.start; s < end; s += 20) {
      let free = false;
      for (let d = 24 - HALF; d <= HALF - 24 && !free; d += 6) {
        const p = course.stand(s, d);
        free = inWay.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > wide.get(o.name)! + 20);
      }
      expect(free, `at ${s}`).toBe(true);
    }
  });

  test('crates hang over the road all the way, and none stands in a cat', () => {
    let last = orders.start;
    for (const s of orders.crates) {
      expect(s - last).toBeGreaterThan(400);
      expect(s - last).toBeLessThan(1500);
      last = s;
    }
    for (const c of laid.cats)
      for (const s of laid.spots)
        if (/^(camp-(hq|silo|shed|fish|tent|wall)|cliff|mesa)/.test(s.name) && !c.later)
          expect(Math.hypot(s.x - c.x, s.y - c.y), `${s.name} ${c.cat}`).toBeGreaterThan(
            wide.get(s.name)! + 8,
          );
  });
});

test('one after another goes through every track, every mission and every place to play', () => {
  const [teams, solo] = (['teams', 'solo'] as const).map((by) => PLACES.map((p) => p[by]));
  for (const names of [TRACK_NAMES, MISSION_NAMES, teams!, solo!]) {
    const seen: WorldName[] = [names[0]!];
    while (seen.length < names.length) seen.push(after(seen.at(-1)!));
    expect(new Set(seen)).toEqual(new Set(names));
    expect(after(seen.at(-1)!)).toBe(names[0]);
  }
});

test('every arena is in one of the places, once, played as that place says', () => {
  expect(PLACES.flatMap((p) => Object.values(p)).sort()).toEqual([...ARENA_NAMES].sort());
  for (const p of PLACES) {
    expect(worldOf(p.teams).rules).toBe('teams');
    expect(worldOf(p.solo).rules).toBe('solo');
    expect(worldOf(p.teams).title).toBe(worldOf(p.solo).title);
  }
});

test('what a phone keeps of the ground of a place is the same in both ways to play there', () => {
  for (const { teams, solo } of PLACES) {
    expect([teams, solo].map(groundOf)).toEqual([teams, teams]);
    const [a, b] = [worldOf(teams), worldOf(solo)];
    // all that the ground, the look of it from afar and the land beyond are worked out from (work/jobs.ts)
    const of = ['course', 'ground', 'floor', 'waters', 'arena', 'day', 'hours'] as const;
    for (const k of of) expect(b[k], `${solo}: ${k}`).toBe(a[k]);
  }
  expect(groundOf('canyon')).toBe('canyon');
});

describe.each(ARENA_NAMES)('%s is as good on one side as on the other', (name) => {
  const { world, laid } = whole(name);
  const { inside, crates, pads } = world.arena!;
  /** What stands out on the pitch; how it is painted does not matter. */
  const all = laid.spots
    .filter((s) => inside(s.x, s.y) > 60 && Math.hypot(s.x, s.y) > 300)
    .map((s) => ({ ...s, name: s.name.replace(/\d+$/, '') }));

  test('what stands in one half stands in the other', () => {
    const lone = all.filter(
      (s) => !all.some((o) => o.name === s.name && Math.hypot(o.x + s.x, o.y + s.y) < 3),
    );
    expect(lone.map((s) => `${s.name} ${Math.round(s.x)},${Math.round(s.y)}`)).toEqual([]);
    for (const l of [crates, pads])
      for (const s of l)
        expect(l.some((o) => o.big === s.big && Math.hypot(o.x + s.x, o.y + s.y) < 3)).toBe(true);
  });

  test('nothing stands on what there is to be had', () => {
    const fixed = laid.spots.filter((s) => kindOf(s.name).hold === 'fixed');
    for (const p of [...crates, ...pads])
      for (const s of fixed) {
        const far = Math.hypot(s.x - p.x, s.y - p.y);
        expect(far, `${s.name} on a place at ${p.x},${p.y}`).toBeGreaterThan(26);
      }
  });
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
